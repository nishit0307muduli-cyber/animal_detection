"""
Railway Animal Detection — File Utility Functions
"""
from __future__ import annotations
import io
import uuid
import re
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageOps

# Allowed MIME types (including common mobile camera variants)
ALLOWED_IMAGE_TYPES = {
    "image/jpeg", "image/jpg", "image/pjpeg",
    "image/png", "image/webp", "image/bmp",
    "image/tiff", "image/heic", "image/heif", "image/avif",
    "application/octet-stream",
}
ALLOWED_VIDEO_TYPES = {
    "video/mp4", "video/x-msvideo", "video/quicktime",
    "video/x-matroska", "video/webm", "video/3gpp",
}
ALLOWED_IMAGE_EXTS  = {
    ".jpg", ".jpeg", ".jfif", ".png", ".webp",
    ".bmp", ".tif", ".tiff", ".heic", ".heif", ".avif",
}
ALLOWED_VIDEO_EXTS  = {".mp4", ".avi", ".mov", ".mkv", ".webm", ".m4v", ".3gp"}

MAX_IMAGE_BYTES = 30 * 1024 * 1024   # 30 MB
MAX_VIDEO_BYTES = 500 * 1024 * 1024  # 500 MB


def safe_filename(original: str) -> str:
    """Generate a unique, safe filename that prevents path traversal."""
    ext = Path(original).suffix.lower()
    # Sanitize extension
    ext = re.sub(r"[^a-z0-9.]", "", ext)[:10]
    return f"{uuid.uuid4().hex}{ext}"


def validate_image_file(filename: str, content_type: str, size: int) -> None:
    """Raise ValueError if the image file is invalid."""
    if size <= 0:
        raise ValueError("Uploaded image file is empty.")
    ext = Path(filename).suffix.lower()
    ct = (content_type or "").split(";")[0].strip().lower()
    if ext and ext not in ALLOWED_IMAGE_EXTS:
        # Still allow if browser supplied a valid image/* MIME type with missing/unusual ext
        if not ct.startswith("image/"):
            raise ValueError(f"Unsupported image extension: {ext}. Allowed: {sorted(ALLOWED_IMAGE_EXTS)}")
    if not ext and not ct.startswith("image/"):
        raise ValueError("Unsupported file: missing image extension and image content-type.")
    if ct and ct not in ALLOWED_IMAGE_TYPES and not ct.startswith("image/"):
        raise ValueError(f"Unsupported content type: {content_type}")
    if size > MAX_IMAGE_BYTES:
        raise ValueError(f"Image too large ({size / 1e6:.1f} MB). Maximum: {MAX_IMAGE_BYTES / 1e6:.0f} MB")


def validate_video_file(filename: str, content_type: str, size: int) -> None:
    """Raise ValueError if the video file is invalid."""
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_VIDEO_EXTS:
        raise ValueError(f"Unsupported video extension: {ext}. Allowed: {sorted(ALLOWED_VIDEO_EXTS)}")
    if size > MAX_VIDEO_BYTES:
        raise ValueError(f"Video too large ({size / 1e6:.1f} MB). Maximum: {MAX_VIDEO_BYTES / 1e6:.0f} MB")


def decode_image_bgr(image_bytes: bytes) -> np.ndarray:
    """
    Decode raw image bytes to an EXIF-oriented BGR numpy array.
    Supports JPEG, PNG, WebP, BMP, TIFF, JFIF, and handles mobile EXIF rotation.
    """
    try:
        with Image.open(io.BytesIO(image_bytes)) as pil_img:
            pil_img = ImageOps.exif_transpose(pil_img)
            rgb = pil_img.convert("RGB")
            return cv2.cvtColor(np.array(rgb), cv2.COLOR_RGB2BGR)
    except Exception:
        arr = np.frombuffer(image_bytes, np.uint8)
        img_bgr = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if img_bgr is None:
            raise ValueError("Could not decode image. File format may be unsupported or corrupt.")
        return img_bgr


def cleanup_file(path: Path) -> None:
    """Silently delete a file."""
    try:
        path.unlink(missing_ok=True)
    except Exception:
        pass
