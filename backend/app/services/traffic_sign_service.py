"""
RailVision AI — Independent Traffic Sign Detection & Recognition Service
Uses dedicated fine-tuned YOLOv8 traffic-sign weights stored separately from Animal Detection.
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

logger = logging.getLogger(__name__)

DEFAULT_TRAFFIC_SIGN_URL = (
    "https://huggingface.co/yahyagul/traffic-sign-yolov8/resolve/main/best_roboflow.pt"
)

# Traffic-signal-only labels excluded so Traffic Sign module stays strictly focused on signs
SIGNAL_ONLY_LABELS = {"red_light", "green_light", "yellow_light", "traffic_light"}

SIGN_METADATA: dict[str, dict[str, str]] = {
    "stop": {
        "display_name": "STOP Sign",
        "category": "Regulatory",
        "severity": "danger",
        "advisory": "Mandatory complete stop before intersection or crossing line.",
    },
    "do_not_enter": {
        "display_name": "Do Not Enter",
        "category": "Regulatory",
        "severity": "danger",
        "advisory": "Entry prohibited in this direction.",
    },
    "do_not_stop": {
        "display_name": "No Stopping",
        "category": "Regulatory",
        "severity": "warning",
        "advisory": "Stopping or standing is prohibited along this corridor.",
    },
    "do_not_turn_l": {
        "display_name": "No Left Turn",
        "category": "Regulatory",
        "severity": "warning",
        "advisory": "Left turn maneuver prohibited ahead.",
    },
    "do_not_turn_r": {
        "display_name": "No Right Turn",
        "category": "Regulatory",
        "severity": "warning",
        "advisory": "Right turn maneuver prohibited ahead.",
    },
    "do_not_u_turn": {
        "display_name": "No U-Turn",
        "category": "Regulatory",
        "severity": "warning",
        "advisory": "U-turn prohibited ahead.",
    },
    "no_parking": {
        "display_name": "No Parking",
        "category": "Regulatory",
        "severity": "info",
        "advisory": "Parking restricted in marked zone.",
    },
    "railway_crossing": {
        "display_name": "Railway Crossing Ahead",
        "category": "Warning",
        "severity": "danger",
        "advisory": "Level railway crossing ahead — reduce speed and check track clearance.",
    },
    "warning": {
        "display_name": "Hazard / Caution Warning",
        "category": "Warning",
        "severity": "warning",
        "advisory": "Road hazard warning ahead — proceed with heightened caution.",
    },
    "ped_crossing": {
        "display_name": "Pedestrian Crossing",
        "category": "Warning",
        "severity": "warning",
        "advisory": "Pedestrian crossing zone ahead — yield as required.",
    },
    "ped_zebra_cross": {
        "display_name": "Zebra Crossing",
        "category": "Warning",
        "severity": "warning",
        "advisory": "Marked zebra crossing — watch for pedestrians.",
    },
    "t_intersection_l": {
        "display_name": "T-Intersection (Left)",
        "category": "Warning",
        "severity": "warning",
        "advisory": "T-junction merging from left ahead.",
    },
    "enter_left_lane": {
        "display_name": "Keep / Enter Left Lane",
        "category": "Mandatory",
        "severity": "info",
        "advisory": "Follow left lane alignment.",
    },
    "left_right_lane": {
        "display_name": "Lane Split (Left / Right)",
        "category": "Mandatory",
        "severity": "info",
        "advisory": "Dual-direction lane split ahead.",
    },
    "u_turn": {
        "display_name": "U-Turn Permitted",
        "category": "Mandatory",
        "severity": "info",
        "advisory": "Designated U-turn point ahead.",
    },
    "bus_stop": {
        "display_name": "Bus Stop Zone",
        "category": "Informational",
        "severity": "info",
        "advisory": "Transit stop ahead — anticipate stopping vehicles.",
    },
    "parking": {
        "display_name": "Parking Zone",
        "category": "Informational",
        "severity": "info",
        "advisory": "Designated parking area.",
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
        "category": "General",
        "severity": "info",
        "advisory": f"Traffic sign '{pretty}' recognized ahead.",
    }


class TrafficSignService:
    """Singleton independent Traffic Sign Detection & Recognition service."""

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

    def _resolve_or_fetch_model_path(self) -> Path:
        backend_dir = Path(__file__).resolve().parent.parent.parent
        custom_env = os.getenv("TRAFFIC_SIGN_MODEL", "").strip()
        if custom_env:
            for candidate in (Path(custom_env), backend_dir / custom_env):
                if candidate.is_file():
                    return candidate

        local_path = backend_dir / "models" / "traffic_sign_yolov8.pt"
        if local_path.is_file() and local_path.stat().st_size > 1_000_000:
            return local_path

        # Auto-download dedicated pretrained weights on demand (never touches yolov8n.pt)
        local_path.parent.mkdir(parents=True, exist_ok=True)
        url = os.getenv("TRAFFIC_SIGN_MODEL_URL", DEFAULT_TRAFFIC_SIGN_URL)
        logger.info(f"Downloading dedicated traffic-sign weights from {url} -> {local_path}")
        import requests

        tmp_path = local_path.with_suffix(".pt.part")
        with requests.get(url, stream=True, timeout=(20, 180)) as resp:
            resp.raise_for_status()
            with open(tmp_path, "wb") as f:
                for chunk in resp.iter_content(chunk_size=1024 * 256):
                    if chunk:
                        f.write(chunk)
        tmp_path.replace(local_path)
        return local_path

    def ensure_loaded(self) -> None:
        if self.model_loaded and self.model is not None:
            return
        with self._load_lock:
            if self.model_loaded and self.model is not None:
                return
            try:
                from ultralytics import YOLO

                weights_path = self._resolve_or_fetch_model_path()
                logger.info(f"Loading TrafficSignService YOLOv8 weights: {weights_path}")
                self.model = YOLO(str(weights_path))
                dummy = np.zeros((64, 64, 3), dtype=np.uint8)
                self.model(dummy, verbose=False)
                names = getattr(self.model, "names", {}) or {}
                sign_classes = [
                    str(v) for v in names.values()
                    if str(v).lower() not in SIGNAL_ONLY_LABELS
                ]
                self.model_loaded = True
                self.model_info = {
                    "path": str(weights_path),
                    "type": "YOLOv8 Traffic Sign Detector",
                    "task": "traffic_sign_detection_recognition",
                    "classes": len(sign_classes),
                    "supported_signs": sign_classes,
                }
                logger.info(f"TrafficSignService ready ({len(sign_classes)} sign classes).")
            except Exception as exc:
                logger.error(f"TrafficSignService model load failed: {exc}")
                self.model_loaded = False
                self.model_info = {"error": str(exc)}
                raise RuntimeError(f"Traffic sign model failed to load: {exc}") from exc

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

        arr = np.frombuffer(image_bytes, np.uint8)
        img_bgr = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if img_bgr is None:
            raise ValueError("Could not decode image. File may be corrupt or unsupported.")
        h, w = img_bgr.shape[:2]

        effective_max = 480 if fast_mode else max_dim
        if max(h, w) > effective_max:
            scale = effective_max / max(h, w)
            img_bgr = cv2.resize(img_bgr, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_LINEAR)
            h, w = img_bgr.shape[:2]

        imgsz = 416 if fast_mode else (640 if max(h, w) >= 640 else max(h, w))
        imgsz = max(32, int(np.ceil(imgsz / 32) * 32))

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
            if norm_label in SIGNAL_ONLY_LABELS:
                continue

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
            "module": "traffic_sign",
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
                (tw, th), _ = cv2.getTextSize(text, cv2.FONT_HERSHEY_SIMPLEX, 0.55, 2)
                ty = max(th + 10, y1)
                cv2.rectangle(img, (x1, ty - th - 10), (x1 + tw + 10, ty), color, -1)
                cv2.putText(img, text, (x1 + 5, ty - 5), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (255, 255, 255), 2)
        return img

    @staticmethod
    def _summarize_alert(detections: list[dict]) -> tuple[str, str]:
        if not detections:
            return "none", "No traffic signs detected in the frame."
        severities = {d["severity"] for d in detections}
        names = ", ".join(sorted({d["display_name"] for d in detections}))
        if "danger" in severities:
            return "danger", f"PRIORITY SIGN RECOGNIZED: {names}."
        if "warning" in severities:
            return "warning", f"CAUTION SIGN RECOGNIZED: {names}."
        return "info", f"SIGN RECOGNIZED: {names}."
