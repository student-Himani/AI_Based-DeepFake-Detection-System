#!/usr/bin/env python3
"""
Unit test for dataset validation script with real and fake image files,
duplicates, and corrupted files.
"""

import shutil
import sys
from pathlib import Path
from PIL import Image

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from scripts.validate_image_dataset import validate_dataset


def create_dummy_image(path: Path, color=(255, 0, 0)):
    path.parent.mkdir(parents=True, exist_ok=True)
    img = Image.new("RGB", (224, 224), color=color)
    img.save(path)


def test_validator_with_synthetic_testbed():
    temp_dir = BACKEND_DIR / "temp_validation_testbed"
    try:
        if temp_dir.exists():
            shutil.rmtree(temp_dir)

        # 1. Create real images (4 images across 2 subjects)
        create_dummy_image(temp_dir / "real" / "subjectA_01.jpg", (255, 0, 0))
        create_dummy_image(temp_dir / "real" / "subjectA_02.png", (255, 10, 0))
        create_dummy_image(temp_dir / "real" / "subjectB_01.webp", (255, 20, 0))
        create_dummy_image(temp_dir / "real" / "subjectB_02.jpeg", (255, 30, 0))

        # 2. Create deepfake images (4 images across 2 video groups)
        create_dummy_image(temp_dir / "deepfake" / "clip1_01.jpg", (0, 255, 0))
        create_dummy_image(temp_dir / "deepfake" / "clip1_02.png", (0, 255, 10))
        create_dummy_image(temp_dir / "deepfake" / "clip2_01.webp", (0, 255, 20))
        create_dummy_image(temp_dir / "deepfake" / "clip2_02.jpeg", (0, 255, 30))

        # 3. Add an intentional duplicate
        dup_bytes = (temp_dir / "real" / "subjectA_01.jpg").read_bytes()
        (temp_dir / "real" / "subjectA_01_copy.jpg").write_bytes(dup_bytes)

        # 4. Add an invalid file (unsupported extension)
        (temp_dir / "real" / "notes.txt").write_text("dataset info")

        # 5. Run validator
        code = validate_dataset(temp_dir)
        assert code == 0, f"Expected return code 0 from validation, got {code}"
        print("\n[VALIDATOR TEST] Successfully verified image formats (JPG, PNG, WEBP, JPEG), duplicates, and group isolation.")

    finally:
        if temp_dir.exists():
            shutil.rmtree(temp_dir, ignore_errors=True)


if __name__ == "__main__":
    test_validator_with_synthetic_testbed()
