#!/usr/bin/env python3
"""
MODULE 4.3 — TRAIN REAL IMAGE DEEPFAKE DETECTION MODEL

Two-stage training pipeline for single-image deepfake detector:
  Stage 1: Train dense classification head (base MobileNetV2 frozen)
  Stage 2: Fine-tune top MobileNetV2 layers with low learning rate

Features:
  - Configurable dataset directory (.env / CLI)
  - Group-aware train / validation / test splits to prevent video/identity frame leakage
  - Two-stage training with EarlyStopping, ModelCheckpoint, ReduceLROnPlateau
  - Automatic class weighting for unbalanced datasets
  - Comprehensive real evaluation metrics (Accuracy, Precision, Recall, F1, ROC-AUC, Confusion Matrix)
  - Persistent evaluation report saved to artifacts
  - Missing-dataset safety reporting with required folder schema
"""

from __future__ import annotations

import argparse
import json
import logging
import os
import re
import sys
import time
from collections import Counter
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np

# Ensure backend root is on Python module search path
BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import settings

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    handlers=[logging.StreamHandler(sys.stdout)],
)
logger = logging.getLogger("train_image_model")


SUPPORTED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
REAL_FOLDER_ALIASES = {"real", "reals", "pristine", "authentic", "original", "0"}
FAKE_FOLDER_ALIASES = {"deepfake", "deepfakes", "fake", "fakes", "manipulated", "synthetic", "1"}
IGNORED_FILES = {".gitkeep", ".ds_store", "thumbs.db", "desktop.ini"}
SPLIT_ALIASES = {
    "train": "train",
    "training": "train",
    "valid": "valid",
    "val": "valid",
    "validation": "valid",
    "test": "test",
    "testing": "test",
}


@dataclass
class ImageSample:
    path: Path
    label: int  # 0 = Real, 1 = Deepfake
    group_id: str


def extract_group_id(file_path: Path, class_dir: Path) -> str:
    """
    Extract a source identifier to prevent frames from the same video or identity
    from leaking across train/validation/test splits.
    """
    rel_path = file_path.relative_to(class_dir)
    # If file is nested in a subfolder (e.g. real/video_001/frame_01.jpg)
    if len(rel_path.parts) > 1:
        return f"{class_dir.name}_{rel_path.parts[0]}"
    
    stem = file_path.stem
    # Match common video extraction patterns like 'video123_frame001' or 'id0_0001_0005'
    prefix_match = re.match(r"^([A-Za-z0-9_-]+?)[_\-\.](?:frame\d+|\d+)$", stem, re.IGNORECASE)
    if prefix_match:
        return f"{class_dir.name}_{prefix_match.group(1)}"
    
    return f"{class_dir.name}_{stem}"


def discover_split_dir_samples(split_dir: Path, max_samples_per_class: Optional[int] = None) -> List[ImageSample]:
    """
    Discover samples in a single split directory (containing real/ and deepfake/ subfolders).
    """
    samples: List[ImageSample] = []
    real_paths: List[Tuple[Path, Path]] = []
    fake_paths: List[Tuple[Path, Path]] = []

    for entry in split_dir.iterdir():
        if entry.is_dir():
            name_lower = entry.name.lower()
            if name_lower in REAL_FOLDER_ALIASES:
                for file in entry.rglob("*"):
                    if file.is_file() and file.suffix.lower() in SUPPORTED_EXTENSIONS and file.name.lower() not in IGNORED_FILES:
                        real_paths.append((file, entry))
            elif name_lower in FAKE_FOLDER_ALIASES:
                for file in entry.rglob("*"):
                    if file.is_file() and file.suffix.lower() in SUPPORTED_EXTENSIONS and file.name.lower() not in IGNORED_FILES:
                        fake_paths.append((file, entry))

    if max_samples_per_class:
        real_paths = real_paths[:max_samples_per_class]
        fake_paths = fake_paths[:max_samples_per_class]

    for p, root_dir in real_paths:
        samples.append(ImageSample(path=p, label=0, group_id=extract_group_id(p, root_dir)))
    for p, root_dir in fake_paths:
        samples.append(ImageSample(path=p, label=1, group_id=extract_group_id(p, root_dir)))

    return samples


def discover_dataset(dataset_dir: Path, max_samples_per_class: Optional[int] = None) -> List[ImageSample]:
    """
    Scan dataset directory for Real and Deepfake images (flat structure).
    """
    if not dataset_dir.exists():
        return []

    samples: List[ImageSample] = []
    real_paths: List[Tuple[Path, Path]] = []
    fake_paths: List[Tuple[Path, Path]] = []

    # Check for direct or nested real/fake folders
    for entry in dataset_dir.iterdir():
        if entry.is_dir():
            name_lower = entry.name.lower()
            if name_lower in REAL_FOLDER_ALIASES:
                for file in entry.rglob("*"):
                    if file.is_file() and file.suffix.lower() in SUPPORTED_EXTENSIONS and file.name.lower() not in IGNORED_FILES:
                        real_paths.append((file, entry))
            elif name_lower in FAKE_FOLDER_ALIASES:
                for file in entry.rglob("*"):
                    if file.is_file() and file.suffix.lower() in SUPPORTED_EXTENSIONS and file.name.lower() not in IGNORED_FILES:
                        fake_paths.append((file, entry))

    if max_samples_per_class:
        real_paths = real_paths[:max_samples_per_class]
        fake_paths = fake_paths[:max_samples_per_class]

    for p, root_dir in real_paths:
        samples.append(ImageSample(path=p, label=0, group_id=extract_group_id(p, root_dir)))
    for p, root_dir in fake_paths:
        samples.append(ImageSample(path=p, label=1, group_id=extract_group_id(p, root_dir)))

    return samples


def split_samples_grouped(
    samples: List[ImageSample],
    train_ratio: float = 0.70,
    val_ratio: float = 0.15,
    test_ratio: float = 0.15,
    random_seed: int = 42,
) -> Tuple[List[ImageSample], List[ImageSample], List[ImageSample]]:
    """
    Partition samples into train, validation, and test sets such that all frames
    belonging to the same group_id are assigned to only ONE split.
    """
    np.random.seed(random_seed)

    # Group samples by (label, group_id)
    groups_by_label: Dict[int, Dict[str, List[ImageSample]]] = {0: {}, 1: {}}
    for s in samples:
        groups_by_label[s.label].setdefault(s.group_id, []).append(s)

    train_samples: List[ImageSample] = []
    val_samples: List[ImageSample] = []
    test_samples: List[ImageSample] = []

    for label, group_dict in groups_by_label.items():
        unique_groups = list(group_dict.keys())
        np.random.shuffle(unique_groups)

        n_groups = len(unique_groups)
        n_train = int(round(n_groups * train_ratio))
        n_val = int(round(n_groups * val_ratio))

        train_g = unique_groups[:n_train]
        val_g = unique_groups[n_train : n_train + n_val]
        test_g = unique_groups[n_train + n_val :]

        # Guarantee at least 1 group in val/test if enough groups exist
        if not val_g and len(train_g) > 2:
            val_g.append(train_g.pop())
        if not test_g and len(train_g) > 2:
            test_g.append(train_g.pop())

        for g in train_g:
            train_samples.extend(group_dict[g])
        for g in val_g:
            val_samples.extend(group_dict[g])
        for g in test_g:
            test_samples.extend(group_dict[g])

    np.random.shuffle(train_samples)
    np.random.shuffle(val_samples)
    np.random.shuffle(test_samples)

    return train_samples, val_samples, test_samples


def build_tf_dataset(
    samples: List[ImageSample],
    image_size: int = 224,
    batch_size: int = 32,
    is_training: bool = False,
    seed: Optional[int] = None,
):
    """
    Build a memory-efficient tf.data.Dataset pipeline.
    Ensures full uniform shuffling for training while keeping validation/test deterministic.
    """
    import tensorflow as tf

    paths = [str(s.path) for s in samples]
    labels = [s.label for s in samples]

    dataset = tf.data.Dataset.from_tensor_slices((paths, labels))

    def parse_and_preprocess(file_path, label):
        raw_bytes = tf.io.read_file(file_path)
        img = tf.io.decode_image(raw_bytes, channels=3, expand_animations=False)
        img = tf.image.resize(img, [image_size, image_size])
        img = tf.cast(img, tf.float32) / 255.0  # Normalize to [0.0, 1.0]
        return img, tf.cast(label, tf.float32)

    if is_training:
        # Buffer size equals full sample count so batches have mixed classes across all epochs
        shuffle_buffer = max(len(samples), 1024)
        dataset = dataset.shuffle(
            buffer_size=shuffle_buffer,
            seed=seed,
            reshuffle_each_iteration=True,
        )

    dataset = dataset.map(parse_and_preprocess, num_parallel_calls=tf.data.AUTOTUNE)
    dataset = dataset.batch(batch_size)

    if is_training:
        flip_layer = tf.keras.layers.RandomFlip("horizontal", seed=seed)
        dataset = dataset.map(lambda x, y: (flip_layer(x, training=True), y),
                              num_parallel_calls=tf.data.AUTOTUNE)

    dataset = dataset.prefetch(tf.data.AUTOTUNE)
    return dataset


def compute_metrics(y_true: np.ndarray, y_pred_prob: np.ndarray) -> Dict[str, object]:
    """
    Compute real, uninvented classification metrics on test data.
    """
    from sklearn.metrics import (
        accuracy_score,
        confusion_matrix,
        f1_score,
        precision_score,
        recall_score,
        roc_auc_score,
    )

    y_pred_binary = (y_pred_prob >= 0.5).astype(int)

    acc = float(accuracy_score(y_true, y_pred_binary))
    prec = float(precision_score(y_true, y_pred_binary, zero_division=0))
    rec = float(recall_score(y_true, y_pred_binary, zero_division=0))
    f1 = float(f1_score(y_true, y_pred_binary, zero_division=0))

    try:
        auc = float(roc_auc_score(y_true, y_pred_prob))
    except Exception:
        auc = 0.5

    cm = confusion_matrix(y_true, y_pred_binary).tolist()

    return {
        "accuracy": round(acc, 4),
        "precision": round(prec, 4),
        "recall": round(rec, 4),
        "f1_score": round(f1, 4),
        "roc_auc": round(auc, 4),
        "confusion_matrix": cm,
    }


def print_missing_dataset_guide(expected_dir: Path):
    """
    Clearly print dataset requirements and directory structure instructions.
    """
    logger.error("=" * 68)
    logger.error("DATASET IS MISSING OR CONTAINS NO LABELED IMAGES")
    logger.error("=" * 68)
    logger.info("Expected dataset path: %s", expected_dir)
    logger.info("")
    logger.info("REQUIRED FOLDER STRUCTURE:")
    logger.info("-------------------------")
    logger.info("  %s/", expected_dir.name)
    logger.info("  +-- real/")
    logger.info("  |   +-- real_001.jpg")
    logger.info("  |   +-- real_002.png")
    logger.info("  |   +-- ...")
    logger.info("  +-- deepfake/   (or 'fake')")
    logger.info("      +-- fake_001.jpg")
    logger.info("      +-- fake_002.png")
    logger.info("      +-- ...")
    logger.info("")
    logger.info("OR Subgrouped by source video (to ensure zero leakage across splits):")
    logger.info("  %s/", expected_dir.name)
    logger.info("  +-- real/")
    logger.info("  |   +-- subject_01/")
    logger.info("  |   |   +-- frame_001.jpg")
    logger.info("  |   |   \-- frame_002.jpg")
    logger.info("  +-- deepfake/")
    logger.info("      +-- fake_video_01/")
    logger.info("          +-- frame_001.jpg")
    logger.info("          \-- frame_002.jpg")
    logger.info("")
    logger.info("Accepted image formats: .jpg, .jpeg, .png, .webp")
    logger.info("To specify a custom path, pass: --data-dir <path>")
    logger.info("or configure IMAGE_DATASET_DIR in backend/.env")
    logger.error("=" * 68)


def run_training_pipeline(args: argparse.Namespace) -> int:
    """
    Main training execution function.
    """
    dataset_dir = Path(args.data_dir).resolve()
    output_model_path = Path(args.output_model).resolve()
    report_output_path = Path(args.report_path).resolve()
    
    output_model_path.parent.mkdir(parents=True, exist_ok=True)
    report_output_path.parent.mkdir(parents=True, exist_ok=True)

    logger.info("=" * 68)
    logger.info("MODULE 4.3 — REAL IMAGE DETECTION MODEL TRAINING PIPELINE")
    logger.info("=" * 68)
    logger.info("Dataset Directory:    %s", dataset_dir)
    logger.info("Output Model Path:    %s", output_model_path)
    logger.info("Report Output Path:   %s", report_output_path)
    logger.info("Batch Size:           %d", args.batch_size)
    logger.info("Image Dimensions:     %dx%d", args.image_size, args.image_size)
    logger.info("Stage 1 Epochs:       %d (lr=%s)", args.epochs_stage1, args.lr_stage1)
    logger.info("Stage 2 Epochs:       %d (lr=%s, fine_tune_layers=%d)", args.epochs_stage2, args.lr_stage2, args.fine_tune_layers)
    logger.info("=" * 68)

    # 1. Discover samples (check for pre-split structure first)
    split_dirs: Dict[str, Path] = {}
    if dataset_dir.exists():
        for entry in dataset_dir.iterdir():
            if entry.is_dir():
                s = SPLIT_ALIASES.get(entry.name.lower())
                if s:
                    split_dirs[s] = entry

    if "train" in split_dirs and ("valid" in split_dirs or "val" in split_dirs):
        logger.info("Detected official pre-partitioned split structure: %s", ", ".join(split_dirs.keys()))
        train_samples = discover_split_dir_samples(split_dirs["train"], max_samples_per_class=args.max_samples_per_class)
        val_dir = split_dirs.get("valid") or split_dirs.get("val")
        val_samples = discover_split_dir_samples(val_dir, max_samples_per_class=args.max_samples_per_class)
        test_samples = discover_split_dir_samples(split_dirs["test"], max_samples_per_class=args.max_samples_per_class) if "test" in split_dirs else []
        samples = train_samples + val_samples + test_samples

        if not samples:
            print_missing_dataset_guide(dataset_dir)
            return 2

        # Reproducibly shuffle training samples so paths and labels are thoroughly mixed
        import random
        rng = random.Random(args.seed)
        rng.shuffle(train_samples)
        logger.info("Shuffled %d training samples with reproducible seed %d", len(train_samples), args.seed)
    else:
        # Fallback to flat directory discovery and grouped partition
        samples = discover_dataset(dataset_dir, max_samples_per_class=args.max_samples_per_class)
        if not samples:
            print_missing_dataset_guide(dataset_dir)
            return 2

        # Partition into train, validation, and test splits with group protection
        train_samples, val_samples, test_samples = split_samples_grouped(
            samples=samples,
            train_ratio=args.train_ratio,
            val_ratio=args.val_ratio,
            test_ratio=args.test_ratio,
            random_seed=args.seed,
        )

    label_counts = Counter(s.label for s in samples)
    logger.info("Found %d total image samples: %d Real, %d Deepfake",
                len(samples), label_counts.get(0, 0), label_counts.get(1, 0))

    if label_counts.get(0, 0) == 0 or label_counts.get(1, 0) == 0:
        logger.error("Dataset must contain both Real and Deepfake images for binary classification.")
        print_missing_dataset_guide(dataset_dir)
        return 2

    logger.info("Data Splits:")
    logger.info("  Train:      %d samples (Real: %d, Fake: %d)",
                len(train_samples), sum(1 for s in train_samples if s.label == 0), sum(1 for s in train_samples if s.label == 1))
    logger.info("  Validation: %d samples (Real: %d, Fake: %d)",
                len(val_samples), sum(1 for s in val_samples if s.label == 0), sum(1 for s in val_samples if s.label == 1))
    logger.info("  Test:       %d samples (Real: %d, Fake: %d)",
                len(test_samples), sum(1 for s in test_samples if s.label == 0), sum(1 for s in test_samples if s.label == 1))

    # Verify no file leakage across splits
    train_paths = {str(s.path.resolve()) for s in train_samples}
    val_paths = {str(s.path.resolve()) for s in val_samples}
    test_paths = {str(s.path.resolve()) for s in test_samples}
    overlap = (train_paths & val_paths) | (train_paths & test_paths) | (val_paths & test_paths)
    assert not overlap, f"Fatal: Split leakage detected across splits: {overlap}"
    logger.info("Split Isolation Check: PASSED (Zero file overlap across train/valid/test splits)")

    # 3. Import TensorFlow and build model architecture
    import tensorflow as tf
    from sklearn.utils.class_weight import compute_class_weight
    from app.ml.image_model import build_image_detector_model

    # Compute class weights for class balancing
    train_labels = np.array([s.label for s in train_samples])
    classes = np.unique(train_labels)
    class_weights_arr = compute_class_weight(class_weight="balanced", classes=classes, y=train_labels)
    class_weight_dict = {int(c): float(w) for c, w in zip(classes, class_weights_arr)}
    logger.info("Calculated Class Weights: %s", class_weight_dict)

    # 4. Create tf.data datasets
    train_ds = build_tf_dataset(train_samples, image_size=args.image_size, batch_size=args.batch_size, is_training=True, seed=args.seed)
    val_ds = build_tf_dataset(val_samples, image_size=args.image_size, batch_size=args.batch_size, is_training=False)
    test_ds = build_tf_dataset(test_samples, image_size=args.image_size, batch_size=args.batch_size, is_training=False)

    # Verify mixed-class batches on training dataset
    for _, y_batch in train_ds.take(1):
        real_count = int(tf.reduce_sum(tf.cast(y_batch == 0, tf.int32)).numpy())
        fake_count = int(tf.reduce_sum(tf.cast(y_batch == 1, tf.int32)).numpy())
        logger.info("Batch 1 Verification: Real=%d, Fake=%d (Total=%d). Mixed classes: %s",
                    real_count, fake_count, len(y_batch), "YES" if (real_count > 0 and fake_count > 0) else "NO")

    if args.dry_run:
        logger.info("[DRY RUN] Dataset discovery, split validation, and batch mixing check successful. Halting before training.")
        return 0

    # 5. Build or Resume Model
    if args.resume and output_model_path.exists():
        logger.info("Resuming training from checkpoint: %s", output_model_path)
        model = tf.keras.models.load_model(str(output_model_path))
    else:
        logger.info("Building new MobileNetV2 image detector...")
        model = build_image_detector_model(image_size=args.image_size)

    callbacks_stage1 = [
        tf.keras.callbacks.EarlyStopping(monitor="val_loss", patience=args.patience, restore_best_weights=True, verbose=1),
        tf.keras.callbacks.ModelCheckpoint(filepath=str(output_model_path), monitor="val_loss", save_best_only=True, verbose=1),
        tf.keras.callbacks.ReduceLROnPlateau(monitor="val_loss", factor=0.5, patience=args.lr_patience, min_lr=1e-7, verbose=1),
    ]

    start_time = time.time()

    # ==========================================================
    # STAGE 1: Train Classification Head (Backbone Frozen)
    # ==========================================================
    # ==========================================================
    # STAGE 1: Train Classification Head (Backbone Frozen)
    # ==========================================================
    backbone = None
    for layer in model.layers:
        if isinstance(layer, tf.keras.Model) and hasattr(layer, "layers"):
            backbone = layer
            break
    if backbone is None:
        raise RuntimeError("MobileNetV2 backbone layer not found in model.")

    history_stage1 = None
    if args.epochs_stage1 > 0:
        logger.info("\n--- STARTING STAGE 1: Train Classification Head ---")
        backbone.trainable = False

        model.compile(
            optimizer=tf.keras.optimizers.Adam(learning_rate=args.lr_stage1),
            loss=tf.keras.losses.BinaryCrossentropy(),
            metrics=[
                tf.keras.metrics.BinaryAccuracy(name="accuracy"),
                tf.keras.metrics.AUC(name="auc"),
            ],
        )

        history_stage1 = model.fit(
            train_ds,
            validation_data=val_ds,
            epochs=args.epochs_stage1,
            callbacks=callbacks_stage1,
            class_weight=class_weight_dict,
            verbose=1,
        )
    else:
        logger.info("\n--- SKIPPING STAGE 1 (epochs_stage1=0, resuming with trained head) ---")

    # ==========================================================
    # STAGE 2: Fine-Tune Selected MobileNetV2 Layers
    # ==========================================================
    history_stage2 = None
    if args.epochs_stage2 > 0:
        logger.info("\n--- STARTING STAGE 2: Fine-Tuning Top %d MobileNetV2 Layers ---", args.fine_tune_layers)
        backbone.trainable = True
        # Freeze all lower layers except top N
        for layer in backbone.layers[:-args.fine_tune_layers]:
            layer.trainable = False

        model.compile(
            optimizer=tf.keras.optimizers.Adam(learning_rate=args.lr_stage2),
            loss=tf.keras.losses.BinaryCrossentropy(),
            metrics=[
                tf.keras.metrics.BinaryAccuracy(name="accuracy"),
                tf.keras.metrics.AUC(name="auc"),
            ],
        )

        callbacks_stage2 = [
            tf.keras.callbacks.EarlyStopping(monitor="val_loss", patience=args.patience, restore_best_weights=True, verbose=1),
            tf.keras.callbacks.ModelCheckpoint(filepath=str(output_model_path), monitor="val_loss", save_best_only=True, verbose=1),
            tf.keras.callbacks.ReduceLROnPlateau(monitor="val_loss", factor=0.5, patience=args.lr_patience, min_lr=1e-8, verbose=1),
        ]

        history_stage2 = model.fit(
            train_ds,
            validation_data=val_ds,
            epochs=args.epochs_stage2,
            callbacks=callbacks_stage2,
            class_weight=class_weight_dict,
            verbose=1,
        )

    total_training_time_sec = round(time.time() - start_time, 2)

    # 6. Evaluate on Test Set with Best Saved Weights
    logger.info("\n--- EVALUATING BEST SAVED MODEL ON UNSEEN TEST SET ---")
    best_model = tf.keras.models.load_model(str(output_model_path))

    # Diagnostic: Check classifier activations (fc_act) on test data to ensure neurons are active
    dead_neurons_count = 0
    act_stats = {}
    try:
        act_layer = best_model.get_layer("fc_act")
        act_extractor = tf.keras.Model(inputs=best_model.input, outputs=act_layer.output)
        collected_acts = []
        for b_x, _ in test_ds.take(4):
            collected_acts.append(act_extractor(b_x, training=False).numpy())
        all_acts = np.concatenate(collected_acts, axis=0)  # shape (N, 128)
        # In LeakyReLU, inactive region is scaled by 0.1, whereas dead ReLU is exactly 0.0 or constantly non-firing
        dead_mask = np.all(all_acts <= 0, axis=0) | np.all(all_acts == 0, axis=0)
        dead_neurons_count = int(np.sum(dead_mask))
        act_stats = {
            "total_neurons": int(all_acts.shape[1]),
            "dead_neurons": dead_neurons_count,
            "mean_activation": round(float(np.mean(all_acts)), 4),
            "std_activation": round(float(np.std(all_acts)), 4),
            "min_activation": round(float(np.min(all_acts)), 4),
            "max_activation": round(float(np.max(all_acts)), 4),
        }
        logger.info("Classifier Activation Diagnostic (fc_act): Dead neurons: %d/%d, Mean: %.4f, Range: [%.4f, %.4f]",
                    dead_neurons_count, act_stats["total_neurons"], act_stats["mean_activation"],
                    act_stats["min_activation"], act_stats["max_activation"])
    except Exception as exc:
        logger.warning("Could not run activation diagnostic: %s", exc)

    test_y_true: List[int] = []
    test_y_pred_probs: List[float] = []

    for batch_x, batch_y in test_ds:
        preds = best_model.predict_on_batch(batch_x)
        test_y_pred_probs.extend(preds.flatten().tolist())
        test_y_true.extend(batch_y.numpy().astype(int).tolist())

    metrics = compute_metrics(np.array(test_y_true), np.array(test_y_pred_probs))

    # Compute real vs. fake probability distributions
    real_indices = [i for i, y in enumerate(test_y_true) if y == 0]
    fake_indices = [i for i, y in enumerate(test_y_true) if y == 1]
    real_probs = [test_y_pred_probs[i] for i in real_indices]
    fake_probs = [test_y_pred_probs[i] for i in fake_indices]

    prob_distributions = {
        "real": {
            "count": len(real_probs),
            "mean": round(float(np.mean(real_probs)), 4) if real_probs else 0.0,
            "std": round(float(np.std(real_probs)), 4) if real_probs else 0.0,
            "min": round(float(np.min(real_probs)), 4) if real_probs else 0.0,
            "max": round(float(np.max(real_probs)), 4) if real_probs else 0.0,
        },
        "fake": {
            "count": len(fake_probs),
            "mean": round(float(np.mean(fake_probs)), 4) if fake_probs else 0.0,
            "std": round(float(np.std(fake_probs)), 4) if fake_probs else 0.0,
            "min": round(float(np.min(fake_probs)), 4) if fake_probs else 0.0,
            "max": round(float(np.max(fake_probs)), 4) if fake_probs else 0.0,
        },
        "predicted_counts": {
            "real_predicted": int(sum(1 for p in test_y_pred_probs if p < 0.5)),
            "fake_predicted": int(sum(1 for p in test_y_pred_probs if p >= 0.5)),
        },
    }

    # Determine best validation score and epoch
    val_loss_hist = list(history_stage1.history.get("val_loss", [])) if history_stage1 else []
    if history_stage2 and "val_loss" in history_stage2.history:
        val_loss_hist.extend(history_stage2.history["val_loss"])
    best_val_loss = round(float(min(val_loss_hist)), 4) if val_loss_hist else None
    best_epoch = int(np.argmin(val_loss_hist) + 1) if val_loss_hist else 1

    # 7. Compile and save Training/Evaluation Report
    training_history = {
        "stage1": {k: [round(float(v), 5) for v in vals] for k, vals in history_stage1.history.items()} if history_stage1 else {},
        "stage2": {k: [round(float(v), 5) for v in vals] for k, vals in history_stage2.history.items()} if history_stage2 else {},
    }

    report = {
        "dataset_path": str(dataset_dir),
        "total_images": len(samples),
        "split_counts": {
            "train": len(train_samples),
            "validation": len(val_samples),
            "test": len(test_samples),
        },
        "training_time_seconds": total_training_time_sec,
        "best_epoch": best_epoch,
        "best_val_loss": best_val_loss,
        "metrics": metrics,
        "probability_distributions": prob_distributions,
        "activation_diagnostic": act_stats,
        "training_history": training_history,
        "model_artifact": str(output_model_path),
        "model_architecture": "MobileNetV2 + Rescaling + GAP + Dense(128) + BatchNormalization + LeakyReLU(0.1) + Dropout(0.3) + Dense(1, sigmoid)",
        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    }

    with open(report_output_path, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)

    # 8. Reload Saved Model and Verify Inference
    logger.info("\n--- RELOAD AND TEST SAVED MODEL FROM DISK ---")
    reloaded_model = tf.keras.models.load_model(str(output_model_path))
    real_test_sample = next((s for s in test_samples if s.label == 0), None)
    fake_test_sample = next((s for s in test_samples if s.label == 1), None)

    reload_results = {}
    if real_test_sample and fake_test_sample:
        from app.ml.image_preprocessing import load_image_to_rgb, preprocess_image_tensor
        real_rgb = load_image_to_rgb(real_test_sample.path)
        fake_rgb = load_image_to_rgb(fake_test_sample.path)
        real_tensor = preprocess_image_tensor(real_rgb)
        fake_tensor = preprocess_image_tensor(fake_rgb)

        real_prob = float(reloaded_model(real_tensor, training=False).numpy()[0, 0])
        fake_prob = float(reloaded_model(fake_tensor, training=False).numpy()[0, 0])
        reload_results = {
            "real_sample_path": str(real_test_sample.path),
            "real_sample_prob": round(real_prob, 4),
            "fake_sample_path": str(fake_test_sample.path),
            "fake_sample_prob": round(fake_prob, 4),
            "reload_test_passed": bool(real_prob < 0.5 and fake_prob >= 0.5),
        }
        logger.info("Reload Test: Real Sample Prob: %.4f (Label: 0), Fake Sample Prob: %.4f (Label: 1)",
                    real_prob, fake_prob)

    report["reload_verification"] = reload_results
    with open(report_output_path, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)

    logger.info("=" * 68)
    logger.info("TRAINING AND TEST EVALUATION COMPLETED SUCCESSFULLY")
    logger.info("=" * 68)
    logger.info("Dataset Used:         %s", dataset_dir)
    logger.info("Number of Images:     %d", len(samples))
    logger.info("Train/Val/Test:       %d / %d / %d", len(train_samples), len(val_samples), len(test_samples))
    logger.info("Training Time:        %.2fs", total_training_time_sec)
    logger.info("Best Epoch:           %s", best_epoch)
    logger.info("Best Validation Loss: %s", best_val_loss)
    logger.info("Test Accuracy:        %.4f", metrics["accuracy"])
    logger.info("Precision:            %.4f", metrics["precision"])
    logger.info("Recall:               %.4f", metrics["recall"])
    logger.info("F1 Score:             %.4f", metrics["f1_score"])
    logger.info("ROC-AUC:              %.4f", metrics["roc_auc"])
    logger.info("Confusion Matrix:     %s", metrics["confusion_matrix"])
    logger.info("Real Probs:           Mean=%.4f (Min=%.4f, Max=%.4f)",
                prob_distributions["real"]["mean"], prob_distributions["real"]["min"], prob_distributions["real"]["max"])
    logger.info("Fake Probs:           Mean=%.4f (Min=%.4f, Max=%.4f)",
                prob_distributions["fake"]["mean"], prob_distributions["fake"]["min"], prob_distributions["fake"]["max"])
    logger.info("Predicted Counts:     Real=%d, Fake=%d",
                prob_distributions["predicted_counts"]["real_predicted"], prob_distributions["predicted_counts"]["fake_predicted"])
    logger.info("Dead Neurons:         %d", dead_neurons_count)
    logger.info("Model File Created:   %s", output_model_path)
    logger.info("Report File Created:  %s", report_output_path)
    logger.info("=" * 68)

    return 0


def main():
    parser = argparse.ArgumentParser(description="Train real MobileNetV2 single-image deepfake detector.")
    parser.add_argument(
        "--data-dir",
        type=str,
        default=str(settings.image_dataset_path),
        help="Path to folder containing 'real' and 'deepfake' subdirectories.",
    )
    parser.add_argument(
        "--output-model",
        type=str,
        default=str(settings.image_model_artifact_path),
        help="Destination path for the best model .keras file.",
    )
    parser.add_argument(
        "--report-path",
        type=str,
        default=str(settings.resolve_path("backend/artifacts/models/image_model_training_report.json")),
        help="Destination path for JSON training and evaluation report.",
    )
    parser.add_argument("--image-size", type=int, default=224, help="Target image input dimension.")
    parser.add_argument("--batch-size", type=int, default=32, help="Mini-batch size.")
    parser.add_argument("--epochs-stage1", type=int, default=10, help="Epochs for training dense head.")
    parser.add_argument("--epochs-stage2", type=int, default=10, help="Epochs for fine-tuning top layers.")
    parser.add_argument("--lr-stage1", type=float, default=1e-3, help="Stage 1 learning rate.")
    parser.add_argument("--lr-stage2", type=float, default=1e-5, help="Stage 2 fine-tuning learning rate.")
    parser.add_argument("--fine-tune-layers", type=int, default=30, help="Number of MobileNetV2 top layers to unfreeze.")
    parser.add_argument("--patience", type=int, default=5, help="EarlyStopping patience.")
    parser.add_argument("--lr-patience", type=int, default=2, help="ReduceLROnPlateau patience.")
    parser.add_argument("--train-ratio", type=float, default=0.70, help="Train split ratio.")
    parser.add_argument("--val-ratio", type=float, default=0.15, help="Validation split ratio.")
    parser.add_argument("--test-ratio", type=float, default=0.15, help="Test split ratio.")
    parser.add_argument("--seed", type=int, default=42, help="Random seed for reproducibility.")
    parser.add_argument("--max-samples-per-class", type=int, default=None, help="Cap samples per class for quick testing.")
    parser.add_argument("--dry-run", action="store_true", help="Perform discovery and split checks without training.")
    parser.add_argument("--resume", action="store_true", help="Resume training from existing checkpoint.")

    args = parser.parse_args()
    sys.exit(run_training_pipeline(args))


if __name__ == "__main__":
    main()
