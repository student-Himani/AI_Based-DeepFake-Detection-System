import logging
import shutil
import uuid
from pathlib import Path

import cv2
import numpy as np
from fastapi import HTTPException, UploadFile, status

from app.core.config import settings

ALLOWED_EXTENSIONS = {".mp4", ".mov", ".avi", ".mkv"}
logger = logging.getLogger(__name__)


def ensure_directories() -> None:
    settings.upload_path.mkdir(parents=True, exist_ok=True)
    (settings.upload_path / "frames").mkdir(parents=True, exist_ok=True)
    (settings.upload_path / "faces").mkdir(parents=True, exist_ok=True)
    (settings.upload_path / "reports").mkdir(parents=True, exist_ok=True)
    (settings.artifact_path / "models").mkdir(parents=True, exist_ok=True)


def validate_upload(file: UploadFile) -> None:
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported video format")


def save_upload(file: UploadFile) -> Path:
    ensure_directories()
    validate_upload(file)
    target = settings.upload_path / f"{uuid.uuid4()}_{file.filename}"
    with target.open("wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
    return target


def compress_video(input_path: Path) -> Path:
    """
    Fast pass-through to avoid slow synchronous CPU ffmpeg re-encoding on large uploads.
    """
    return input_path


def extract_frames(video_path: Path, max_frames: int | None = None) -> list[np.ndarray]:
    """
    Extracts a fixed, evenly spaced sequence of frames directly from the video file.
    Uses frame grabbing and dynamic downscaling for ultra-fast, memory-efficient extraction.
    """
    target_count = max_frames or settings.sequence_length
    capture = cv2.VideoCapture(str(video_path))
    if not capture.isOpened():
        logger.error("Could not open video file: %s", video_path)
        return []

    total_frames = int(capture.get(cv2.CAP_PROP_FRAME_COUNT))
    frames: list[np.ndarray] = []

    if total_frames <= 0:
        frame_idx = 0
        stride = settings.frame_stride
        while capture.isOpened() and len(frames) < target_count:
            success, frame = capture.read()
            if not success or frame is None:
                break
            if frame_idx % stride == 0:
                h, w = frame.shape[:2]
                if max(h, w) > 480:
                    scale = 480 / max(h, w)
                    frame = cv2.resize(frame, (int(w * scale), int(h * scale)))
                frames.append(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))
            frame_idx += 1
    else:
        step = max(1, total_frames // target_count)
        curr = 0
        while capture.isOpened() and len(frames) < target_count and curr < total_frames:
            if curr % step == 0:
                success, frame = capture.read()
                if not success or frame is None:
                    break
                h, w = frame.shape[:2]
                if max(h, w) > 480:
                    scale = 480 / max(h, w)
                    frame = cv2.resize(frame, (int(w * scale), int(h * scale)))
                frames.append(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))
            else:
                if not capture.grab():
                    break
            curr += 1

    capture.release()
    logger.info("Extracted %d frames from %s (total frames: %d)", len(frames), video_path.name, total_frames)
    return frames
