from datetime import datetime, timedelta, timezone
from typing import Annotated
from uuid import uuid4
import os

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from jose import JWTError, jwt
from passlib.context import CryptContext
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import text

from db.connection import get_db
from models.schema import (
    LoginRequest, RegisterRequest, TokenResponse, UserResponse
)

router = APIRouter(prefix="/auth", tags=["auth"])

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")

JWT_SECRET = os.getenv("JWT_SECRET_KEY", "dev-secret-change-me")
JWT_ALGORITHM = os.getenv("JWT_ALGORITHM", "HS256")
ACCESS_EXPIRE_MINUTES = int(os.getenv("JWT_ACCESS_TOKEN_EXPIRE_MINUTES", "60"))
REFRESH_EXPIRE_DAYS = int(os.getenv("JWT_REFRESH_TOKEN_EXPIRE_DAYS", "30"))


def _hash(password: str) -> str:
    return pwd_context.hash(password)

def _verify(plain: str, hashed: str) -> bool:
    return pwd_context.verify(plain, hashed)

def _make_token(data: dict, expires_delta: timedelta) -> str:
    payload = {**data, "exp": datetime.now(timezone.utc) + expires_delta}
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

def _make_token_pair(user_id: str, role: str) -> TokenResponse:
    return TokenResponse(
        access_token=_make_token(
            {"sub": user_id, "role": role, "type": "access"},
            timedelta(minutes=ACCESS_EXPIRE_MINUTES),
        ),
        refresh_token=_make_token(
            {"sub": user_id, "type": "refresh"},
            timedelta(days=REFRESH_EXPIRE_DAYS),
        ),
    )


async def get_current_user(
    token: Annotated[str, Depends(oauth2_scheme)],
    db: AsyncSession = Depends(get_db),
) -> dict:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired token",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "access":
            raise credentials_exception
        user_id: str = payload.get("sub")
        if not user_id:
            raise credentials_exception
    except JWTError:
        raise credentials_exception

    row = await db.execute(
        text("SELECT id, name, email, role, license_number, company_id FROM users WHERE id = :id"),
        {"id": user_id},
    )
    user = row.mappings().first()
    if not user:
        raise credentials_exception
    return dict(user)


@router.post("/register", response_model=TokenResponse, status_code=201)
async def register(body: RegisterRequest, db: AsyncSession = Depends(get_db)):
    existing = await db.execute(
        text("SELECT id FROM users WHERE email = :email"), {"email": body.email}
    )
    if existing.first():
        raise HTTPException(status_code=400, detail="Email already registered")

    # Create company if new
    company_id = str(uuid4())
    if body.company_name:
        await db.execute(
            text("INSERT INTO companies (id, name) VALUES (:id, :name)"),
            {"id": company_id, "name": body.company_name},
        )
    else:
        # Use a default company or require company_id
        raise HTTPException(status_code=400, detail="company_name is required for new registration")

    user_id = str(uuid4())
    await db.execute(
        text("""
            INSERT INTO users (id, company_id, name, email, password_hash, role, license_number)
            VALUES (:id, :company_id, :name, :email, :pw, :role, :lic)
        """),
        {
            "id": user_id,
            "company_id": company_id,
            "name": body.name,
            "email": body.email,
            "pw": _hash(body.password),
            "role": body.role,
            "lic": body.license_number,
        },
    )
    await db.commit()
    return _make_token_pair(user_id, body.role)


@router.post("/login", response_model=TokenResponse)
async def login(body: LoginRequest, db: AsyncSession = Depends(get_db)):
    row = await db.execute(
        text("SELECT id, password_hash, role FROM users WHERE email = :email"),
        {"email": body.email},
    )
    user = row.mappings().first()
    if not user or not _verify(body.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    return _make_token_pair(str(user["id"]), user["role"])


@router.post("/refresh", response_model=TokenResponse)
async def refresh(token: str, db: AsyncSession = Depends(get_db)):
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "refresh":
            raise ValueError
        user_id = payload["sub"]
    except (JWTError, ValueError, KeyError):
        raise HTTPException(status_code=401, detail="Invalid refresh token")

    row = await db.execute(
        text("SELECT id, role FROM users WHERE id = :id"), {"id": user_id}
    )
    user = row.mappings().first()
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return _make_token_pair(str(user["id"]), user["role"])


@router.get("/me", response_model=UserResponse)
async def me(current_user: dict = Depends(get_current_user)):
    return current_user
