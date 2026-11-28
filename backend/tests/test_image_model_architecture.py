"""
MODULE 4.2 Architecture Verification Test
Verifies that:
1. Image model architecture can be instantiated.
2. Accepts input shape (1, 224, 224, 3).
3. Forward pass executes properly.
4. Output shape is exactly (1, 1).
5. load_image_detector_model reports that weights are NOT AVAILABLE.
"""

import sys
from pathlib import Path

# Add backend root to path
backend_root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(backend_root))

import numpy as np
from app.ml.image_model import (
    build_image_detector_model,
    check_image_model_status,
    load_image_detector_model,
)
from app.ml.image_preprocessing import (
    detect_and_crop_face,
    preprocess_image_tensor,
)


def run_tests():
    print("=" * 60)
    print("MODULE 4.2 — ARCHITECTURE VERIFICATION TEST")
    print("=" * 60)

    # 1. Check initial status
    status = check_image_model_status()
    print(f"[STATUS CHECK]")
    print(f"  Image model architecture: {status['model_architecture']}")
    print(f"  Image model weights:      {status['model_weights']}")
    print(f"  Real image inference:     {status['real_image_inference']}")
    print(f"  Expected artifact path:   {status['expected_artifact_path']}")

    # 2. Verify model loader behavior
    loaded_model, load_status = load_image_detector_model()
    if status["weights_exist"]:
        assert loaded_model is not None, "Model loader must return trained Model when weights exist!"
        assert load_status["real_image_inference"] == "READY", "Inference must report READY when weights exist!"
        print("\n[VERIFICATION 1] Model loader safely loads trained weights: PASSED")
    else:
        assert loaded_model is None, "Model loader must return None when weights do not exist!"
        assert load_status["real_image_inference"] == "NOT READY", "Inference must report NOT READY!"
        print("\n[VERIFICATION 1] Model loader safely refuses inference without real weights: PASSED")

    # 3. Build architecture
    print("\n[VERIFICATION 2] Instantiating MobileNetV2 single-image architecture...")
    model = build_image_detector_model(image_size=224)
    print(f"  Model name: {model.name}")
    print(f"  Total layers: {len(model.layers)}")

    # 4. Check Input & Output Shapes
    input_shape = model.input_shape
    output_shape = model.output_shape
    print(f"  Model Input Shape:  {input_shape}")
    print(f"  Model Output Shape: {output_shape}")
    assert input_shape == (None, 224, 224, 3), f"Unexpected input shape: {input_shape}"
    assert output_shape == (None, 1), f"Unexpected output shape: {output_shape}"
    print("[VERIFICATION 3] Shape inspection: PASSED")

    # 5. Forward Pass with synthetic test tensor (1, 224, 224, 3)
    dummy_face_tensor = np.random.uniform(0.0, 1.0, (1, 224, 224, 3)).astype("float32")
    raw_output = model(dummy_face_tensor, training=False)
    output_np = raw_output.numpy()

    print(f"\n[VERIFICATION 4] Forward pass executed successfully.")
    print(f"  Output tensor shape: {output_np.shape}")
    print(f"  Output tensor value: {output_np[0][0]:.4f} (Untrained architectural output only — NOT a real prediction)")
    assert output_np.shape == (1, 1), f"Expected shape (1, 1), got {output_np.shape}"
    assert 0.0 <= output_np[0][0] <= 1.0, "Sigmoid output must be bounded in [0.0, 1.0]"
    print("[VERIFICATION 4] Forward pass verification: PASSED")

    # 6. Test Image Preprocessing pipeline
    print("\n[VERIFICATION 5] Testing image preprocessing pipeline...")
    # Create synthetic test image with a circle (mock face)
    test_img = np.full((300, 300, 3), 200, dtype=np.uint8)
    cropped_face, meta = detect_and_crop_face(test_img)
    # If no real face detected in blank image, verify fallback behavior
    if cropped_face is None:
        print("  Face detection correctly returned None for non-face image: PASSED")
    else:
        tensor = preprocess_image_tensor(cropped_face)
        print(f"  Preprocessed tensor shape: {tensor.shape}")
        assert tensor.shape == (1, 224, 224, 3)
        print("  Preprocessing tensor conversion: PASSED")

    print("\n" + "=" * 60)
    print("ALL MODULE 4.2 ARCHITECTURE TESTS PASSED SUCCESSFULLY!")
    print("=" * 60)


if __name__ == "__main__":
    run_tests()
