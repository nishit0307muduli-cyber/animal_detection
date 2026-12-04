"""
RailVision AI — Independent Traffic Signal Detection & Recognition Service
Stage 1: Independent YOLOv8 traffic-signal localization (read-only weights).
Stage 2: Multi-zone HSV/luminance lamp-state recognition (Red / Yellow / Green / Unknown).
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

# COCO class ID 9 = 'traffic light'
COCO_TRAFFIC_LIGHT_CLASS_ID = 9

SIGNAL_STATE_META: dict[str, dict[str, str]] = {
    "red": {
        "label": "red_signal",
        "display_name": "Red Signal — STOP",
        "action": "Stop immediately before the signal aspect / stop line.",
        "severity": "danger",
    },
    "yellow": {
        "label": "yellow_signal",
        "display_name": "Yellow Signal — CAUTION",
        "action": "Decelerate and prepare to stop safely.",
        "severity": "warning",
    },
    "green": {
        "label": "green_signal",
        "display_name": "Green Signal — PROCEED",
        "action": "Proceed with standard operational vigilance.",
        "severity": "clear",
    },
    "unknown": {
        "label": "signal_unlit",
        "display_name": "Traffic Signal — Unclear / Unlit",
        "action": "Active lamp unclear; maintain caution.",
        "severity": "warning",
    },
}

STATE_BGR_COLORS: dict[str, tuple[int, int, int]] = {
    "red":     (48,  48, 239),
    "yellow":  (11, 179, 245),
    "green":   (94, 197,  34),
    "unknown": (148, 163, 184),
}


def classify_signal_state(crop_bgr: np.ndarray) -> tuple[str, float, dict[str, float]]:
    """
    Recognize active traffic signal state ('red', 'yellow', 'green', or 'unknown')
    from a cropped BGR signal housing image using HSV + luminance + spatial lamp zones.
    """
    if crop_bgr is None or crop_bgr.size == 0:
        return "unknown", 0.0, {"red": 0.0, "yellow": 0.0, "green": 0.0}

    ch, cw = crop_bgr.shape[:2]
    if ch < 8 or cw < 8:
        return "unknown", 0.0, {"red": 0.0, "yellow": 0.0, "green": 0.0}

    # Trim outer 10% bezel margin to reduce sky/housing bleed
    pad_y = max(1, int(ch * 0.08))
    pad_x = max(1, int(cw * 0.10))
    if ch - 2 * pad_y >= 6 and cw - 2 * pad_x >= 6:
        roi = crop_bgr[pad_y : ch - pad_y, pad_x : cw - pad_x]
    else:
        roi = crop_bgr

    rh, rw = roi.shape[:2]
    hsv = cv2.cvtColor(roi, cv2.COLOR_BGR2HSV)
    h_ch, s_ch, v_ch = cv2.split(hsv)
    b_ch, g_ch, r_ch = cv2.split(roi)

    # Luminance weight favors bright glowing bulbs over dark housing
    lum_weight = (v_ch.astype(np.float32) / 255.0) ** 1.5

    # Red mask (wrap-around Hue 0..11 or 165..179, or bright saturated red core)
    red_hsv = ((h_ch <= 11) | (h_ch >= 165)) & (s_ch >= 65) & (v_ch >= 80)
    red_rgb = (r_ch >= 170) & (r_ch.astype(np.int16) - g_ch.astype(np.int16) >= 45) & (
        r_ch.astype(np.int16) - b_ch.astype(np.int16) >= 45
    )
    red_mask = red_hsv | red_rgb

    # Yellow / Amber mask (Hue 12..36)
    yellow_hsv = (h_ch >= 12) & (h_ch <= 36) & (s_ch >= 70) & (v_ch >= 95)
    yellow_rgb = (r_ch >= 180) & (g_ch >= 120) & (b_ch <= 115) & (
        np.abs(r_ch.astype(np.int16) - g_ch.astype(np.int16)) <= 90
    )
    yellow_mask = yellow_hsv | yellow_rgb

    # Green mask (Hue 37..98, covering standard + bluish LED green lamps)
    green_hsv = (h_ch >= 37) & (h_ch <= 98) & (s_ch >= 55) & (v_ch >= 75)
    green_rgb = (g_ch >= 150) & (g_ch.astype(np.int16) - r_ch.astype(np.int16) >= 25) & (
        g_ch.astype(np.int16) >= b_ch.astype(np.int16) - 20
    )
    green_mask = green_hsv | green_rgb

    # Spatial lamp-position priors (Red top/left, Yellow middle, Green bottom/right)
    w_red = np.ones((rh, rw), dtype=np.float32)
    w_yellow = np.ones((rh, rw), dtype=np.float32)
    w_green = np.ones((rh, rw), dtype=np.float32)

    if rh >= rw * 1.15:
        t1 = int(rh * 0.38)
        t2 = int(rh * 0.65)
        w_red[:t1, :] = 1.4
        w_yellow[int(rh * 0.30) : int(rh * 0.70), :] = 1.4
        w_green[t2:, :] = 1.4
    elif rw > rh * 1.15:
        x1 = int(rw * 0.38)
        x2 = int(rw * 0.65)
        w_red[:, :x1] = 1.4
        w_yellow[:, int(rw * 0.30) : int(rw * 0.70)] = 1.4
        w_green[:, x2:] = 1.4

    red_score = float(np.sum(red_mask.astype(np.float32) * lum_weight * w_red))
    yellow_score = float(np.sum(yellow_mask.astype(np.float32) * lum_weight * w_yellow))
    green_score = float(np.sum(green_mask.astype(np.float32) * lum_weight * w_green))

    scores = {"red": red_score, "yellow": yellow_score, "green": green_score}
    total_score = red_score + yellow_score + green_score
    area = float(rh * rw)
    min_activation = max(4.0, area * 0.008)

    best_state = max(scores, key=scores.get)
    best_score = scores[best_state]

    if best_score < min_activation or total_score <= 0.0:
        return "unknown", 0.0, {k: round(v, 2) for k, v in scores.items()}

    dominance = best_score / (total_score + 1e-6)
    state_conf = round(float(min(0.99, max(0.50, dominance))), 4)
    return best_state, state_conf, {k: round(v, 2) for k, v in scores.items()}


class TrafficSignalService:
    """Singleton independent Traffic Signal Detection & Recognition service."""

    _instance: "TrafficSignalService | None" = None
    _lock = threading.Lock()

    def __new__(cls) -> "TrafficSignalService":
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

    def _resolve_model_path(self) -> str:
        backend_dir = Path(__file__).resolve().parent.parent.parent
        custom_env = os.getenv("TRAFFIC_SIGNAL_MODEL", "").strip()
        candidates = []
        if custom_env:
            candidates.append(Path(custom_env))
            candidates.append(backend_dir / custom_env)
        candidates.extend([
            backend_dir / "models" / "traffic_signal_yolov8.pt",
            backend_dir / "yolov8n.pt",
        ])
        for p in candidates:
            if p.is_file():
                return str(p)
        return "yolov8n.pt"

    def ensure_loaded(self) -> None:
        if self.model_loaded and self.model is not None:
            return
        with self._load_lock:
            if self.model_loaded and self.model is not None:
                return
            try:
                from ultralytics import YOLO

                final_path = self._resolve_model_path()
                logger.info(f"Loading TrafficSignalService YOLO model from: {final_path}")
                self.model = YOLO(final_path)
                dummy = np.zeros((64, 64, 3), dtype=np.uint8)
                self.model(dummy, verbose=False)
                self.model_loaded = True
                self.model_info = {
                    "path": final_path,
                    "type": "YOLOv8 + HSV Lamp-State Classifier",
                    "task": "traffic_signal_detection_recognition",
                    "states": ["red", "yellow", "green", "unknown"],
                }
                logger.info("TrafficSignalService ready.")
            except Exception as exc:
                logger.error(f"TrafficSignalService model load failed: {exc}")
                self.model_loaded = False
                self.model_info = {"error": str(exc)}
                raise RuntimeError(f"Traffic signal model failed to load: {exc}") from exc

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
            cls_name = str(names.get(cls_id, "")).lower()

            # Accept COCO class 9 ('traffic light') or custom signal class names
            is_signal_cls = (
                cls_id == COCO_TRAFFIC_LIGHT_CLASS_ID
                or "light" in cls_name
                or "signal" in cls_name
            )
            if not is_signal_cls:
                continue

            det_conf = float(box.conf[0])
            x1, y1, x2, y2 = (int(v) for v in box.xyxy[0])
            x1, y1 = max(0, x1), max(0, y1)
            x2, y2 = min(w, x2), min(h, y2)
            if x2 <= x1 or y2 <= y1:
                continue

            crop = img_bgr[y1:y2, x1:x2]
            state, state_conf, color_scores = classify_signal_state(crop)

            # Respect explicit class state if custom model already outputs red/yellow/green
            if state == "unknown":
                if "red" in cls_name:
                    state, state_conf = "red", round(det_conf, 4)
                elif "yellow" in cls_name or "amber" in cls_name:
                    state, state_conf = "yellow", round(det_conf, 4)
                elif "green" in cls_name:
                    state, state_conf = "green", round(det_conf, 4)

            meta = SIGNAL_STATE_META[state]
            detections.append({
                "label": meta["label"],
                "display_name": meta["display_name"],
                "state": state,
                "state_confidence": state_conf,
                "confidence": round(det_conf, 4),
                "severity": meta["severity"],
                "action": meta["action"],
                "color_scores": color_scores,
                "bbox": {"x1": x1, "y1": y1, "x2": x2, "y2": y2},
            })

        annotated_b64 = None
        if return_image:
            annotated = self._draw_annotations(img_bgr.copy(), detections, show_labels, show_conf)
            _, buf = cv2.imencode(".jpg", annotated, [cv2.IMWRITE_JPEG_QUALITY, 86])
            annotated_b64 = base64.b64encode(buf.tobytes()).decode()

        alert_level, alert_message = self._summarize_alert(detections)
        state_counts = {
            s: sum(1 for d in detections if d["state"] == s)
            for s in ("red", "yellow", "green", "unknown")
        }
        elapsed = round(time.perf_counter() - t0, 3)

        return {
            "status": "success",
            "module": "traffic_signal",
            "filename": filename,
            "detections": detections,
            "count": len(detections),
            "state_summary": state_counts,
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
            state = det["state"]
            color = STATE_BGR_COLORS.get(state, STATE_BGR_COLORS["unknown"])
            cv2.rectangle(img, (x1, y1), (x2, y2), color, 3)

            if show_labels:
                text = f"{state.upper()} SIGNAL"
                if show_conf:
                    text += f" {det['confidence']:.0%}"
                (tw, th), _ = cv2.getTextSize(text, cv2.FONT_HERSHEY_SIMPLEX, 0.55, 2)
                ty = max(th + 10, y1)
                cv2.rectangle(img, (x1, ty - th - 10), (x1 + tw + 10, ty), color, -1)
                txt_color = (15, 23, 42) if state == "yellow" else (255, 255, 255)
                cv2.putText(img, text, (x1 + 5, ty - 5), cv2.FONT_HERSHEY_SIMPLEX, 0.55, txt_color, 2)
        return img

    @staticmethod
    def _summarize_alert(detections: list[dict]) -> tuple[str, str]:
        if not detections:
            return "none", "No traffic signals detected in the frame."
        states = {d["state"] for d in detections}
        if "red" in states:
            return "danger", "STOP ADVISORY: Red traffic signal detected ahead."
        if "yellow" in states:
            return "warning", "CAUTION ADVISORY: Yellow/amber traffic signal detected ahead."
        if "green" in states:
            return "clear", "PROCEED: Green traffic signal detected — aspect clear."
        return "warning", "Traffic signal localized; active lamp state unclear."
