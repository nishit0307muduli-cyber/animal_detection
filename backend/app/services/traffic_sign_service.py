"""
RailVision AI — Independent Railway Sign Detection & Recognition Service
Uses dedicated fine-tuned YOLOv8 railway trackside sign weights (separate from Animal Detection).
"""
from __future__ import annotations

import base64
import logging
import os
import threading
import time
from pathlib import Path

import cv2
import numpy as np

from app.utils.file_utils import decode_image_bgr

logger = logging.getLogger(__name__)

SIGN_METADATA: dict[str, dict[str, str]] = {
    "whistle_board": {
        "display_name": "Whistle Board (W / W/L)",
        "category": "Mandatory",
        "severity": "warning",
        "advisory": "Sound locomotive horn/whistle approaching level crossing or blind curve.",
    },
    "speed_limit_sign": {
        "display_name": "Speed Restriction Board",
        "category": "Regulatory",
        "severity": "danger",
        "advisory": "Enforce posted speed limit (km/h) through restricted track section.",
    },
    "caution_indicator": {
        "display_name": "Caution Indicator (TSR)",
        "category": "Warning",
        "severity": "warning",
        "advisory": "Temporary Speed Restriction / engineering work ahead — prepare to decelerate.",
    },
    "stop_board": {
        "display_name": "Stop Dead / Engineering Stop Board",
        "category": "Regulatory",
        "severity": "danger",
        "advisory": "Mandatory full stop before Stop Board; do not proceed without authority.",
    },
    "termination_board": {
        "display_name": "Termination Indicator (T/P · T/G · T)",
        "category": "Mandatory",
        "severity": "info",
        "advisory": "Speed restriction zone terminated — resume authorized sectional line speed.",
    },
    "level_crossing_sign": {
        "display_name": "Level Crossing Warning / Crossbuck",
        "category": "Warning",
        "severity": "danger",
        "advisory": "Level crossing ahead — sound horn and monitor track intrusion.",
    },
    "sigma_board": {
        "display_name": "Signal Sighting (Sigma) Board",
        "category": "Warning",
        "severity": "warning",
        "advisory": "Approaching Stop Signal ahead — maintain heightened forward vigilance.",
    },
    "ohe_caution_sign": {
        "display_name": "OHE / 25kV Traction Caution",
        "category": "Regulatory",
        "severity": "warning",
        "advisory": "Overhead Electric (25 kV) / Neutral Section — follow DJ/pantograph protocol.",
    },
}

CATEGORY_BGR_COLORS: dict[str, tuple[int, int, int]] = {
    "Regulatory":    (48,  48, 239),   # Red-accent
    "Warning":       (11, 158, 245),   # Amber-accent
    "Mandatory":     (235, 99,  37),   # Blue-accent
    "Informational": (169, 130, 16),   # Teal-accent
}


def _describe_sign(raw_label: str) -> dict[str, str]:
    key = raw_label.strip().lower().replace(" ", "_").replace("-", "_")
    if key in SIGN_METADATA:
        return SIGN_METADATA[key]
    pretty = key.replace("_", " ").title()
    return {
        "display_name": pretty,
        "category": "Warning",
        "severity": "info",
        "advisory": f"Railway sign '{pretty}' recognized along corridor.",
    }


class TrafficSignService:
    """Singleton independent Railway Sign Detection & Recognition service."""

    _instance: "TrafficSignService | None" = None
    _lock = threading.Lock()

    def __new__(cls) -> "TrafficSignService":
        if cls._instance is None:
            with cls._lock:
                if cls._instance is None:
                    obj = super().__new__(cls)
                    obj._initialized = False
                    cls._instance = obj
        return cls._instance

    def __init__(self) -> None:
        if self._initialized:
            return
        self._initialized = True
        self.model = None
        self.model_loaded = False
        self.model_info: dict = {"status": "lazy_standby"}
        self._load_lock = threading.Lock()

    def _resolve_model_path(self) -> Path:
        backend_dir = Path(__file__).resolve().parent.parent.parent
        custom_env = os.getenv("RAILWAY_SIGN_MODEL", os.getenv("TRAFFIC_SIGN_MODEL", "")).strip()
        candidates = []
        if custom_env:
            candidates.extend([Path(custom_env), backend_dir / custom_env])
        candidates.extend([
            backend_dir / "models" / "railway_sign_yolov8.pt",
        ])
        for p in candidates:
            if p.is_file() and p.stat().st_size > 500_000:
                return p
        raise RuntimeError(
            "Trained railway sign weights (backend/models/railway_sign_yolov8.pt) not found."
        )

    def ensure_loaded(self) -> None:
        if self.model_loaded and self.model is not None:
            return
        with self._load_lock:
            if self.model_loaded and self.model is not None:
                return
            try:
                from ultralytics import YOLO

                weights_path = self._resolve_model_path()
                logger.info(f"Loading Railway Sign YOLOv8 weights: {weights_path}")
                self.model = YOLO(str(weights_path))
                dummy = np.zeros((64, 64, 3), dtype=np.uint8)
                self.model(dummy, verbose=False)
                names = getattr(self.model, "names", {}) or {}
                sign_classes = [str(v) for v in names.values()]
                self.model_loaded = True
                self.model_info = {
                    "path": str(weights_path),
                    "type": "YOLOv8 Railway Trackside Sign Detector",
                    "task": "railway_sign_detection_recognition",
                    "classes": len(sign_classes),
                    "supported_signs": sign_classes,
                }
                logger.info(f"TrafficSignService (Railway Signs) ready ({len(sign_classes)} classes).")
            except Exception as exc:
                logger.error(f"Railway Sign model load failed: {exc}")
                self.model_loaded = False
                self.model_info = {"error": str(exc)}
                raise RuntimeError(f"Railway sign model failed to load: {exc}") from exc

    def detect_image(
        self,
        image_bytes: bytes,
        confidence: float = 0.35,
        max_dim: int = 800,
        show_labels: bool = True,
        show_conf: bool = True,
        filename: str = "upload",
        return_image: bool = True,
        fast_mode: bool = False,
    ) -> dict:
        self.ensure_loaded()
        t0 = time.perf_counter()

        img_bgr = decode_image_bgr(image_bytes)
        h, w = img_bgr.shape[:2]

        effective_max = 416 if fast_mode else max_dim
        if max(h, w) > effective_max:
            scale = effective_max / max(h, w)
            img_bgr = cv2.resize(img_bgr, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_LINEAR)
            h, w = img_bgr.shape[:2]

        imgsz = 416
        try:
            import torch
            with torch.inference_mode():
                results = self.model.predict(img_bgr, conf=confidence, imgsz=imgsz, verbose=False)[0]
        except Exception:
            results = self.model.predict(img_bgr, conf=confidence, imgsz=imgsz, verbose=False)[0]

        names = getattr(self.model, "names", {}) or {}
        detections: list[dict] = []

        for box in results.boxes:
            cls_id = int(box.cls[0])
            raw_label = str(names.get(cls_id, f"sign_{cls_id}")).strip()
            norm_label = raw_label.lower().replace(" ", "_").replace("-", "_")
            conf_val = float(box.conf[0])
            x1, y1, x2, y2 = (int(v) for v in box.xyxy[0])
            x1, y1 = max(0, x1), max(0, y1)
            x2, y2 = min(w, x2), min(h, y2)
            if x2 <= x1 or y2 <= y1:
                continue

            meta = _describe_sign(norm_label)
            detections.append({
                "label": norm_label,
                "display_name": meta["display_name"],
                "category": meta["category"],
                "severity": meta["severity"],
                "advisory": meta["advisory"],
                "confidence": round(conf_val, 4),
                "bbox": {"x1": x1, "y1": y1, "x2": x2, "y2": y2},
            })

        annotated_b64 = None
        if return_image:
            annotated = self._draw_annotations(img_bgr.copy(), detections, show_labels, show_conf)
            _, buf = cv2.imencode(".jpg", annotated, [cv2.IMWRITE_JPEG_QUALITY, 86])
            annotated_b64 = base64.b64encode(buf.tobytes()).decode()

        alert_level, alert_message = self._summarize_alert(detections)
        elapsed = round(time.perf_counter() - t0, 3)

        return {
            "status": "success",
            "module": "railway_sign",
            "filename": filename,
            "detections": detections,
            "count": len(detections),
            "unique_signs": sorted({d["display_name"] for d in detections}),
            "alert_level": alert_level,
            "alert_message": alert_message,
            "annotated_image": annotated_b64,
            "image_size": {"width": w, "height": h},
            "processing_time": elapsed,
            "confidence_threshold": confidence,
        }

    @staticmethod
    def _draw_annotations(
        img: np.ndarray,
        detections: list[dict],
        show_labels: bool,
        show_conf: bool,
    ) -> np.ndarray:
        for det in detections:
            b = det["bbox"]
            x1, y1, x2, y2 = b["x1"], b["y1"], b["x2"], b["y2"]
            color = CATEGORY_BGR_COLORS.get(det["category"], (235, 99, 37))
            cv2.rectangle(img, (x1, y1), (x2, y2), color, 3)

            if show_labels:
                text = det["display_name"]
                if show_conf:
                    text += f" {det['confidence']:.0%}"
                (tw, th), _ = cv2.getTextSize(text, cv2.FONT_HERSHEY_SIMPLEX, 0.52, 2)
                ty = max(th + 10, y1)
                cv2.rectangle(img, (x1, ty - th - 10), (x1 + tw + 10, ty), color, -1)
                cv2.putText(img, text, (x1 + 5, ty - 5), cv2.FONT_HERSHEY_SIMPLEX, 0.52, (255, 255, 255), 2)
        return img

    @staticmethod
    def _summarize_alert(detections: list[dict]) -> tuple[str, str]:
        if not detections:
            return "none", "No railway trackside signs detected in the frame."
        severities = {d["severity"] for d in detections}
        names = ", ".join(sorted({d["display_name"] for d in detections}))
        if "danger" in severities:
            return "danger", f"PRIORITY RAILWAY SIGN RECOGNIZED: {names}."
        if "warning" in severities:
            return "warning", f"CAUTION RAILWAY SIGN RECOGNIZED: {names}."
        return "info", f"RAILWAY SIGN RECOGNIZED: {names}."
