"""S3 storage service for audio files and photos."""

import os
import asyncio
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

import aioboto3
import structlog

logger = structlog.get_logger()

BUCKET = os.getenv("S3_BUCKET_NAME", "sayso-audio")
REGION = os.getenv("AWS_REGION", "ap-south-1")
AUDIO_RETENTION_HOURS = int(os.getenv("AUDIO_RETENTION_HOURS", "2"))

_session = aioboto3.Session(
    aws_access_key_id=os.getenv("AWS_ACCESS_KEY_ID"),
    aws_secret_access_key=os.getenv("AWS_SECRET_ACCESS_KEY"),
    region_name=REGION,
)


async def upload_audio(file_bytes: bytes, content_type: str = "audio/webm") -> str:
    key = f"audio/{datetime.now(timezone.utc).strftime('%Y/%m/%d')}/{uuid.uuid4()}.webm"
    async with _session.client("s3") as s3:
        await s3.put_object(
            Bucket=BUCKET,
            Key=key,
            Body=file_bytes,
            ContentType=content_type,
            # Tag for lifecycle rule — auto-deleted after AUDIO_RETENTION_HOURS
            Tagging="retention=short",
        )
    url = f"https://{BUCKET}.s3.{REGION}.amazonaws.com/{key}"
    logger.info("audio_uploaded", key=key, bytes=len(file_bytes))
    return url


async def upload_photo(file_bytes: bytes, capture_id: str, content_type: str = "image/jpeg") -> str:
    ext = "jpg" if "jpeg" in content_type else "png"
    key = f"photos/{capture_id}/{uuid.uuid4()}.{ext}"
    async with _session.client("s3") as s3:
        await s3.put_object(
            Bucket=BUCKET,
            Key=key,
            Body=file_bytes,
            ContentType=content_type,
        )
    url = f"https://{BUCKET}.s3.{REGION}.amazonaws.com/{key}"
    logger.info("photo_uploaded", key=key)
    return url


async def delete_audio(audio_url: str) -> None:
    # Extract key from URL
    prefix = f"https://{BUCKET}.s3.{REGION}.amazonaws.com/"
    if not audio_url.startswith(prefix):
        return
    key = audio_url[len(prefix):]
    async with _session.client("s3") as s3:
        await s3.delete_object(Bucket=BUCKET, Key=key)
    logger.info("audio_deleted", key=key)


async def get_presigned_url(key: str, expires_seconds: int = 300) -> str:
    async with _session.client("s3") as s3:
        url = await s3.generate_presigned_url(
            "get_object",
            Params={"Bucket": BUCKET, "Key": key},
            ExpiresIn=expires_seconds,
        )
    return url
