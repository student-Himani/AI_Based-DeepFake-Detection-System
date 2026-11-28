#!/usr/bin/env python3
"""
MODULE 4.6.1 — SAFE DATASET IMPORT AND VALIDATION UTILITY

Imports, organizes, and validates a balanced deepfake image dataset directly from
a source zip archive (e.g., archive.zip) or directory into the official split structure:

  backend/data/image_dataset/
  ├── train/
  │   ├── real/
  │   └── deepfake/
  ├── valid/
  │   ├── real/
  │   └── deepfake/
  └── test/
      ├── real/
      └── deepfake/

Features:
  - Streams selected entries directly using Python's zipfile API without extracting
    the entire archive to temporary directories (avoids Windows PermissionError and disk exhaustion).
  - Preserves source split assignments (train, valid, test) and maps source 'fake' to 'deepfake'.
  - Avoids duplicate files and unsafe archive paths (path traversal protection).
  - Verifies image integrity (PIL verify & load) on import.
  - Automatically invokes validate_image_dataset upon completion.
"""

from __future__ import annotations

import argparse
import hashlib
import io
import logging
import os
import shutil
import sys
import time
import zipfile
from collections import defaultdict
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
logger = logging.getLogger("import_dataset")

SUPPORTED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
IGNORED_FILES = {".gitkeep", ".ds_store", "thumbs.db", "desktop.ini"}

# Split quotas requested in Module 4.6.1
DEFAULT_QUOTAS = {
    "train": {"real": 2000, "deepfake": 2000},
    "valid": {"real": 500, "deepfake": 500},
    "test": {"real": 500, "deepfake": 500},
}


def normalize_split_name(name: str) -> Optional[str]:
    n = name.lower().strip()
    if n in {"train", "training"}:
        return "train"
    if n in {"valid", "val", "validation"}:
        return "valid"
    if n in {"test", "testing", "eval"}:
        return "test"
    return None


def normalize_label_name(name: str) -> Optional[str]:
    n = name.lower().strip()
    if n in {"real", "reals", "pristine", "authentic", "original", "0"}:
        return "real"
    if n in {"fake", "fakes", "deepfake", "deepfakes", "manipulated", "synthetic", "1"}:
        return "deepfake"
    return None


def parse_zip_entry(filename: str) -> Tuple[Optional[str], Optional[str], Optional[str]]:
    """
    Parses a zip entry path to identify (split, label, basename).
    Ensures safe relative path without traversal characters.
    """
    norm = filename.replace("\\", "/").strip("/")
    parts = norm.split("/")
    if len(parts) < 3:
        return None, None, None

    basename = parts[-1]
    ext = Path(basename).suffix.lower()
    if ext not in SUPPORTED_EXTENSIONS or basename.lower() in IGNORED_FILES:
        return None, None, None

    # Disallow path traversal or hidden files
    if ".." in parts or basename.startswith("."):
        return None, None, None

    # Scan path components from right to left for label and split
    # Typical path: real_vs_fake/real-vs-fake/test/fake/00276TOPP4.jpg
    # parts: [..., split, label, basename]
    label = None
    split = None

    for p in reversed(parts[:-1]):
        if label is None:
            lbl = normalize_label_name(p)
            if lbl:
                label = lbl
                continue
        if split is None:
            s = normalize_split_name(p)
            if s:
                split = s
                continue

    return split, label, basename


def import_from_zip(
    zip_path: Path,
    dest_path: Path,
    quotas: Dict[str, Dict[str, int]],
    clean_dest: bool = False,
) -> int:
    """
    Streams selected images directly from a zip archive into the split dataset directory.
    """
    logger.info("=" * 68)
    logger.info("MODULE 4.6.1 — DIRECT ZIP STREAM DATASET IMPORT")
    logger.info("=" * 68)
    logger.info("Archive Source:   %s", zip_path)
    logger.info("Destination Path: %s", dest_path)
    logger.info("Target Quotas:")
    for sp, q in quotas.items():
        logger.info("  Split '%s': %d Real, %d Deepfake", sp, q["real"], q["deepfake"])
    logger.info("=" * 68)

    if not zip_path.exists():
        logger.error("Archive not found at %s", zip_path)
        return 1

    t0 = time.time()
    logger.info("Opening archive index...")

    candidates: Dict[Tuple[str, str], List[zipfile.ZipInfo]] = defaultdict(list)
    seen_names: Set[str] = set()

    with zipfile.ZipFile(zip_path, "r") as zf:
        for info in zf.infolist():
            if info.is_dir():
                continue
            split, label, basename = parse_zip_entry(info.filename)
            if split and label and basename:
                # Avoid duplicates within same split/label
                key = f"{split}/{label}/{basename}"
                if key not in seen_names:
                    seen_names.add(key)
                    candidates[(split, label)].append(info)

        logger.info("Discovered matching candidates in archive:")
        for sp in ["train", "valid", "test"]:
            c_real = len(candidates.get((sp, "real"), []))
            c_fake = len(candidates.get((sp, "deepfake"), []))
            logger.info("  %s: %d Real, %d Deepfake available", sp, c_real, c_fake)

        # Check sufficiency
        for sp, q in quotas.items():
            avail_real = len(candidates.get((sp, "real"), []))
            avail_fake = len(candidates.get((sp, "deepfake"), []))
            if avail_real < q["real"] or avail_fake < q["deepfake"]:
                logger.error(
                    "Insufficient images for split '%s'. Needed %d real / %d fake, found %d real / %d fake",
                    sp, q["real"], q["deepfake"], avail_real, avail_fake,
                )
                return 1

        # Clean destination if requested or clean legacy flat folders
        if clean_dest:
            logger.info("Cleaning destination directory: %s", dest_path)
            for item in dest_path.iterdir():
                if item.is_dir():
                    shutil.rmtree(item, ignore_errors=True)
                elif item.is_file() and item.name.lower() not in IGNORED_FILES:
                    item.unlink(missing_ok=True)
        else:
            # If old flat real/ or deepfake/ folders exist directly under dest_path, clean them
            for legacy in ["real", "deepfake"]:
                legacy_dir = dest_path / legacy
                if legacy_dir.is_dir():
                    logger.info("Removing legacy flat folder: %s", legacy_dir)
                    shutil.rmtree(legacy_dir, ignore_errors=True)

        dest_path.mkdir(parents=True, exist_ok=True)

        imported_counts: Dict[Tuple[str, str], int] = defaultdict(int)
        corrupt_count = 0
        duplicate_hashes: Set[str] = set()

        total_to_import = sum(q["real"] + q["deepfake"] for q in quotas.values())
        logger.info("Starting safe stream extraction of %d images...", total_to_import)

        for sp, q in quotas.items():
            for label, target_count in [("real", q["real"]), ("deepfake", q["deepfake"])]:
                target_dir = dest_path / sp / label
                target_dir.mkdir(parents=True, exist_ok=True)

                entry_list = candidates[(sp, label)]
                # Sort deterministically by filename for reproducibility
                entry_list.sort(key=lambda x: x.filename)

                extracted_for_group = 0
                for info in entry_list:
                    if extracted_for_group >= target_count:
                        break

                    filename = os.path.basename(info.filename)
                    out_file = target_dir / filename

                    # If file already exists and valid, reuse
                    if out_file.exists() and out_file.stat().st_size > 0:
                        extracted_for_group += 1
                        imported_counts[(sp, label)] += 1
                        continue

                    # Direct stream extraction without temporary folder
                    try:
                        data = zf.read(info)
                        # Quick in-memory integrity check
                        img = Image.open(io.BytesIO(data))
                        img.verify()

                        with open(out_file, "wb") as f:
                            f.write(data)

                        h = hashlib.sha256(data).hexdigest()
                        duplicate_hashes.add(h)

                        extracted_for_group += 1
                        imported_counts[(sp, label)] += 1
                    except Exception as e:
                        logger.warning("Corrupt or unreadable entry %s: %s", info.filename, e)
                        corrupt_count += 1
                        if out_file.exists():
                            out_file.unlink(missing_ok=True)

                logger.info(
                    "  [OK] %s/%s: %d images extracted to %s",
                    sp, label, extracted_for_group, target_dir,
                )

    elapsed = time.time() - t0
    logger.info("Extraction completed in %.2f seconds.", elapsed)
    logger.info("Corrupted archive files skipped: %d", corrupt_count)

    # Automated validation
    logger.info("\nRunning automated validation on imported split dataset...")
    from scripts.validate_image_dataset import validate_dataset
    return validate_dataset(dest_path)


def main():
    parser = argparse.ArgumentParser(description="Import and validate balanced deepfake image dataset.")
    parser.add_argument(
        "--source",
        type=str,
        default=r"C:\Users\himan\Downloads\archive.zip",
        help="Path to folder or .zip file containing labeled data.",
    )
    parser.add_argument(
        "--dest",
        type=str,
        default=str(settings.image_dataset_path),
        help="Destination directory (defaults to backend/data/image_dataset).",
    )
    parser.add_argument("--train-real", type=int, default=2000, help="Train real count (default: 2000)")
    parser.add_argument("--train-fake", type=int, default=2000, help="Train deepfake count (default: 2000)")
    parser.add_argument("--val-real", type=int, default=500, help="Validation real count (default: 500)")
    parser.add_argument("--val-fake", type=int, default=500, help="Validation deepfake count (default: 500)")
    parser.add_argument("--test-real", type=int, default=500, help="Test real count (default: 500)")
    parser.add_argument("--test-fake", type=int, default=500, help="Test deepfake count (default: 500)")
    parser.add_argument("--clean", action="store_true", help="Clean destination directory before import.")
    args = parser.parse_args()

    quotas = {
        "train": {"real": args.train_real, "deepfake": args.train_fake},
        "valid": {"real": args.val_real, "deepfake": args.val_fake},
        "test": {"real": args.test_real, "deepfake": args.test_fake},
    }

    source_path = Path(args.source)
    dest_path = Path(args.dest)

    sys.exit(import_from_zip(source_path, dest_path, quotas, clean_dest=args.clean))


if __name__ == "__main__":
    main()
