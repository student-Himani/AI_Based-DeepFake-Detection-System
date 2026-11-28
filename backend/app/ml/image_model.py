import logging
import os
from pathlib import Path
from typing import Tuple, Dict, Any, Optional

os.environ["TF_ENABLE_ONEDNN_OPTS"] = "0"
os.environ["TF_CPP_MIN_LOG_LEVEL"] = "2"

try:
    import tensorflow as tf
    from tensorflow.keras import Model, layers
except ImportError:
    tf = None
    Model = object
    layers = None

from app.core.config import settings

logger = logging.getLogger(__name__)


def build_image_detector_model(
    image_size: int = settings.image_size,
    trainable_backbone: bool = False,
) -> Any:
    """
    Builds the dedicated single-image deepfake detector model architecture.
    Pipeline:
        Image (224, 224, 3)
         ↓
        Rescaling(scale=2.0, offset=-1.0) -> [-1.0, 1.0]
         ↓
        MobileNetV2 (pretrained ImageNet spatial backbone, pooling='avg')
         ↓
        Global Average Pooling (1280 feature embeddings)
         ↓
        Dense(128) + BatchNormalization + LeakyReLU(0.1) + Dropout(0.3)
         ↓
        Dense(1, sigmoid)
         ↓
        Probability (0.0=Authentic, 1.0=Deepfake)
    """
    if tf is None:
        raise RuntimeError("TensorFlow is not installed in the environment.")

    # 1. Base Pre-trained Spatial Backbone
    base_model = tf.keras.applications.MobileNetV2(
        input_shape=(image_size, image_size, 3),
        include_top=False,
        weights="imagenet",
        pooling="avg",
    )
    base_model.trainable = trainable_backbone

    # 2. Input Layer (accepts normalized float tensors with values in [0.0, 1.0])
    inputs = layers.Input(shape=(image_size, image_size, 3), name="image_input")

    # 3. Backbone Normalization: maps [0.0, 1.0] to [-1.0, 1.0] as expected by ImageNet MobileNetV2
    normalized_inputs = layers.Rescaling(scale=2.0, offset=-1.0, name="mobilenetv2_normalization")(inputs)

    # 4. Backbone Feature Extraction
    features = base_model(normalized_inputs)

    # 5. Stable Classification Head (Dense -> BatchNorm -> LeakyReLU -> Dropout -> Sigmoid)
    dense = layers.Dense(128, name="fc_projection")(features)
    bn = layers.BatchNormalization(name="fc_bn")(dense)
    act = layers.LeakyReLU(negative_slope=0.1, name="fc_act")(bn)
    dropout = layers.Dropout(0.3, name="head_dropout")(act)
    outputs = layers.Dense(1, activation="sigmoid", name="deepfake_probability")(dropout)

    # 6. Assemble Model
    model = Model(inputs=inputs, outputs=outputs, name="mobilenetv2_image_deepfake_detector")
    model.compile(
        optimizer=tf.keras.optimizers.Adam(learning_rate=1e-4),
        loss="binary_crossentropy",
        metrics=[
            "accuracy",
            tf.keras.metrics.AUC(name="auc"),
        ],
    )
    return model


def check_image_model_status() -> Dict[str, Any]:
    """
    Inspects and clearly reports the status of the single-image deepfake detector.
    Reports:
        Image model architecture: READY / UNAVAILABLE
        Image model weights: AVAILABLE / NOT AVAILABLE
        Real image inference: READY / NOT READY
    """
    weights_path: Path = settings.image_model_artifact_path
    weights_exist: bool = weights_path.exists() and weights_path.is_file()

    architecture_status = "READY" if tf is not None else "UNAVAILABLE (TensorFlow Missing)"
    weights_status = "AVAILABLE" if weights_exist else "NOT AVAILABLE"
    inference_status = "READY" if (architecture_status == "READY" and weights_exist) else "NOT READY"

    return {
        "model_architecture": architecture_status,
        "model_weights": weights_status,
        "real_image_inference": inference_status,
        "expected_artifact_path": str(weights_path),
        "weights_exist": weights_exist,
        "input_shape": [1, settings.image_size, settings.image_size, 3],
        "output_shape": [1, 1],
        "backbone": "MobileNetV2 (ImageNet)",
    }


def load_image_detector_model() -> Tuple[Optional[Any], Dict[str, Any]]:
    """
    Safely loads the image detector model ONLY if genuine trained weights exist on disk.
    If weights do not exist, does NOT fabricate predictions; returns (None, status).
    """
    status = check_image_model_status()

    if not status["weights_exist"]:
        logger.info(
            "Trained image detector weights not found at %s. Real image inference: NOT READY.",
            status["expected_artifact_path"],
        )
        return None, status

    if tf is None:
        logger.error("Cannot load model weights: TensorFlow is not installed.")
        return None, status

    try:
        model = tf.keras.models.load_model(status["expected_artifact_path"])
        logger.info("Successfully loaded real image deepfake detector from %s", status["expected_artifact_path"])
        return model, status
    except Exception as exc:
        logger.error("Failed to load model from %s: %s", status["expected_artifact_path"], exc)
        status["real_image_inference"] = f"ERROR: {exc}"
        return None, status
