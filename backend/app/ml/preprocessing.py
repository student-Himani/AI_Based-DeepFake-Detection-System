import logging
from collections.abc import Iterable

import cv2
import numpy as np

from app.core.config import settings

logger = logging.getLogger(__name__)

# Initialize Haar Cascades for ultra-fast face and eye detection
face_cascade = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
eye_cascade = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_eye.xml")


def align_face_crop(face_crop: np.ndarray) -> tuple[np.ndarray, dict]:
    """
    Detects eyes within the face crop to compute orientation angle and inter-pupillary distance.
    """
    gray = cv2.cvtColor(face_crop, cv2.COLOR_RGB2GRAY) if len(face_crop.shape) == 3 else face_crop
    eyes = eye_cascade.detectMultiScale(gray, scaleFactor=1.2, minNeighbors=3, minSize=(15, 15))
    keypoints = {}

    if len(eyes) >= 2:
        # Sort eyes left to right
        sorted_eyes = sorted(eyes, key=lambda e: e[0])
        left_eye = (sorted_eyes[0][0] + sorted_eyes[0][2] // 2, sorted_eyes[0][1] + sorted_eyes[0][3] // 2)
        right_eye = (sorted_eyes[1][0] + sorted_eyes[1][2] // 2, sorted_eyes[1][1] + sorted_eyes[1][3] // 2)
        keypoints["left_eye"] = left_eye
        keypoints["right_eye"] = right_eye

        # Alignment rotation
        dy = right_eye[1] - left_eye[1]
        dx = right_eye[0] - left_eye[0]
        angle = np.degrees(np.arctan2(dy, dx))

        if abs(angle) < 45.0:  # Avoid inverted flips
            center = (int((left_eye[0] + right_eye[0]) // 2), int((left_eye[1] + right_eye[1]) // 2))
            h, w = face_crop.shape[:2]
            M = cv2.getRotationMatrix2D(center, angle, 1.0)
            rotated = cv2.warpAffine(face_crop, M, (w, h), flags=cv2.INTER_LINEAR)
            return rotated, keypoints

    return face_crop, keypoints


def detect_and_crop_faces(frames: Iterable[np.ndarray]) -> tuple[list[np.ndarray], list[int], list[dict]]:
    """
    Fast, single-pass face extraction and normalization across sequence frames.
    Uses multi-scale search space reduction for sub-second processing.
    """
    faces: list[np.ndarray] = []
    suspicious_indices: list[int] = []
    all_keypoints: list[dict] = []

    for index, frame in enumerate(frames):
        h, w = frame.shape[:2]
        # Downscale for ultra-fast Haar detection
        scale_det = 240 / max(h, w) if max(h, w) > 240 else 1.0
        det_img = cv2.resize(frame, (int(w * scale_det), int(h * scale_det)))
        gray = cv2.cvtColor(det_img, cv2.COLOR_RGB2GRAY)
        
        detected_faces = face_cascade.detectMultiScale(
            gray,
            scaleFactor=1.2,
            minNeighbors=3,
            minSize=(30, 30),
        )

        if len(detected_faces) > 0:
            # Pick largest detected face
            x, y, fw, fh = max(detected_faces, key=lambda b: b[2] * b[3])
            
            # Map back to frame scale
            x = int(x / scale_det)
            y = int(y / scale_det)
            fw = int(fw / scale_det)
            fh = int(fh / scale_det)
            
            # Expand margin around face to include manipulation seams (jaw/forehead)
            margin_x = int(fw * 0.15)
            margin_y = int(fh * 0.15)
            x1 = max(0, x - margin_x)
            y1 = max(0, y - margin_y)
            x2 = min(w, x + fw + margin_x)
            y2 = min(h, y + fh + margin_y)
            
            crop = frame[y1:y2, x1:x2]
            aligned, kps = align_face_crop(crop)
            resized = cv2.resize(aligned, (settings.image_size, settings.image_size))
            faces.append(resized.astype("float32") / 255.0)
            if kps:
                all_keypoints.append(kps)
        else:
            # Fallback: Central crop if no isolated face detected
            ch_start = int(h * 0.15)
            ch_end = int(h * 0.85)
            cw_start = int(w * 0.2)
            cw_end = int(w * 0.8)
            crop = frame[ch_start:ch_end, cw_start:cw_end]
            if crop.size > 0:
                resized = cv2.resize(crop, (settings.image_size, settings.image_size))
                faces.append(resized.astype("float32") / 255.0)
            else:
                resized = cv2.resize(frame, (settings.image_size, settings.image_size))
                faces.append(resized.astype("float32") / 255.0)

    # Ensure we have at least settings.sequence_length faces
    if not faces:
        dummy = np.zeros((settings.image_size, settings.image_size, 3), dtype="float32")
        faces = [dummy] * settings.sequence_length

    return faces, suspicious_indices, all_keypoints


def make_sequence_tensor(faces: list[np.ndarray]) -> np.ndarray:
    """
    Constructs a batch sequence tensor shape (1, sequence_length, image_size, image_size, 3).
    """
    if not faces:
        return np.zeros((1, settings.sequence_length, settings.image_size, settings.image_size, 3), dtype="float32")
    
    sequence = faces[: settings.sequence_length]
    while len(sequence) < settings.sequence_length:
        sequence.append(sequence[-1])
    return np.expand_dims(np.stack(sequence, axis=0), axis=0)

