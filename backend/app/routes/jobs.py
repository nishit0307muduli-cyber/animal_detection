"""
Railway Animal Detection — Job Status / Results / Download Routes
"""
from __future__ import annotations
import logging
import re
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import FileResponse, StreamingResponse

from app.services.video_service import VideoService

logger = logging.getLogger(__name__)
router = APIRouter(tags=["Jobs"])

OUTPUT_DIR = Path("outputs")


@router.get("/jobs/{job_id}")
async def job_status(job_id: str):
    """Poll video-processing progress."""
    svc    = VideoService()
    status = svc.get_status(job_id)
    if status is None:
        raise HTTPException(status_code=404, detail=f"Job '{job_id}' not found.")
    # Attach error detail if failed
    if status["status"] == "error":
        status["error"] = svc.get_error(job_id)
    return status


@router.get("/results/{job_id}")
async def job_results(job_id: str):
    """Retrieve completed video detection results."""
    svc    = VideoService()
    status = svc.get_status(job_id)
    if status is None:
        raise HTTPException(status_code=404, detail=f"Job '{job_id}' not found.")
    if status["status"] == "error":
        raise HTTPException(status_code=422, detail=svc.get_error(job_id) or "Processing failed.")
    if status["status"] != "completed":
        raise HTTPException(
            status_code=202,
            detail=f"Job not yet complete (status: {status['status']}, "
                   f"progress: {status['progress']:.0%}).",
        )

    result = svc.get_result(job_id)
    if result is None:
        raise HTTPException(status_code=500, detail="Result unexpectedly missing.")
    return result


@router.api_route("/preview/{job_id}", methods=["GET", "HEAD"])
async def preview_video(job_id: str, request: Request):
    """Stream annotated output video inline with HTTP Range support for browser preview."""
    result = VideoService().get_result(job_id)
    if result is None:
        raise HTTPException(status_code=404, detail="Job not found or not yet complete.")

    output_file = OUTPUT_DIR / f"{job_id}_out.mp4"
    if not output_file.exists():
        raise HTTPException(status_code=404, detail="Output video file not found on server.")

    file_size = output_file.stat().st_size
    range_header = request.headers.get("range")
    start = 0
    end = file_size - 1
    status_code = 200

    if range_header:
        match = re.match(r"bytes=(\d*)-(\d*)", range_header.strip())
        if not match:
            raise HTTPException(status_code=416, detail="Invalid Range header.")
        raw_start, raw_end = match.groups()
        if raw_start == "" and raw_end == "":
            raise HTTPException(status_code=416, detail="Invalid Range header.")
        if raw_start:
            start = int(raw_start)
            end = int(raw_end) if raw_end else file_size - 1
        else:
            suffix = int(raw_end)
            start = max(0, file_size - suffix)
            end = file_size - 1

        if start >= file_size or end < start:
            raise HTTPException(
                status_code=416,
                detail="Requested range not satisfiable.",
                headers={"Content-Range": f"bytes */{file_size}"},
            )
        end = min(end, file_size - 1)
        status_code = 206

    content_length = end - start + 1
    headers = {
        "Accept-Ranges": "bytes",
        "Content-Length": str(content_length),
        "Content-Disposition": f'inline; filename="preview_{result.get("filename", "output")}.mp4"',
        "Cache-Control": "no-store",
    }
    if status_code == 206:
        headers["Content-Range"] = f"bytes {start}-{end}/{file_size}"

    def _iter_file(path: Path, offset: int, length: int, chunk_size: int = 256 * 1024):
        if request.method == "HEAD":
            return
        remaining = length
        with path.open("rb") as fh:
            fh.seek(offset)
            while remaining > 0:
                data = fh.read(min(chunk_size, remaining))
                if not data:
                    break
                remaining -= len(data)
                yield data

    return StreamingResponse(
        _iter_file(output_file, start, content_length),
        status_code=status_code,
        media_type="video/mp4",
        headers=headers,
    )


@router.get("/download/{job_id}")
async def download_video(job_id: str):
    """Download the annotated output video."""
    result = VideoService().get_result(job_id)
    if result is None:
        raise HTTPException(status_code=404, detail="Job not found or not yet complete.")

    output_file = OUTPUT_DIR / f"{job_id}_out.mp4"
    if not output_file.exists():
        raise HTTPException(status_code=404, detail="Output video file not found on server.")

    return FileResponse(
        path        = str(output_file),
        media_type  = "video/mp4",
        filename    = f"detected_{result.get('filename', 'output')}.mp4",
    )
