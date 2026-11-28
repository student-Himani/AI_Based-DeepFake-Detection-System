import io
import logging
from pathlib import Path
from typing import Tuple, Dict, Any, Optional

import cv2
import numpy as np
from PIL import Image

logger = logging.getLogger(__name__)

# Fallback Haar Cascade detector built into OpenCV
_haar_cascade = None


def _get_haar_detector():
    global _haar_cascade
    if _haar_cascade is None:
        cascade_path = cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
        _haar_cascade = cv2.CascadeClassifier(cascade_path)
    return _haar_cascade


def load_image_to_rgb(image_input: np.ndarray | bytes | str | Path | Image.Image) -> np.ndarray:
    """
    Standardizes various image inputs into an RGB uint8 NumPy array.
    """
    if isinstance(image_input, Image.Image):
        return np.array(image_input.convert("RGB"))
    elif isinstance(image_input, bytes):
        image = Image.open(io.BytesIO(image_input)).convert("RGB")
        return np.array(image)
    elif isinstance(image_input, (str, Path)):
        image = Image.open(str(image_input)).convert("RGB")
        return np.array(image)
    elif isinstance(image_input, np.ndarray):
        if image_input.ndim == 2:
            return cv2.cvtColor(image_input, cv2.COLOR_GRAY2RGB)
        elif image_input.shape[2] == 4:
            return cv2.cvtColor(image_input, cv2.COLOR_RGBA2RGB)
        return image_input
    else:
        raise ValueError(f"Unsupported image input type: {type(image_input)}")


def detect_and_crop_face(
    image: np.ndarray | bytes | str | Path | Image.Image,
    margin_ratio: float = 0.15,
) -> Tuple[Optional[np.ndarray], Optional[Dict[str, Any]]]:
    """
    Detects the primary face in the image, crops it with boundary margin padding.
    Returns:
        (cropped_face_rgb, metadata_dict) or (None, None) if no face detected.
    """
    rgb_img = load_image_to_rgb(image)
    h, w, _ = rgb_img.shape

    # 1. Try MTCNN detection if installed and functional
    faces_detected = []
    try:
        from mtcnn import MTCNN
        detector = MTCNN()
        results = detector.detect_faces(rgb_img)
        for res in results:
            if res.get("confidence", 0) > 0.85:
                x, y, fw, fh = res["box"]
                # MTCNN can sometimes return negative x, y
                x, y = max(0, x), max(0, y)
                faces_detected.append({
                    "box": [x, y, fw, fh],
                    "confidence": float(res["confidence"]),
                    "keypoints": res.get("keypoints", {}),
                    "detector": "MTCNN",
                })
    except Exception as exc:
        logger.debug("MTCNN detector fallback to Haar Cascade: %s", exc)

    # 2. Fallback to OpenCV Haar Cascade if MTCNN did not yield results
    if not faces_detected:
        gray = cv2.cvtColor(rgb_img, cv2.COLOR_RGB2GRAY)
        detector = _get_haar_detector()
        rects = detector.detectMultiScale(
            gray,
            scaleFactor=1.1,
            minNeighbors=5,
            minSize=(60, 60),
        )
        for (x, y, fw, fh) in rects:
            faces_detected.append({
                "box": [int(x), int(y), int(fw), int(fh)],
                "confidence": 0.90,
                "keypoints": {},
                "detector": "HaarCascade",
            })

    if not faces_detected:
        return None, None

    # Pick the largest detected face as primary subject
    faces_detected.sort(key=lambda item: item["box"][2] * item["box"][3], reverse=True)
    primary = faces_detected[0]
    x, y, fw, fh = primary["box"]

    # Apply padding margin
    margin_x = int(fw * margin_ratio)
    margin_y = int(fh * margin_ratio)
    x1 = max(0, x - margin_x)
    y1 = max(0, y - margin_y)
    x2 = min(w, x + fw + margin_x)
    y2 = min(h, y + fh + margin_y)

    cropped = rgb_img[y1:y2, x1:x2]
    metadata = {
        "box": [x1, y1, x2 - x1, y2 - y1],
        "original_box": primary["box"],
        "confidence": primary["confidence"],
        "keypoints": primary["keypoints"],
        "detector": primary["detector"],
        "total_faces": len(faces_detected),
        "source_resolution": [w, h],
    }

    return cropped, metadata


def preprocess_image_tensor(
    face_crop: np.ndarray,
    target_size: Tuple[int, int] = (224, 224),
) -> np.ndarray:
    """
    Takes a cropped face RGB array, resizes it to target_size, normalizes pixel values
    to float32 in [0.0, 1.0], and expands dimensions to (1, 224, 224, 3).
    """
    if face_crop is None or face_crop.size == 0:
        raise ValueError("Cannot preprocess empty or None face crop.")

    resized = cv2.resize(face_crop, target_size, interpolation=cv2.INTER_AREA)
    normalized = resized.astype("float32") / 255.0
    tensor = np.expand_dims(normalized, axis=0)  # Shape: (1, 224, 224, 3)
    return tensor
