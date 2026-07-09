import os
from pathlib import Path
from contextlib import asynccontextmanager
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.pool import NullPool
import structlog

logger = structlog.get_logger()

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql+asyncpg://postgres:postgres@localhost:5432/sayso")

engine = create_async_engine(
    DATABASE_URL,
    poolclass=NullPool,
    echo=os.getenv("APP_ENV") == "development",
)

AsyncSessionLocal = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,
)


async def get_db():
    async with AsyncSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


async def run_migrations():
    migration_file = Path(__file__).parent / "migrations" / "001_initial.sql"
    sql = migration_file.read_text()

    async with engine.begin() as conn:
        await conn.exec_driver_sql(sql)
    logger.info("migrations_applied")
