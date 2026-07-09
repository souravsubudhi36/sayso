from typing import List
from uuid import uuid4
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import text

from db.connection import get_db
from models.schema import JobCreate, JobResponse, AssetCreate, AssetResponse
from routers.auth import get_current_user

router = APIRouter(prefix="/jobs", tags=["jobs"])


# ── Assets ─────────────────────────────────────────────────────────────────────

@router.post("/assets", response_model=AssetResponse, status_code=201)
async def create_asset(
    body: AssetCreate,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if current_user["role"] != "manager":
        raise HTTPException(status_code=403, detail="Managers only")

    asset_id = str(uuid4())
    await db.execute(
        text("""
            INSERT INTO assets (id, company_id, name, registration_number, location,
                                floor_count, capacity_kg, certificate_valid_until)
            VALUES (:id, :company_id, :name, :reg, :loc, :floors, :cap, :cert)
        """),
        {
            "id": asset_id,
            "company_id": str(current_user["company_id"]),
            "name": body.name,
            "reg": body.registration_number,
            "loc": body.location,
            "floors": body.floor_count,
            "cap": body.capacity_kg,
            "cert": body.certificate_valid_until,
        },
    )
    await db.commit()

    row = await db.execute(text("SELECT * FROM assets WHERE id = :id"), {"id": asset_id})
    return dict(row.mappings().first())


@router.get("/assets", response_model=List[AssetResponse])
async def list_assets(
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    rows = await db.execute(
        text("SELECT * FROM assets WHERE company_id = :cid ORDER BY name"),
        {"cid": str(current_user["company_id"])},
    )
    return [dict(r) for r in rows.mappings()]


# ── Jobs ───────────────────────────────────────────────────────────────────────

@router.post("/", response_model=JobResponse, status_code=201)
async def create_job(
    body: JobCreate,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if current_user["role"] != "manager":
        raise HTTPException(status_code=403, detail="Managers only")

    job_id = str(uuid4())
    await db.execute(
        text("""
            INSERT INTO jobs (id, asset_id, technician_id, scheduled_date, visit_type)
            VALUES (:id, :asset_id, :tech_id, :date, :type)
        """),
        {
            "id": job_id,
            "asset_id": str(body.asset_id),
            "tech_id": str(body.technician_id),
            "date": body.scheduled_date,
            "type": body.visit_type,
        },
    )
    await db.commit()

    row = await db.execute(text("SELECT * FROM jobs WHERE id = :id"), {"id": job_id})
    return dict(row.mappings().first())


@router.get("/", response_model=List[JobResponse])
async def list_jobs(
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if current_user["role"] == "technician":
        rows = await db.execute(
            text("SELECT * FROM jobs WHERE technician_id = :uid ORDER BY scheduled_date DESC"),
            {"uid": str(current_user["id"])},
        )
    else:
        # Manager sees all company jobs via asset ownership
        rows = await db.execute(
            text("""
                SELECT j.* FROM jobs j
                JOIN assets a ON j.asset_id = a.id
                WHERE a.company_id = :cid
                ORDER BY j.scheduled_date DESC
            """),
            {"cid": str(current_user["company_id"])},
        )
    return [dict(r) for r in rows.mappings()]


@router.get("/{job_id}", response_model=JobResponse)
async def get_job(
    job_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    row = await db.execute(text("SELECT * FROM jobs WHERE id = :id"), {"id": job_id})
    job = row.mappings().first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return dict(job)


@router.patch("/{job_id}/start")
async def start_job(
    job_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await db.execute(
        text("UPDATE jobs SET status = 'in_progress' WHERE id = :id AND technician_id = :uid"),
        {"id": job_id, "uid": str(current_user["id"])},
    )
    await db.commit()
    return {"status": "in_progress"}
