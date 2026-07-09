from datetime import date, datetime
from typing import Optional, List, Any
from pydantic import BaseModel, EmailStr, field_validator
from uuid import UUID


# ── Auth ──────────────────────────────────────────────────────────────────────

class RegisterRequest(BaseModel):
    name: str
    email: EmailStr
    password: str
    role: str = "technician"
    license_number: Optional[str] = None
    company_name: Optional[str] = None

class LoginRequest(BaseModel):
    email: EmailStr
    password: str

class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"

class UserResponse(BaseModel):
    id: UUID
    name: str
    email: str
    role: str
    license_number: Optional[str]
    company_id: UUID

    model_config = {"from_attributes": True}


# ── Asset ─────────────────────────────────────────────────────────────────────

class AssetCreate(BaseModel):
    name: str
    registration_number: str
    location: str
    floor_count: int
    capacity_kg: int
    certificate_valid_until: date

class AssetResponse(AssetCreate):
    id: UUID
    company_id: UUID

    model_config = {"from_attributes": True}


# ── Job ───────────────────────────────────────────────────────────────────────

class JobCreate(BaseModel):
    asset_id: UUID
    technician_id: UUID
    scheduled_date: date
    visit_type: str

class JobResponse(BaseModel):
    id: UUID
    asset_id: UUID
    technician_id: UUID
    scheduled_date: date
    visit_type: str
    status: str
    asset: Optional[AssetResponse] = None

    model_config = {"from_attributes": True}


# ── Capture ───────────────────────────────────────────────────────────────────

class DeficiencyOut(BaseModel):
    id: UUID
    zone: str
    item: str
    severity: str
    action_required: str
    follow_up_required: bool
    resolved: bool

    model_config = {"from_attributes": True}

class CaptureResponse(BaseModel):
    id: UUID
    job_id: UUID
    audio_url: Optional[str]
    raw_transcript: Optional[str]
    language_detected: Optional[str]
    structured_data: Optional[Any]
    confidence_score: Optional[float]
    lift_status_at_end: Optional[str]
    duration_seconds: Optional[int]
    submitted_at: datetime
    deficiencies: List[DeficiencyOut] = []

    model_config = {"from_attributes": True}


# ── Dashboard ─────────────────────────────────────────────────────────────────

class DashboardSummary(BaseModel):
    total_assets: int
    jobs_this_month: int
    open_deficiencies: int
    compliance_rate: float
    recent_captures: List[CaptureResponse]
