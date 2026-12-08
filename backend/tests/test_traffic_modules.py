"""
RailVision AI — Tests for Independent Traffic Sign & Traffic Signal Modules
"""
from __future__ import annotations

import base64
import io
from unittest.mock import MagicMock, patch

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.services.traffic_signal_service import classify_signal_state


@pytest.fixture(scope="module")
def client():
    with patch("app.services.detection_service.DetectionService._load_model"):
        from app.main import app
        with TestClient(app) as c:
            yield c


def _sample_jpeg_bytes() -> bytes:
    img = Image.new("RGB", (120, 120), color=(40, 60, 80))
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


def _synthetic_signal_crop(active_lamp: str) -> np.ndarray:
    """Create a 60x150 vertical 3-aspect traffic signal crop with one bright lamp."""
    crop = np.full((150, 60, 3), 25, dtype=np.uint8)
    if active_lamp == "red":
        cv2.circle(crop, (30, 28), 16, (30, 30, 245), -1)   # BGR Red
    elif active_lamp == "yellow":
        cv2.circle(crop, (30, 75), 16, (20, 210, 250), -1)  # BGR Amber/Yellow
    elif active_lamp == "green":
        cv2.circle(crop, (30, 122), 16, (70, 235, 35), -1)  # BGR Green
    return crop


def test_signal_state_classifier_red_yellow_green_unknown():
    state_r, conf_r, _ = classify_signal_state(_synthetic_signal_crop("red"))
    assert state_r == "red"
    assert conf_r >= 0.7

    state_y, conf_y, _ = classify_signal_state(_synthetic_signal_crop("yellow"))
    assert state_y == "yellow"
    assert conf_y >= 0.7

    state_g, conf_g, _ = classify_signal_state(_synthetic_signal_crop("green"))
    assert state_g == "green"
    assert conf_g >= 0.7

    state_u, conf_u, _ = classify_signal_state(_synthetic_signal_crop("off"))
    assert state_u == "unknown"
    assert conf_u == 0.0


def test_traffic_sign_health(client):
    res = client.get("/api/traffic-sign/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["module"] == "traffic_sign"
    assert "whistle_board" in body["supported_signs"]
    assert "speed_limit_sign" in body["supported_signs"]
    assert "caution_indicator" in body["supported_signs"]
    assert "stop_board" in body["supported_signs"]


def test_traffic_signal_health(client):
    res = client.get("/api/traffic-signal/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["module"] == "traffic_signal"
    assert {"red", "yellow", "double_yellow", "green", "semaphore_stop", "semaphore_proceed"}.issubset(
        set(body["supported_states"])
    )


def test_traffic_sign_detect_endpoint_success(client):
    mock_svc = MagicMock()
    b64 = base64.b64encode(_sample_jpeg_bytes()).decode()
    mock_svc.detect_image.return_value = {
        "status": "success",
        "module": "traffic_sign",
        "filename": "sign.jpg",
        "detections": [
            {
                "label": "railway_crossing",
                "display_name": "Railway Crossing Ahead",
                "category": "Warning",
                "severity": "danger",
                "advisory": "Level railway crossing ahead.",
                "confidence": 0.91,
                "bbox": {"x1": 10, "y1": 10, "x2": 70, "y2": 70},
            }
        ],
        "count": 1,
        "unique_signs": ["Railway Crossing Ahead"],
        "alert_level": "danger",
        "alert_message": "PRIORITY SIGN RECOGNIZED: Railway Crossing Ahead.",
        "annotated_image": b64,
        "image_size": {"width": 120, "height": 120},
        "processing_time": 0.04,
        "confidence_threshold": 0.35,
    }

    with patch("app.routes.traffic_sign.TrafficSignService", return_value=mock_svc):
        res = client.post(
            "/api/traffic-sign/detect/image",
            files={"file": ("sign.jpg", _sample_jpeg_bytes(), "image/jpeg")},
            data={"confidence": "0.35"},
        )
    assert res.status_code == 200
    data = res.json()
    assert data["module"] == "traffic_sign"
    assert data["count"] == 1
    assert data["detections"][0]["label"] == "railway_crossing"


def test_traffic_signal_detect_endpoint_success(client):
    mock_svc = MagicMock()
    b64 = base64.b64encode(_sample_jpeg_bytes()).decode()
    mock_svc.detect_image.return_value = {
        "status": "success",
        "module": "traffic_signal",
        "filename": "signal.jpg",
        "detections": [
            {
                "label": "red_signal",
                "display_name": "Red Signal — STOP",
                "state": "red",
                "state_confidence": 0.96,
                "confidence": 0.88,
                "severity": "danger",
                "action": "Stop immediately before the signal aspect / stop line.",
                "color_scores": {"red": 420.5, "yellow": 0.0, "green": 0.0},
                "bbox": {"x1": 20, "y1": 10, "x2": 60, "y2": 100},
            }
        ],
        "count": 1,
        "state_summary": {"red": 1, "yellow": 0, "green": 0, "unknown": 0},
        "alert_level": "danger",
        "alert_message": "STOP ADVISORY: Red traffic signal detected ahead.",
        "annotated_image": b64,
        "image_size": {"width": 120, "height": 120},
        "processing_time": 0.03,
        "confidence_threshold": 0.35,
    }

    with patch("app.routes.traffic_signal.TrafficSignalService", return_value=mock_svc):
        res = client.post(
            "/api/traffic-signal/detect/image",
            files={"file": ("signal.jpg", _sample_jpeg_bytes(), "image/jpeg")},
            data={"confidence": "0.35"},
        )
    assert res.status_code == 200
    data = res.json()
    assert data["module"] == "traffic_signal"
    assert data["detections"][0]["state"] == "red"
    assert data["state_summary"]["red"] == 1


def test_traffic_endpoints_reject_invalid_files(client):
    res1 = client.post(
        "/api/traffic-sign/detect/image",
        files={"file": ("bad.txt", b"not an image", "text/plain")},
    )
    assert res1.status_code == 400

    res2 = client.post(
        "/api/traffic-signal/detect/image",
        files={"file": ("bad.txt", b"not an image", "text/plain")},
    )
    assert res2.status_code == 400


def test_camera_image_validation_and_decode():
    from app.utils.file_utils import decode_image_bgr, validate_image_file

    raw = _sample_jpeg_bytes()
    validate_image_file("IMG_20261208.JPG", "image/jpg", len(raw))
    validate_image_file("camera_photo.jfif", "application/octet-stream", len(raw))
    validate_image_file("mobile_upload", "image/jpeg", len(raw))

    bgr = decode_image_bgr(raw)
    assert bgr.shape == (120, 120, 3)
