"""
RailVision AI — Independent Traffic Signal Detection & Recognition API Routes
"""
from __future__ import annotations

import logging
from fastapi import APIRouter, File, Form, HTTPException, UploadFile, status

from app.services.traffic_signal_service import SIGNAL_STATE_META, TrafficSignalService
from app.utils.file_utils import validate_image_file

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/traffic-signal", tags=["Traffic Signal AI"])


@router.get("/health")
async def traffic_signal_health():
    svc = TrafficSignalService()
    return {
        "status": "ok",
        "module": "traffic_signal",
        "model_loaded": svc.model_loaded,
        "model_info": svc.model_info,
        "supported_states": list(SIGNAL_STATE_META.keys()),
    }


@router.post("/detect/image")
async def detect_traffic_signal_image(
    file: UploadFile = File(...),
    confidence: float = Form(0.35),
    show_labels: bool = Form(True),
    show_conf: bool = Form(True),
    return_image: bool = Form(True),
    fast_mode: bool = Form(False),
):
    """Upload an image -> localize traffic signals and recognize Red/Yellow/Green states."""
    contents = await file.read()

    try:
        validate_image_file(file.filename or "upload", file.content_type or "", len(contents))
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    confidence = max(0.05, min(0.95, confidence))
    ret_img = (
        return_image
        if isinstance(return_image, bool)
        else str(return_image).strip().lower() not in ("false", "0", "no")
    )
    fast_md = (
        fast_mode
        if isinstance(fast_mode, bool)
        else str(fast_mode).strip().lower() in ("true", "1", "yes")
    )

    svc = TrafficSignalService()
    try:
        return svc.detect_image(
            image_bytes=contents,
            confidence=confidence,
            show_labels=show_labels,
            show_conf=show_conf,
            filename=file.filename or "upload",
            return_image=ret_img,
            fast_mode=fast_md,
        )
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except RuntimeError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        logger.error(f"Traffic signal detection failed: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Internal traffic signal detection error.")
