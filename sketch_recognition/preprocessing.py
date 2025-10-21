from __future__ import annotations

import math
from typing import Tuple

import cv2
import numpy as np
from PIL import Image


def _pad_to_square(img: np.ndarray, pad_value: int = 0) -> np.ndarray:
    """Pad a grayscale image (H, W) to a square using the larger side.

    Args:
        img: uint8 array in range [0, 255]
        pad_value: background value for padding
    """
    height, width = img.shape[:2]
    if height == width:
        return img

    size = max(height, width)
    top = (size - height) // 2
    bottom = size - height - top
    left = (size - width) // 2
    right = size - width - left
    return cv2.copyMakeBorder(img, top, bottom, left, right, cv2.BORDER_CONSTANT, value=pad_value)


def _largest_contour_bbox(binary_img: np.ndarray) -> Tuple[int, int, int, int] | None:
    """Return bounding box (x, y, w, h) of the largest contour, or None if none found."""
    contours, _ = cv2.findContours(binary_img, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        return None
    largest = max(contours, key=cv2.contourArea)
    x, y, w, h = cv2.boundingRect(largest)
    return x, y, w, h


def preprocess_canvas_image(pil_image: Image.Image, target_size: Tuple[int, int] = (64, 64)) -> np.ndarray:
    """Preprocess a PIL canvas image into a normalized tensor for the CNN.

    Steps:
    - Convert to grayscale
    - Invert to get white strokes on black background
    - Denoise and binarize (Otsu threshold)
    - Find largest contour and crop with margin
    - Pad to square, resize to target_size
    - Normalize to [0, 1] and add channel + batch dims -> (1, H, W, 1)
    """
    # Convert to grayscale np array (uint8)
    gray = np.array(pil_image.convert("L"))

    # Invert to white ink on black background (model-friendly)
    inverted = cv2.bitwise_not(gray)

    # Mild denoise to smooth strokes
    blurred = cv2.medianBlur(inverted, 3)

    # Binarize using Otsu
    _, binary = cv2.threshold(blurred, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)

    # Use morphology to close tiny gaps
    kernel = np.ones((3, 3), np.uint8)
    closed = cv2.morphologyEx(binary, cv2.MORPH_CLOSE, kernel, iterations=1)

    # Crop to largest contour with margin
    bbox = _largest_contour_bbox(closed)
    if bbox is not None:
        x, y, w, h = bbox
        # Add margin proportional to max side
        margin = int(0.12 * max(w, h))
        x0 = max(0, x - margin)
        y0 = max(0, y - margin)
        x1 = min(closed.shape[1], x + w + margin)
        y1 = min(closed.shape[0], y + h + margin)
        cropped = closed[y0:y1, x0:x1]
    else:
        # No strokes drawn; keep as-is
        cropped = closed

    # Pad to square
    squared = _pad_to_square(cropped, pad_value=0)

    # Resize to target
    resized = cv2.resize(squared, target_size, interpolation=cv2.INTER_AREA)

    # Normalize to [0, 1] float32 and add dims -> (1, H, W, 1)
    normalized = resized.astype(np.float32) / 255.0
    normalized = normalized[..., np.newaxis]  # (H, W, 1)
    normalized = np.expand_dims(normalized, axis=0)  # (1, H, W, 1)
    return normalized
