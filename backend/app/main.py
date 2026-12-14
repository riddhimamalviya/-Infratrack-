"""InfraTrack FastAPI Application Entrypoint."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .config import get_settings
from .database.init_db import seed_demonstration_data
from .database.session import Base, SessionLocal, engine, ensure_mysql_database_exists
from .routes import activities, auth, evidence, ml, notifications, progress, projects, public, reports

logger = logging.getLogger(__name__)
settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        ensure_mysql_database_exists()
        Base.metadata.create_all(bind=engine)
        with SessionLocal() as db:
            seed_demonstration_data(db)
    except Exception as exc:
        logger.warning("Startup DB initialization warning: %s", exc)
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description=(
        "End-to-end infrastructure project progress tracking, ML delay prediction, "
        "site evidence verification, Gemini reporting, and public transparency platform."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory=str(settings.UPLOAD_DIR)), name="uploads")

app.include_router(auth.router)
app.include_router(projects.router)
app.include_router(activities.router)
app.include_router(progress.router)
app.include_router(evidence.router)
app.include_router(ml.router)
app.include_router(reports.router)
app.include_router(notifications.router)
app.include_router(public.router)


@app.get("/api/health", tags=["Health"])
def health_check():
    return {
        "status": "ok",
        "service": "InfraTrack API",
        "version": settings.APP_VERSION,
        "gemini_configured": bool(settings.GEMINI_API_KEY),
        "twilio_configured": bool(settings.TWILIO_ACCOUNT_SID and settings.TWILIO_AUTH_TOKEN),
    }
