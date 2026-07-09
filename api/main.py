from contextlib import asynccontextmanager
import os
from dotenv import load_dotenv

load_dotenv()

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import structlog

from db.connection import run_migrations
from routers import auth, jobs, captures, dashboard
from routers.captures import set_ws_manager
from routers.dashboard import ws_manager

logger = structlog.get_logger()


@asynccontextmanager
async def lifespan(app: FastAPI):
    await run_migrations()
    set_ws_manager(ws_manager)
    logger.info("sayso_api_started")
    yield
    logger.info("sayso_api_shutdown")


app = FastAPI(
    title="Sayso API",
    description="Voice copilot for elevator maintenance technicians",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("CORS_ORIGINS", "http://localhost:5173").split(","),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(jobs.router)
app.include_router(captures.router)
app.include_router(dashboard.router)


@app.get("/health")
async def health():
    return {"status": "ok", "service": "sayso-api"}
