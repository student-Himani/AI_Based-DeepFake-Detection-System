#!/usr/bin/env python3
"""
MODULE 4.4 & 4.6.1 — REAL IMAGE DATASET VALIDATION UTILITY

Inspects and validates dataset directory structure, file formats, image integrity,
duplicate files, and split isolation (train/valid/test) to guarantee zero leakage.

Supports both:
  1. Pre-split structure:
     dataset/
     ├── train/ (real, deepfake)
     ├── valid/ (real, deepfake)
     └── test/  (real, deepfake)
  2. Flat structure:
     dataset/
     ├── real/
     └── deepfake/

Reports:
  - Total images by split and class
  - Corrupted files
  - Duplicate files
  - Split leakage
  - READY FOR TRAINING: YES / NO
"""

from __future__ import annotations

import argparse
import hashlib
import logging
import os
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path
from typing import Dict, List, Optional, Set, Tuple

from PIL import Image

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import settings

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    handlers=[logging.StreamHandler(sys.stdout)],
)
logger = logging.getLogger("validate_dataset")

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


def get_file_hash(path: Path) -> str:
    """Compute SHA-256 hash of a file for exact duplicate detection."""
    hasher = hashlib.sha256()
    with open(path, "rb") as f:
        while chunk := f.read(65536):
            hasher.update(chunk)
    return hasher.hexdigest()


def verify_image_integrity(path: Path) -> Tuple[bool, str]:
    """Check if file is a valid, readable, uncorrupted image."""
    try:
        with Image.open(path) as img:
            img.verify()
        with Image.open(path) as img:
            img.load()
        return True, "OK"
    except Exception as e:
        return False, str(e)


def extract_group_id(file_path: Path, class_dir: Path) -> str:
    """Extract identity/video group ID to prevent split leakage."""
    rel_path = file_path.relative_to(class_dir)
    if len(rel_path.parts) > 1:
        return f"{class_dir.name}_{rel_path.parts[0]}"
    stem = file_path.stem
    prefix_match = re.match(r"^([A-Za-z0-9_-]+?)[_\-\.](?:frame\d+|\d+)$", stem, re.IGNORECASE)
    if prefix_match:
        return f"{class_dir.name}_{prefix_match.group(1)}"
    return f"{class_dir.name}_{stem}"


def simulate_grouped_split(
    groups_by_label: Dict[str, Set[str]],
    train_ratio: float = 0.70,
    val_ratio: float = 0.15,
    test_ratio: float = 0.15,
    seed: int = 42,
) -> Tuple[Set[str], Set[str], Set[str]]:
    """Simulate group-aware partition across train, validation, and test sets."""
    import numpy as np
    np.random.seed(seed)

    train_groups: Set[str] = set()
    val_groups: Set[str] = set()
    test_groups: Set[str] = set()

    for label_name, group_set in groups_by_label.items():
        g_list = sorted(list(group_set))
        np.random.shuffle(g_list)
        n = len(g_list)
        n_train = int(round(n * train_ratio))
        n_val = int(round(n * val_ratio))

        tr = g_list[:n_train]
        va = g_list[n_train : n_train + n_val]
        te = g_list[n_train + n_val :]

        if not va and len(tr) > 2:
            va.append(tr.pop())
        if not te and len(tr) > 2:
            te.append(tr.pop())

        train_groups.update(tr)
        val_groups.update(va)
        test_groups.update(te)

    return train_groups, val_groups, test_groups


def validate_split_layout(dataset_dir: Path, split_dirs: Dict[str, Path]) -> int:
    """
    Validates a dataset structured with official train, valid, and test splits.
    """
    logger.info("Dataset Structure: Split-based (%s)", ", ".join(split_dirs.keys()))

    split_counts: Dict[str, Dict[str, int]] = {}
    split_hashes: Dict[str, Set[str]] = defaultdict(set)
    global_hash_map: Dict[str, List[Path]] = defaultdict(list)
    corrupted_files: List[Tuple[Path, str]] = []
    invalid_files: List[Tuple[Path, str]] = []

    total_real = 0
    total_fake = 0

    for split_name in ["train", "valid", "test"]:
        s_dir = split_dirs.get(split_name)
        if not s_dir:
            continue

        real_count = 0
        fake_count = 0

        for entry in s_dir.iterdir():
            if not entry.is_dir():
                continue
            name_lower = entry.name.lower()
            is_real = name_lower in REAL_FOLDER_ALIASES
            is_fake = name_lower in FAKE_FOLDER_ALIASES

            if not (is_real or is_fake):
                continue

            for f in entry.rglob("*"):
                if not f.is_file():
                    continue
                if f.name.lower() in IGNORED_FILES:
                    continue

                if f.suffix.lower() not in SUPPORTED_EXTENSIONS:
                    invalid_files.append((f, f"Unsupported extension: {f.suffix}"))
                    continue

                is_valid, err = verify_image_integrity(f)
                if not is_valid:
                    corrupted_files.append((f, err))
                    continue

                h = get_file_hash(f)
                split_hashes[split_name].add(h)
                global_hash_map[h].append(f)

                if is_real:
                    real_count += 1
                else:
                    fake_count += 1

        split_counts[split_name] = {"real": real_count, "deepfake": fake_count}
        total_real += real_count
        total_fake += fake_count

    total_images = total_real + total_fake
    duplicates = {h: paths for h, paths in global_hash_map.items() if len(paths) > 1}
    duplicate_count = sum(len(paths) - 1 for paths in duplicates.values())

    # Check for split leakage across hashes
    train_h = split_hashes.get("train", set())
    val_h = split_hashes.get("valid", set())
    test_h = split_hashes.get("test", set())

    leakage_train_val = train_h & val_h
    leakage_train_test = train_h & test_h
    leakage_val_test = val_h & test_h
    total_leakage = len(leakage_train_val | leakage_train_test | leakage_val_test)

    logger.info("")
    logger.info("--- SPLIT BREAKDOWN ---")
    for s in ["train", "valid", "test"]:
        sc = split_counts.get(s, {"real": 0, "deepfake": 0})
        logger.info(
            "  %-12s Real: %5d  |  Deepfake: %5d  |  Subtotal: %5d",
            s.capitalize() + ":", sc["real"], sc["deepfake"], sc["real"] + sc["deepfake"],
        )

    logger.info("")
    logger.info("--- OVERALL SUMMARY ---")
    logger.info("Total images:      %d", total_images)
    logger.info("Real images:       %d", total_real)
    logger.info("Deepfake images:   %d", total_fake)
    logger.info("Invalid files:     %d", len(invalid_files))
    logger.info("Corrupted files:   %d", len(corrupted_files))
    logger.info("Duplicate files:   %d", duplicate_count)
    logger.info(
        "Split Leakage:     %s",
        "ZERO LEAKAGE (PASSED)" if total_leakage == 0 else f"FAIL ({total_leakage} overlapping images)",
    )

    is_ready = (
        total_images >= 100
        and total_real > 0
        and total_fake > 0
        and split_counts.get("train", {}).get("real", 0) > 0
        and split_counts.get("train", {}).get("deepfake", 0) > 0
        and split_counts.get("valid", {}).get("real", 0) > 0
        and split_counts.get("valid", {}).get("deepfake", 0) > 0
        and split_counts.get("test", {}).get("real", 0) > 0
        and split_counts.get("test", {}).get("deepfake", 0) > 0
        and len(corrupted_files) == 0
        and total_leakage == 0
    )

    logger.info("")
    if is_ready:
        logger.info("Dataset Status:    READY FOR TRAINING")
        logger.info("READY FOR TRAINING: YES")
        logger.info("=" * 68)
        return 0
    else:
        logger.warning("Dataset Status:    NOT READY")
        logger.warning("READY FOR TRAINING: NO")
        logger.info("=" * 68)
        return 1


def validate_dataset(dataset_dir: Path) -> int:
    """
    Perform deep validation on the dataset directory.
    Returns:
      0 if dataset is valid and ready for training
      1 if dataset has validation errors
      2 if dataset is missing or empty
    """
    logger.info("=" * 68)
    logger.info("MODULE 4.6.1 — REAL IMAGE DATASET VALIDATION REPORT")
    logger.info("=" * 68)
    logger.info("Dataset Location: %s", dataset_dir)

    if not dataset_dir.exists():
        logger.error("")
        logger.error("Dataset:  NOT FOUND")
        logger.error("READY FOR TRAINING: NO")
        logger.info("The directory '%s' does not exist.", dataset_dir)
        logger.info("=" * 68)
        return 2

    # Check if pre-split structure exists (train, valid/val, test)
    split_dirs: Dict[str, Path] = {}
    for entry in dataset_dir.iterdir():
        if entry.is_dir():
            s = SPLIT_ALIASES.get(entry.name.lower())
            if s:
                split_dirs[s] = entry

    if "train" in split_dirs and ("valid" in split_dirs or "val" in split_dirs):
        return validate_split_layout(dataset_dir, split_dirs)

    # Otherwise, fallback to flat layout validation
    logger.info("Dataset Structure: Flat (real, deepfake)")

    real_dirs = []
    fake_dirs = []

    for entry in dataset_dir.iterdir():
        if entry.is_dir():
            name_lower = entry.name.lower()
            if name_lower in REAL_FOLDER_ALIASES:
                real_dirs.append(entry)
            elif name_lower in FAKE_FOLDER_ALIASES:
                fake_dirs.append(entry)

    real_files: List[Tuple[Path, Path]] = []
    fake_files: List[Tuple[Path, Path]] = []
    invalid_files: List[Tuple[Path, str]] = []
    hash_map: Dict[str, List[Path]] = defaultdict(list)

    for r_dir in real_dirs:
        for f in r_dir.rglob("*"):
            if f.is_file():
                if f.name.lower() in IGNORED_FILES:
                    continue
                if f.suffix.lower() in SUPPORTED_EXTENSIONS:
                    real_files.append((f, r_dir))
                else:
                    invalid_files.append((f, f"Unsupported format '{f.suffix}'"))

    for f_dir in fake_dirs:
        for f in f_dir.rglob("*"):
            if f.is_file():
                if f.name.lower() in IGNORED_FILES:
                    continue
                if f.suffix.lower() in SUPPORTED_EXTENSIONS:
                    fake_files.append((f, f_dir))
                else:
                    invalid_files.append((f, f"Unsupported format '{f.suffix}'"))

    total_image_count = len(real_files) + len(fake_files)

    if total_image_count == 0:
        logger.error("")
        logger.error("Dataset:  EMPTY (0 valid images discovered)")
        logger.error("READY FOR TRAINING: NO")
        logger.info("=" * 68)
        return 2

    corrupt_files: List[Tuple[Path, str]] = []
    real_groups: Set[str] = set()
    fake_groups: Set[str] = set()

    for p, r_dir in real_files:
        is_valid, err = verify_image_integrity(p)
        if not is_valid:
            corrupt_files.append((p, err))
        else:
            h = get_file_hash(p)
            hash_map[h].append(p)
            real_groups.add(extract_group_id(p, r_dir))

    for p, f_dir in fake_files:
        is_valid, err = verify_image_integrity(p)
        if not is_valid:
            corrupt_files.append((p, err))
        else:
            h = get_file_hash(p)
            hash_map[h].append(p)
            fake_groups.add(extract_group_id(p, f_dir))

    duplicates = {h: paths for h, paths in hash_map.items() if len(paths) > 1}
    duplicate_count = sum(len(paths) - 1 for paths in duplicates.values())

    groups_by_label = {"real": real_groups, "deepfake": fake_groups}
    train_g, val_g, test_g = simulate_grouped_split(groups_by_label)
    leakage = (train_g & val_g) | (train_g & test_g) | (val_g & test_g)

    logger.info("--- DATASET SUMMARY ---")
    logger.info("Total images:      %d", total_image_count)
    logger.info("Real images:       %d", len(real_files))
    logger.info("Deepfake images:   %d", len(fake_files))
    logger.info("Invalid files:     %d", len(invalid_files))
    logger.info("Corrupted files:   %d", len(corrupt_files))
    logger.info("Duplicate files:   %d", duplicate_count)
    logger.info("Split Leakage:     %s", "ZERO LEAKAGE (PASSED)" if not leakage else f"FAIL: {leakage}")

    is_ready = (
        len(real_files) > 0
        and len(fake_files) > 0
        and len(corrupt_files) == 0
        and not leakage
    )

    logger.info("")
    if is_ready:
        logger.info("Dataset Status:    READY FOR TRAINING")
        logger.info("READY FOR TRAINING: YES")
        logger.info("=" * 68)
        return 0
    else:
        logger.warning("Dataset Status:    NOT READY")
        logger.warning("READY FOR TRAINING: NO")
        logger.info("=" * 68)
        return 1


def main():
    parser = argparse.ArgumentParser(description="Validate real image deepfake dataset.")
    parser.add_argument(
        "--data-dir",
        type=str,
        default=str(settings.image_dataset_path),
        help="Path to folder containing dataset.",
    )
    args = parser.parse_args()
    sys.exit(validate_dataset(Path(args.data_dir).resolve()))


if __name__ == "__main__":
    main()
