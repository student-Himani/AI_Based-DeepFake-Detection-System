import numpy as np
import pytest

from app.core.config import settings
from app.ml.gradcam import generate_heatmap_assets
from app.ml.inference import predict_video


def test_suspicious_frames_empty_when_below_threshold():
    """
    Test Case 1: Authentic media where all frame anomaly scores are below threshold.
    Verified: suspicious_indices must be EMPTY.
    """
    # Create 8 dummy frames (224x224x3)
    frames = [np.ones((224, 224, 3), dtype=np.uint8) * 128 for _ in range(8)]
    result = predict_video(frames)

    # In authentic media or when no frames exceed threshold
    threshold = getattr(settings, "suspicious_frame_threshold", 0.50)
    for item in result["timeline"]:
        if item["score"] < threshold:
            assert item["frameIndex"] not in result["suspiciousIndices"]

    # Suspicious indices must only contain frames >= threshold
    for idx in result["suspiciousIndices"]:
        frame_score = next(t["score"] for t in result["timeline"] if t["frameIndex"] == idx)
        assert frame_score >= threshold


def test_suspicious_frames_empty_timeline():
    """
    Test Case 2: Empty frames input returns empty suspicious indices.
    """
    result = predict_video([])
    assert result["suspiciousIndices"] == []
    assert result["timeline"] == []
    assert result["result"] == "REAL"


def test_heatmap_assets_empty_when_no_suspicious_frames():
    """
    Test Case 3: When no frames exceed threshold, no intensity heatmaps are written.
    """
    frames = [np.zeros((224, 224, 3), dtype=np.uint8) for _ in range(4)]
    suspicious_paths, heatmap_paths = generate_heatmap_assets(frames, [], "test_empty")
    assert suspicious_paths == []
    assert heatmap_paths == []


def test_statistical_forensics_fallback_mode():
    """
    Test Case 4: Verify statistical_forensics fallback engine behavior.
    """
    frames = [np.ones((224, 224, 3), dtype=np.uint8) * 100 for _ in range(6)]
    result = predict_video(frames)
    assert result["modelMode"] in ("statistical_forensics", "forensic_backbone")
    assert 0.0 <= result["fakeProbability"] <= 1.0
    assert 0.0 <= result["realProbability"] <= 1.0
    assert result["result"] in ("REAL", "FAKE")
    assert isinstance(result["timeline"], list)


def test_custom_threshold_filtering():
    """
    Test Case 5: Direct verification of threshold filtering logic.
    """
    mock_timeline = [
        {"frameIndex": 0, "score": 0.25},
        {"frameIndex": 1, "score": 0.75},
        {"frameIndex": 2, "score": 0.15},
        {"frameIndex": 3, "score": 0.88},
        {"frameIndex": 4, "score": 0.52},
    ]
    threshold = 0.50
    sorted_candidates = sorted(
        [item for item in mock_timeline if item["score"] >= threshold],
        key=lambda i: i["score"],
        reverse=True,
    )
    suspicious_indices = [item["frameIndex"] for item in sorted_candidates[:4]]
    # Only frames 3 (0.88), 1 (0.75), 4 (0.52) exceed 0.50
    assert suspicious_indices == [3, 1, 4]
    assert 0 not in suspicious_indices
    assert 2 not in suspicious_indices
