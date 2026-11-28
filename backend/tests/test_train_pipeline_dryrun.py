#!/usr/bin/env python3
"""
Unit test for train_image_model pipeline discovery, group isolation, and dry run.
"""

import shutil
import sys
from pathlib import Path

# Add backend to sys.path
BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from scripts.train_image_model import (
    discover_dataset,
    split_samples_grouped,
    extract_group_id,
    run_training_pipeline,
)
import argparse


def test_grouped_splitting():
    temp_dir = BACKEND_DIR / "temp_test_dataset"
    try:
        if temp_dir.exists():
            shutil.rmtree(temp_dir)
        
        # Create folder structure
        (temp_dir / "real" / "subject_a").mkdir(parents=True, exist_ok=True)
        (temp_dir / "real" / "subject_b").mkdir(parents=True, exist_ok=True)
        (temp_dir / "deepfake" / "fake_vid1").mkdir(parents=True, exist_ok=True)
        (temp_dir / "deepfake" / "fake_vid2").mkdir(parents=True, exist_ok=True)

        # Write dummy dummy images
        for i in range(5):
            (temp_dir / "real" / "subject_a" / f"frame_{i}.jpg").write_bytes(b"\xff\xd8\xff\xe0" + b"\x00" * 50)
            (temp_dir / "real" / "subject_b" / f"frame_{i}.jpg").write_bytes(b"\xff\xd8\xff\xe0" + b"\x00" * 50)
            (temp_dir / "deepfake" / "fake_vid1" / f"frame_{i}.jpg").write_bytes(b"\xff\xd8\xff\xe0" + b"\x00" * 50)
            (temp_dir / "deepfake" / "fake_vid2" / f"frame_{i}.jpg").write_bytes(b"\xff\xd8\xff\xe0" + b"\x00" * 50)

        # 1. Test discovery
        samples = discover_dataset(temp_dir)
        assert len(samples) == 20, f"Expected 20 samples, got {len(samples)}"
        print("[TEST 1] Discover dataset: PASSED (Found 20 samples)")

        # 2. Test group extraction
        for s in samples:
            assert s.group_id in {"real_subject_a", "real_subject_b", "deepfake_fake_vid1", "deepfake_fake_vid2"}
        print("[TEST 2] Group ID extraction: PASSED")

        # 3. Test grouped splitting with zero leakage
        train_s, val_s, test_s = split_samples_grouped(samples, train_ratio=0.5, val_ratio=0.25, test_ratio=0.25)
        train_g = {s.group_id for s in train_s}
        val_g = {s.group_id for s in val_s}
        test_g = {s.group_id for s in test_s}
        
        leakage = (train_g & val_g) | (train_g & test_g) | (val_g & test_g)
        assert not leakage, f"Leakage detected: {leakage}"
        print(f"[TEST 3] Zero group leakage verified across splits: PASSED (Train groups={train_g}, Val={val_g}, Test={test_g})")

        # 4. Test run_training_pipeline --dry-run
        args = argparse.Namespace(
            data_dir=str(temp_dir),
            output_model=str(temp_dir / "model.keras"),
            report_path=str(temp_dir / "report.json"),
            image_size=224,
            batch_size=4,
            epochs_stage1=1,
            epochs_stage2=0,
            lr_stage1=1e-3,
            lr_stage2=1e-5,
            fine_tune_layers=10,
            patience=2,
            lr_patience=1,
            train_ratio=0.5,
            val_ratio=0.25,
            test_ratio=0.25,
            seed=42,
            max_samples_per_class=None,
            dry_run=True,
            resume=False,
        )
        ret = run_training_pipeline(args)
        assert ret == 0, f"Expected return code 0 from dry run, got {ret}"
        print("[TEST 4] Dry-run execution test: PASSED")

    finally:
        if temp_dir.exists():
            shutil.rmtree(temp_dir, ignore_errors=True)


if __name__ == "__main__":
    test_grouped_splitting()
    print("\nALL TRAINING PIPELINE INTEGRATION TESTS PASSED SUCCESSFULLY!")
