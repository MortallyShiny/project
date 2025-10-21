from __future__ import annotations

from typing import List, Sequence, Tuple

import numpy as np
import tensorflow as tf


def build_cnn(input_shape: Tuple[int, int, int] = (64, 64, 1), num_classes: int = 60) -> tf.keras.Model:
    """Build a compact CNN suitable for 64x64 grayscale sketches.

    The network favors low latency for interactive inference while maintaining
    reasonable capacity for 60-class classification.
    """
    inputs = tf.keras.Input(shape=input_shape, name="input")

    x = inputs
    # Block 1
    x = tf.keras.layers.Conv2D(32, 3, padding="same", use_bias=False)(x)
    x = tf.keras.layers.BatchNormalization()(x)
    x = tf.keras.layers.ReLU()(x)
    x = tf.keras.layers.Conv2D(32, 3, padding="same", use_bias=False)(x)
    x = tf.keras.layers.BatchNormalization()(x)
    x = tf.keras.layers.ReLU()(x)
    x = tf.keras.layers.MaxPooling2D(2)(x)

    # Block 2
    x = tf.keras.layers.Conv2D(64, 3, padding="same", use_bias=False)(x)
    x = tf.keras.layers.BatchNormalization()(x)
    x = tf.keras.layers.ReLU()(x)
    x = tf.keras.layers.Conv2D(64, 3, padding="same", use_bias=False)(x)
    x = tf.keras.layers.BatchNormalization()(x)
    x = tf.keras.layers.ReLU()(x)
    x = tf.keras.layers.MaxPooling2D(2)(x)

    # Block 3
    x = tf.keras.layers.Conv2D(128, 3, padding="same", use_bias=False)(x)
    x = tf.keras.layers.BatchNormalization()(x)
    x = tf.keras.layers.ReLU()(x)
    x = tf.keras.layers.MaxPooling2D(2)(x)

    x = tf.keras.layers.Flatten()(x)
    x = tf.keras.layers.Dense(256, activation="relu")(x)
    x = tf.keras.layers.Dropout(0.3)(x)
    outputs = tf.keras.layers.Dense(num_classes, activation="softmax", name="probs")(x)

    model = tf.keras.Model(inputs=inputs, outputs=outputs, name="sketch_cnn")
    model.compile(optimizer=tf.keras.optimizers.Adam(1e-3),
                  loss="sparse_categorical_crossentropy",
                  metrics=["accuracy"])
    return model


essential_keras_objects = {
    # In case we later add custom layers or losses
}


def load_or_build_model(model_path: str = "models/sketch_cnn.h5",
                        input_shape: Tuple[int, int, int] = (64, 64, 1),
                        num_classes: int = 60) -> tf.keras.Model:
    """Load a saved model if available; otherwise build a fresh one.

    The returned model is compiled and ready for inference.
    """
    try:
        model = tf.keras.models.load_model(model_path, custom_objects=essential_keras_objects)
        return model
    except Exception:
        # Fall back to a newly built model (untrained)
        return build_cnn(input_shape=input_shape, num_classes=num_classes)


def predict_topk(model: tf.keras.Model,
                 input_batch: np.ndarray,  # shape: (1, H, W, 1)
                 labels: Sequence[str],
                 k: int = 3) -> List[Tuple[str, float]]:
    """Run inference and return top-k (label, probability) pairs.

    Args:
        model: compiled tf.keras.Model producing class probabilities
        input_batch: numpy array shaped (1, H, W, 1), values in [0, 1]
        labels: class label strings
        k: number of top predictions to return
    """
    probs: np.ndarray = model.predict(input_batch, verbose=0)[0]
    k = int(max(1, min(k, len(labels))))
    top_indices = np.argsort(probs)[-k:][::-1]
    return [(labels[i], float(probs[i])) for i in top_indices]
