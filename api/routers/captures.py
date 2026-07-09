"""
Voice capture endpoints.
POST /captures/upload  — upload audio, trigger LangGraph pipeline
GET  /captures/{id}    — get structured result
GET  /captures/{id}/pdf — download compliance PDF
"""
import asyncio
from uuid import uuid4
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, BackgroundTasks
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import text
import io

from db.connection import get_db
from models.schema import CaptureResponse
from routers.auth import get_current_user
from services.storage import upload_audio, delete_audio
from services.agent import process_voice_capture
from services.pdf import generate_service_report

router = APIRouter(prefix="/captures", tags=["captures"])

# WebSocket manager — imported in main.py and injected here
_ws_manager = None

def set_ws_manager(manager):
    global _ws_manager
    _ws_manager = manager


async def _run_pipeline(capture_id: str, job_id: str, audio_url: str, db_url: str):
    """Background task: run LangGraph pipeline then persist results."""
    from db.connection import AsyncSessionLocal

    result = await process_voice_capture(job_id, audio_url)

    async with AsyncSessionLocal() as db:
        await db.execute(
            text("""
                UPDATE captures SET
                    raw_transcript = :transcript,
                    language_detected = :lang,
                    structured_data = :data,
                    confidence_score = :conf,
                    lift_status_at_end = :status
                WHERE id = :id
            """),
            {
                "id": capture_id,
                "transcript": result.get("raw_transcript"),
                "lang": result.get("language_detected"),
                "data": result.get("structured_data"),  # SQLAlchemy auto-serialises JSONB
                "conf": result.get("confidence_score"),
                "status": (result.get("structured_data") or {}).get("lift_status_at_end"),
            },
        )

        # Persist deficiencies
        deficiencies = (result.get("structured_data") or {}).get("deficiencies") or []
        for d in deficiencies:
            await db.execute(
                text("""
                    INSERT INTO deficiencies
                        (id, capture_id, zone, item, severity, action_required, follow_up_required)
                    VALUES (:id, :cid, :zone, :item, :sev, :action, :followup)
                """),
                {
                    "id": str(uuid4()),
                    "cid": capture_id,
                    "zone": d.get("zone", ""),
                    "item": d.get("item", ""),
                    "sev": d.get("severity", "low"),
                    "action": d.get("action_required", ""),
                    "followup": d.get("follow_up_required", False),
                },
            )

        # Mark job completed
        await db.execute(
            text("UPDATE jobs SET status = 'completed' WHERE id = :id"),
            {"id": job_id},
        )
        await db.commit()

    # Delete audio after processing (DPDP compliance — 2-hour window handled by S3 lifecycle too)
    if audio_url:
        try:
            await delete_audio(audio_url)
        except Exception:
            pass

    # Notify dashboard via WebSocket
    if _ws_manager:
        await _ws_manager.broadcast({
            "type": "capture_complete",
            "capture_id": capture_id,
            "job_id": job_id,
            "confidence": result.get("confidence_score"),
            "lift_status": (result.get("structured_data") or {}).get("lift_status_at_end"),
        })


@router.post("/upload", status_code=202)
async def upload_capture(
    background_tasks: BackgroundTasks,
    job_id: str = Form(...),
    duration_seconds: int = Form(0),
    audio: UploadFile = File(...),
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    audio_bytes = await audio.read()
    audio_url = await upload_audio(audio_bytes, audio.content_type or "audio/webm")

    capture_id = str(uuid4())
    await db.execute(
        text("""
            INSERT INTO captures (id, job_id, audio_url, duration_seconds)
            VALUES (:id, :job_id, :url, :dur)
        """),
        {"id": capture_id, "job_id": job_id, "url": audio_url, "dur": duration_seconds},
    )
    await db.execute(
        text("UPDATE jobs SET status = 'in_progress' WHERE id = :id"),
        {"id": job_id},
    )
    await db.commit()

    # Fire LangGraph pipeline in background
    background_tasks.add_task(_run_pipeline, capture_id, job_id, audio_url, "")

    return {"capture_id": capture_id, "status": "processing"}


@router.get("/{capture_id}", response_model=CaptureResponse)
async def get_capture(
    capture_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    row = await db.execute(
        text("SELECT * FROM captures WHERE id = :id"), {"id": capture_id}
    )
    capture = row.mappings().first()
    if not capture:
        raise HTTPException(status_code=404, detail="Capture not found")

    defrow = await db.execute(
        text("SELECT * FROM deficiencies WHERE capture_id = :id ORDER BY severity DESC"),
        {"id": capture_id},
    )
    deficiencies = [dict(r) for r in defrow.mappings()]

    return {**dict(capture), "deficiencies": deficiencies}


@router.get("/{capture_id}/pdf")
async def download_pdf(
    capture_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    cap_row = await db.execute(text("SELECT * FROM captures WHERE id = :id"), {"id": capture_id})
    capture = cap_row.mappings().first()
    if not capture:
        raise HTTPException(status_code=404, detail="Capture not found")

    job_row = await db.execute(text("SELECT * FROM jobs WHERE id = :id"), {"id": capture["job_id"]})
    job = dict(job_row.mappings().first())

    asset_row = await db.execute(text("SELECT * FROM assets WHERE id = :id"), {"id": job["asset_id"]})
    asset = dict(asset_row.mappings().first())

    tech_row = await db.execute(text("SELECT * FROM users WHERE id = :id"), {"id": job["technician_id"]})
    technician = dict(tech_row.mappings().first())

    company_row = await db.execute(
        text("SELECT * FROM companies WHERE id = :id"), {"id": technician["company_id"]}
    )
    company = dict(company_row.mappings().first())

    def_row = await db.execute(
        text("SELECT * FROM deficiencies WHERE capture_id = :id"), {"id": capture_id}
    )
    capture_dict = dict(capture)
    capture_dict["deficiencies"] = [dict(r) for r in def_row.mappings()]

    pdf_bytes = generate_service_report(capture_dict, job, asset, technician, company)

    return StreamingResponse(
        io.BytesIO(pdf_bytes),
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="sayso-report-{capture_id[:8]}.pdf"'
        },
    )


@router.patch("/{capture_id}/deficiencies/{deficiency_id}/resolve")
async def resolve_deficiency(
    capture_id: str,
    deficiency_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await db.execute(
        text("UPDATE deficiencies SET resolved = true WHERE id = :id AND capture_id = :cid"),
        {"id": deficiency_id, "cid": capture_id},
    )
    await db.commit()
    return {"resolved": True}
