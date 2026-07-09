from fastapi import APIRouter, Depends, WebSocket, WebSocketDisconnect
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import text
from typing import List
import json
import asyncio

from db.connection import get_db
from models.schema import DashboardSummary, CaptureResponse
from routers.auth import get_current_user

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


# ── WebSocket Manager ──────────────────────────────────────────────────────────

class WSManager:
    def __init__(self):
        self.active: List[WebSocket] = []

    async def connect(self, ws: WebSocket):
        await ws.accept()
        self.active.append(ws)

    def disconnect(self, ws: WebSocket):
        if ws in self.active:
            self.active.remove(ws)

    async def broadcast(self, data: dict):
        dead = []
        for ws in self.active:
            try:
                await ws.send_json(data)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws)


ws_manager = WSManager()


@router.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await ws_manager.connect(websocket)
    try:
        while True:
            # Keep alive — client can send pings
            data = await websocket.receive_text()
            if data == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)


# ── REST Endpoints ─────────────────────────────────────────────────────────────

@router.get("/summary", response_model=DashboardSummary)
async def get_summary(
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    cid = str(current_user["company_id"])

    assets_row = await db.execute(
        text("SELECT COUNT(*) FROM assets WHERE company_id = :cid"), {"cid": cid}
    )
    total_assets = assets_row.scalar()

    jobs_row = await db.execute(
        text("""
            SELECT COUNT(*) FROM jobs j
            JOIN assets a ON j.asset_id = a.id
            WHERE a.company_id = :cid
            AND DATE_TRUNC('month', j.scheduled_date) = DATE_TRUNC('month', CURRENT_DATE)
        """),
        {"cid": cid},
    )
    jobs_this_month = jobs_row.scalar()

    defrow = await db.execute(
        text("""
            SELECT COUNT(*) FROM deficiencies d
            JOIN captures c ON d.capture_id = c.id
            JOIN jobs j ON c.job_id = j.id
            JOIN assets a ON j.asset_id = a.id
            WHERE a.company_id = :cid AND d.resolved = false
        """),
        {"cid": cid},
    )
    open_deficiencies = defrow.scalar()

    completed_row = await db.execute(
        text("""
            SELECT
                COUNT(*) FILTER (WHERE j.status = 'completed') AS completed,
                COUNT(*) AS total
            FROM jobs j
            JOIN assets a ON j.asset_id = a.id
            WHERE a.company_id = :cid
            AND DATE_TRUNC('month', j.scheduled_date) = DATE_TRUNC('month', CURRENT_DATE)
        """),
        {"cid": cid},
    )
    row = completed_row.mappings().first()
    total = row["total"] or 1
    compliance_rate = round((row["completed"] / total) * 100, 1)

    recent_row = await db.execute(
        text("""
            SELECT c.* FROM captures c
            JOIN jobs j ON c.job_id = j.id
            JOIN assets a ON j.asset_id = a.id
            WHERE a.company_id = :cid
            ORDER BY c.submitted_at DESC LIMIT 10
        """),
        {"cid": cid},
    )
    recent_captures = [dict(r) for r in recent_row.mappings()]
    for cap in recent_captures:
        cap["deficiencies"] = []

    return DashboardSummary(
        total_assets=total_assets,
        jobs_this_month=jobs_this_month,
        open_deficiencies=open_deficiencies,
        compliance_rate=compliance_rate,
        recent_captures=recent_captures,
    )


@router.get("/deficiencies/open")
async def open_deficiencies(
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    rows = await db.execute(
        text("""
            SELECT d.*, a.name AS asset_name, a.location, j.scheduled_date
            FROM deficiencies d
            JOIN captures c ON d.capture_id = c.id
            JOIN jobs j ON c.job_id = j.id
            JOIN assets a ON j.asset_id = a.id
            WHERE a.company_id = :cid AND d.resolved = false
            ORDER BY
                CASE d.severity WHEN 'critical' THEN 1 WHEN 'high' THEN 2
                                WHEN 'medium' THEN 3 ELSE 4 END,
                j.scheduled_date DESC
        """),
        {"cid": str(current_user["company_id"])},
    )
    return [dict(r) for r in rows.mappings()]


@router.get("/assets/{asset_id}/history")
async def asset_history(
    asset_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    rows = await db.execute(
        text("""
            SELECT j.id AS job_id, j.scheduled_date, j.visit_type, j.status,
                   c.id AS capture_id, c.confidence_score, c.lift_status_at_end,
                   c.submitted_at
            FROM jobs j
            LEFT JOIN captures c ON c.job_id = j.id
            WHERE j.asset_id = :aid
            ORDER BY j.scheduled_date DESC
        """),
        {"aid": asset_id},
    )
    return [dict(r) for r in rows.mappings()]
