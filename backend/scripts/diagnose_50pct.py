import os, sys
from pathlib import Path
from collections import Counter
import numpy as np

backend_dir = Path(".").resolve()
sys.path.insert(0, str(backend_dir))

import tensorflow as tf
from scripts.train_image_model import discover_split_dir_samples, build_tf_dataset
from app.ml.image_model import build_image_detector_model, load_image_detector_model
from app.ml.image_preprocessing import preprocess_image_tensor, load_image_to_rgb

print("=== 1. VERIFY DATASET LABELS AND ORDER ===", flush=True)
dataset_dir = Path("data/image_dataset")
train_samples = discover_split_dir_samples(dataset_dir / "train")
val_samples = discover_split_dir_samples(dataset_dir / "valid")
test_samples = discover_split_dir_samples(dataset_dir / "test")

print(f"Train samples count: {len(train_samples)}", flush=True)
print(f"Val samples count:   {len(val_samples)}", flush=True)
print(f"Test samples count:  {len(test_samples)}", flush=True)

# First 5 and last 5 of each class
real_train = [s for s in train_samples if s.label == 0]
fake_train = [s for s in train_samples if s.label == 1]
print(f"Train: {len(real_train)} real (label=0), {len(fake_train)} fake (label=1)", flush=True)
print(f"Sample Real: {real_train[0].path} -> label={real_train[0].label}", flush=True)
print(f"Sample Fake: {fake_train[0].path} -> label={fake_train[0].label}", flush=True)

# Check actual array order in train_samples
print(f"train_samples[0:5]: {[s.label for s in train_samples[:5]]}", flush=True)
print(f"train_samples[1995:2005]: {[s.label for s in train_samples[1995:2005]]}", flush=True)
print(f"train_samples[-5:]: {[s.label for s in train_samples[-5:]]}", flush=True)

print("\n=== 2. VERIFY SHUFFLING & BATCH DISTRIBUTION ===", flush=True)
# Test default build_tf_dataset without prior shuffle
ds = build_tf_dataset(train_samples, image_size=224, batch_size=64, is_training=True)
batch_class_distributions = []
for i, (bx, by) in enumerate(ds):
    lbls = by.numpy().astype(int)
    reals = int(sum(lbls == 0))
    fakes = int(sum(lbls == 1))
    batch_class_distributions.append((reals, fakes))

print(f"Total batches in train_ds: {len(batch_class_distributions)}", flush=True)
print("First 10 batches (real, fake):", batch_class_distributions[:10], flush=True)
print("Middle 10 batches (real, fake):", batch_class_distributions[25:35], flush=True)
print("Last 10 batches (real, fake):", batch_class_distributions[-10:], flush=True)

# Check how many batches are 100% pure real or 100% pure fake!
pure_real_batches = sum(1 for r, f in batch_class_distributions if f == 0)
pure_fake_batches = sum(1 for r, f in batch_class_distributions if r == 0)
print(f"Pure Real batches: {pure_real_batches}/{len(batch_class_distributions)}", flush=True)
print(f"Pure Fake batches: {pure_fake_batches}/{len(batch_class_distributions)}", flush=True)

print("\n=== 3. VERIFY PREPROCESSING & TENSOR VALUES ===", flush=True)
for bx, by in ds.take(1):
    print(f"Input batch shape: {bx.shape}", flush=True)
    print(f"Input batch min:   {float(tf.reduce_min(bx)):.4f}", flush=True)
    print(f"Input batch max:   {float(tf.reduce_max(bx)):.4f}", flush=True)
    print(f"Input batch mean:  {float(tf.reduce_mean(bx)):.4f}", flush=True)

print("\n=== 4. INSPECT SAVED MODEL WEIGHTS ===", flush=True)
model_path = Path("artifacts/models/image_detector_best.keras")
model = tf.keras.models.load_model(str(model_path))
print(f"Model name: {model.name}", flush=True)
for layer in model.layers:
    weights = layer.get_weights()
    weight_shapes = [w.shape for w in weights]
    weight_stats = [(float(np.min(w)), float(np.max(w)), float(np.mean(w))) for w in weights] if weights else "No weights"
    print(f"  Layer: {layer.name:<28} shapes: {weight_shapes} stats: {weight_stats}", flush=True)

print("\n=== 5. EVALUATE PREDICTION DISTRIBUTION ON TEST SET ===", flush=True)
test_ds = build_tf_dataset(test_samples, image_size=224, batch_size=64, is_training=False)
y_trues = []
y_preds = []
for bx, by in test_ds:
    preds = model.predict_on_batch(bx)
    y_preds.extend(preds.flatten().tolist())
    y_trues.extend(by.numpy().astype(int).tolist())

y_trues = np.array(y_trues)
y_preds = np.array(y_preds)

real_preds = y_preds[y_trues == 0]
fake_preds = y_preds[y_trues == 1]

print(f"Real Test Images: count={len(real_preds)}, min={np.min(real_preds):.4f}, max={np.max(real_preds):.4f}, mean={np.mean(real_preds):.4f}, std={np.std(real_preds):.6f}", flush=True)
print(f"Fake Test Images: count={len(fake_preds)}, min={np.min(fake_preds):.4f}, max={np.max(fake_preds):.4f}, mean={np.mean(fake_preds):.4f}, std={np.std(fake_preds):.6f}", flush=True)

unique_preds = len(np.unique(np.round(y_preds, 4)))
print(f"Unique prediction values (rounded 4 decimals): {unique_preds}", flush=True)
print("First 10 real predictions:", real_preds[:10].tolist(), flush=True)
print("First 10 fake predictions:", fake_preds[:10].tolist(), flush=True)

print("\n=== DIAGNOSIS COMPLETE ===", flush=True)
