"""
RailVision AI — Independent Railway Signal Detection & Aspect Recognition Service
Uses dedicated fine-tuned YOLOv8 railway signal weights (colour-light + semaphore)
paired with calibrated HSV/luminance aspect verification.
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

SIGNAL_STATE_META: dict[str, dict[str, str]] = {
    "red": {
        "label": "signal_red",
        "display_name": "Red Aspect — DANGER / STOP",
        "action": "Stop train completely before the signal post. Proceed strictly prohibited.",
        "severity": "danger",
    },
    "yellow": {
        "label": "signal_yellow",
        "display_name": "Single Yellow Aspect — CAUTION",
        "action": "Proceed cautiously and prepare to stop at the next stop signal.",
        "severity": "warning",
    },
    "double_yellow": {
        "label": "signal_double_yellow",
        "display_name": "Double Yellow Aspect — ATTENTION",
        "action": "Next signal is at Caution; regulate speed cleanly on approach.",
        "severity": "warning",
    },
    "green": {
        "label": "signal_green",
        "display_name": "Green Aspect — PROCEED / CLEAR",
        "action": "Block section clear ahead; proceed at authorized sectional speed.",
        "severity": "clear",
    },
    "semaphore_stop": {
        "label": "semaphore_stop",
        "display_name": "Semaphore Arm Horizontal — STOP",
        "action": "Mechanical semaphore Danger aspect; halt immediately before signal.",
        "severity": "danger",
    },
    "semaphore_proceed": {
        "label": "semaphore_proceed",
        "display_name": "Semaphore Arm Inclined — PROCEED",
        "action": "Mechanical semaphore Clear aspect; proceed under sectional rules.",
        "severity": "clear",
    },
    "unknown": {
        "label": "signal_unknown",
        "display_name": "Railway Signal — Aspect Unclear",
        "action": "Treat unclear/unlit railway signal as Danger; exercise extreme caution.",
        "severity": "warning",
    },
}

STATE_BGR_COLORS: dict[str, tuple[int, int, int]] = {
    "red":               (48,  48, 239),
    "semaphore_stop":    (48,  48, 239),
    "yellow":            (11, 179, 245),
    "double_yellow":     (11, 158, 245),
    "green":             (94, 197,  34),
    "semaphore_proceed": (94, 197,  34),
    "unknown":           (148, 163, 184),
}


def classify_signal_state(crop_bgr: np.ndarray) -> tuple[str, float, dict[str, float]]:
    """
    Analyze lit aspect color inside a cropped BGR railway signal housing
    ('red', 'yellow', 'double_yellow', 'green', or 'unknown').
    """
    if crop_bgr is None or crop_bgr.size == 0:
        return "unknown", 0.0, {"red": 0.0, "yellow": 0.0, "green": 0.0}

    ch, cw = crop_bgr.shape[:2]
    if ch < 8 or cw < 8:
        return "unknown", 0.0, {"red": 0.0, "yellow": 0.0, "green": 0.0}

    pad_y = max(1, int(ch * 0.06))
    pad_x = max(1, int(cw * 0.08))
    roi = crop_bgr[pad_y : ch - pad_y, pad_x : cw - pad_x] if (ch - 2 * pad_y >= 6 and cw - 2 * pad_x >= 6) else crop_bgr

    rh, rw = roi.shape[:2]
    hsv = cv2.cvtColor(roi, cv2.COLOR_BGR2HSV)
    h_ch, s_ch, v_ch = cv2.split(hsv)
    b_ch, g_ch, r_ch = cv2.split(roi)

    lum_weight = (v_ch.astype(np.float32) / 255.0) ** 1.5

    red_hsv = ((h_ch <= 11) | (h_ch >= 165)) & (s_ch >= 75) & (v_ch >= 80)
    red_rgb = (r_ch >= 175) & (s_ch >= 65) & (r_ch.astype(np.int16) - g_ch.astype(np.int16) >= 45) & (
        r_ch.astype(np.int16) - b_ch.astype(np.int16) >= 45
    )
    red_mask = red_hsv | red_rgb

    yellow_hsv = (h_ch >= 12) & (h_ch <= 35) & (s_ch >= 85) & (v_ch >= 105)
    yellow_rgb = (r_ch >= 190) & (g_ch >= 135) & (b_ch <= 110) & (s_ch >= 70) & (
        np.abs(r_ch.astype(np.int16) - g_ch.astype(np.int16)) <= 90
    )
    yellow_mask = yellow_hsv | yellow_rgb

    green_hsv = (h_ch >= 36) & (h_ch <= 104) & (s_ch >= 70) & (v_ch >= 110)
    green_rgb = (g_ch >= 165) & (s_ch >= 65) & (g_ch.astype(np.int16) - r_ch.astype(np.int16) >= 30) & (
        g_ch.astype(np.int16) >= b_ch.astype(np.int16) - 25
    )
    green_mask = green_hsv | green_rgb

    red_score = float(np.sum(red_mask.astype(np.float32) * lum_weight))
    yellow_score = float(np.sum(yellow_mask.astype(np.float32) * lum_weight))
    green_score = float(np.sum(green_mask.astype(np.float32) * lum_weight))

    scores = {"red": red_score, "yellow": yellow_score, "green": green_score}
    total_score = red_score + yellow_score + green_score
    min_activation = max(2.5, float(rh * rw) * 0.002)

    best_state = max(scores, key=scores.get)
    best_score = scores[best_state]

    if best_score < min_activation or total_score <= 0.0:
        return "unknown", 0.0, {k: round(v, 2) for k, v in scores.items()}

    if best_state == "yellow" and rh >= 24:
        row_profile = np.sum(yellow_mask.astype(np.float32), axis=1)
        active_rows = np.where(row_profile > max(1.0, rw * 0.12))[0]
        if len(active_rows) >= 4:
            gaps = np.diff(active_rows)
            if np.any(gaps >= max(3, int(rh * 0.12))):
                best_state = "double_yellow"

    dominance = best_score / (total_score + 1e-6)
    state_conf = round(float(min(0.99, max(0.50, dominance))), 4)
    return best_state, state_conf, {k: round(v, 2) for k, v in scores.items()}


def _predict_single(model, img_bgr: np.ndarray, **kwargs):
    try:
        import torch
        with torch.inference_mode():
            return model.predict(img_bgr, verbose=False, **kwargs)[0]
    except Exception:
        return model.predict(img_bgr, verbose=False, **kwargs)[0]


def _bbox_iou(a: dict[str, int], b: dict[str, int]) -> float:
    ix1, iy1 = max(a["x1"], b["x1"]), max(a["y1"], b["y1"])
    ix2, iy2 = min(a["x2"], b["x2"]), min(a["y2"], b["y2"])
    inter = max(0, ix2 - ix1) * max(0, iy2 - iy1)
    if inter <= 0:
        return 0.0
    area_a = max(1, (a["x2"] - a["x1"]) * (a["y2"] - a["y1"]))
    area_b = max(1, (b["x2"] - b["x1"]) * (b["y2"] - b["y1"]))
    return inter / float(area_a + area_b - inter)


def _build_signal_detection(
    state: str,
    state_conf: float,
    det_conf: float,
    color_scores: dict[str, float],
    bbox: dict[str, int],
) -> dict:
    meta = SIGNAL_STATE_META.get(state, SIGNAL_STATE_META["unknown"])
    return {
        "label": meta["label"],
        "display_name": meta["display_name"],
        "state": state,
        "state_confidence": state_conf,
        "confidence": round(det_conf, 4),
        "severity": meta["severity"],
        "action": meta["action"],
        "color_scores": color_scores,
        "bbox": bbox,
    }


def _map_cls_to_state(cls_name: str, crop_bgr: np.ndarray, det_conf: float) -> tuple[str, float, dict[str, float]]:
    name = cls_name.strip().lower().replace(" ", "_").replace("-", "_")
    cv_state, cv_conf, scores = classify_signal_state(crop_bgr)

    if name in ("signal_red", "red"):
        return "red", max(round(det_conf, 4), cv_conf if cv_state == "red" else 0.0), scores
    if name in ("signal_double_yellow", "double_yellow"):
        return "double_yellow", max(round(det_conf, 4), cv_conf if "yellow" in cv_state else 0.0), scores
    if name in ("signal_yellow", "yellow"):
        if cv_state == "double_yellow" and cv_conf >= 0.85:
            return "double_yellow", cv_conf, scores
        return "yellow", max(round(det_conf, 4), cv_conf if "yellow" in cv_state else 0.0), scores
    if name in ("signal_green", "green"):
        return "green", max(round(det_conf, 4), cv_conf if cv_state == "green" else 0.0), scores
    if name == "semaphore_stop":
        return "semaphore_stop", round(det_conf, 4), scores
    if name == "semaphore_proceed":
        return "semaphore_proceed", round(det_conf, 4), scores

    return cv_state, cv_conf, scores


class TrafficSignalService:
    """Singleton independent Railway Signal Detection & Aspect Recognition service."""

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
        self.coco_model = None
        self.model_loaded = False
        self.model_info: dict = {"status": "lazy_standby"}
        self._load_lock = threading.Lock()

    def _resolve_model_path(self) -> str:
        backend_dir = Path(__file__).resolve().parent.parent.parent
        custom_env = os.getenv("RAILWAY_SIGNAL_MODEL", os.getenv("TRAFFIC_SIGNAL_MODEL", "")).strip()
        candidates = []
        if custom_env:
            candidates.extend([Path(custom_env), backend_dir / custom_env])
        candidates.extend([
            backend_dir / "models" / "railway_signal_yolov8.pt",
        ])
        for p in candidates:
            if p.is_file() and p.stat().st_size > 500_000:
                return str(p)
        raise RuntimeError(
            "Trained railway signal weights (backend/models/railway_signal_yolov8.pt) not found."
        )

    def ensure_loaded(self) -> None:
        if self.model_loaded and self.model is not None:
            return
        with self._load_lock:
            if self.model_loaded and self.model is not None:
                return
            try:
                from ultralytics import YOLO

                final_path = self._resolve_model_path()
                logger.info(f"Loading Railway Signal YOLOv8 weights: {final_path}")
                self.model = YOLO(final_path)
                dummy = np.zeros((64, 64, 3), dtype=np.uint8)
                self.model(dummy, verbose=False)

                coco_weights = Path(__file__).resolve().parent.parent.parent / "yolov8n.pt"
                if coco_weights.is_file():
                    try:
                        self.coco_model = YOLO(str(coco_weights))
                        self.coco_model(dummy, classes=[9], verbose=False)
                    except Exception as coco_exc:
                        logger.warning(f"Auxiliary COCO signal housing loader skipped: {coco_exc}")
                        self.coco_model = None

                names = getattr(self.model, "names", {}) or {}
                self.model_loaded = True
                self.model_info = {
                    "path": final_path,
                    "type": "YOLOv8 Railway Signal Detector + Aspect Classifier",
                    "task": "railway_signal_detection_recognition",
                    "classes": list(names.values()),
                    "states": list(SIGNAL_STATE_META.keys()),
                }
                logger.info("TrafficSignalService (Railway Signals) ready.")
            except Exception as exc:
                logger.error(f"Railway Signal model load failed: {exc}")
                self.model_loaded = False
                self.model_info = {"error": str(exc)}
                raise RuntimeError(f"Railway signal model failed to load: {exc}") from exc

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
        results = _predict_single(self.model, img_bgr, conf=confidence, imgsz=imgsz)
        coco_results = (
            _predict_single(
                self.coco_model,
                img_bgr,
                conf=max(0.15, confidence * 0.42),
                imgsz=480 if fast_mode else 640,
                classes=[9],
            )
            if self.coco_model is not None
            else None
        )

        names = getattr(self.model, "names", {}) or {}
        detections: list[dict] = []

        for box in results.boxes:
            cls_id = int(box.cls[0])
            cls_name = str(names.get(cls_id, "")).lower()
            det_conf = float(box.conf[0])
            x1, y1, x2, y2 = (int(v) for v in box.xyxy[0])
            x1, y1 = max(0, x1), max(0, y1)
            x2, y2 = min(w, x2), min(h, y2)
            if x2 <= x1 or y2 <= y1:
                continue

            crop = img_bgr[y1:y2, x1:x2]
            state, state_conf, color_scores = _map_cls_to_state(cls_name, crop, det_conf)
            detections.append(
                _build_signal_detection(state, state_conf, det_conf, color_scores, {"x1": x1, "y1": y1, "x2": x2, "y2": y2})
            )

        # Hybrid pass: localize real-world visored signal masts via COCO class 9 + HSV aspect analysis
        if coco_results is not None:
            lit_candidates: list[dict] = []
            unlit_candidates: list[dict] = []
            for box in coco_results.boxes:
                det_conf = float(box.conf[0])
                x1, y1, x2, y2 = (int(v) for v in box.xyxy[0])
                x1, y1 = max(0, x1), max(0, y1)
                x2, y2 = min(w, x2), min(h, y2)
                if x2 <= x1 or y2 <= y1:
                    continue
                bbox = {"x1": x1, "y1": y1, "x2": x2, "y2": y2}
                if any(_bbox_iou(bbox, existing["bbox"]) >= 0.35 for existing in detections):
                    continue

                crop = img_bgr[y1:y2, x1:x2]
                state, state_conf, color_scores = classify_signal_state(crop)
                if state in ("red", "yellow", "double_yellow", "green"):
                    eff_conf = round(max(det_conf, min(0.95, 0.45 * det_conf + 0.55 * state_conf)), 4)
                    if eff_conf >= confidence and not any(_bbox_iou(bbox, c["bbox"]) >= 0.40 for c in lit_candidates):
                        lit_candidates.append(_build_signal_detection(state, state_conf, eff_conf, color_scores, bbox))
                elif det_conf >= max(confidence, 0.45):
                    unlit_candidates.append(_build_signal_detection("unknown", 0.0, det_conf, color_scores, bbox))

            detections.extend(lit_candidates)
            if not detections and unlit_candidates:
                detections.append(max(unlit_candidates, key=lambda d: d["confidence"]))

        annotated_b64 = None
        if return_image:
            annotated = self._draw_annotations(img_bgr.copy(), detections, show_labels, show_conf)
            _, buf = cv2.imencode(".jpg", annotated, [cv2.IMWRITE_JPEG_QUALITY, 86])
            annotated_b64 = base64.b64encode(buf.tobytes()).decode()

        alert_level, alert_message = self._summarize_alert(detections)
        state_counts = {
            "red": sum(1 for d in detections if d["state"] in ("red", "semaphore_stop")),
            "yellow": sum(1 for d in detections if d["state"] in ("yellow", "double_yellow")),
            "double_yellow": sum(1 for d in detections if d["state"] == "double_yellow"),
            "green": sum(1 for d in detections if d["state"] in ("green", "semaphore_proceed")),
            "semaphore": sum(1 for d in detections if d["state"].startswith("semaphore_")),
            "unknown": sum(1 for d in detections if d["state"] == "unknown"),
        }
        elapsed = round(time.perf_counter() - t0, 3)

        return {
            "status": "success",
            "module": "railway_signal",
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
                label_short = state.replace("_", " ").upper()
                text = label_short
                if show_conf:
                    text += f" {det['confidence']:.0%}"
                (tw, th), _ = cv2.getTextSize(text, cv2.FONT_HERSHEY_SIMPLEX, 0.52, 2)
                ty = max(th + 10, y1)
                cv2.rectangle(img, (x1, ty - th - 10), (x1 + tw + 10, ty), color, -1)
                txt_color = (15, 23, 42) if "yellow" in state else (255, 255, 255)
                cv2.putText(img, text, (x1 + 5, ty - 5), cv2.FONT_HERSHEY_SIMPLEX, 0.52, txt_color, 2)
        return img

    @staticmethod
    def _summarize_alert(detections: list[dict]) -> tuple[str, str]:
        if not detections:
            return "none", "No railway signals detected in the frame."
        states = {d["state"] for d in detections}
        if "red" in states or "semaphore_stop" in states:
            return "danger", "STOP ASPECT: Red / Danger railway signal detected ahead."
        if "yellow" in states or "double_yellow" in states:
            return "warning", "CAUTION / ATTENTION: Yellow aspect railway signal detected ahead."
        if "green" in states or "semaphore_proceed" in states:
            return "clear", "PROCEED ASPECT: Green / Clear railway signal detected."
        return "warning", "Railway signal localized; aspect unclear — proceed with caution."
