"""Application configuration loaded from environment variables."""

from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parents[1]
ENV_FILE = BACKEND_DIR / ".env"
if ENV_FILE.exists():
    load_dotenv(ENV_FILE)


class Settings:
    def __init__(self) -> None:
        self.APP_NAME: str = "InfraTrack – Infrastructure Project Progress Tracking System"
        self.APP_VERSION: str = "1.0.0"

        # Default MySQL connection string; override in backend/.env
        self.DATABASE_URL: str = os.getenv(
            "DATABASE_URL",
            "mysql+pymysql://root:root@localhost:3306/infratrack_db",
        )

        self.JWT_SECRET_KEY: str = os.getenv(
            "JWT_SECRET_KEY",
            "infratrack-dev-secret-change-in-production-9f8e7d6c5b4a",
        )
        self.JWT_ALGORITHM: str = os.getenv("JWT_ALGORITHM", "HS256")
        self.JWT_ACCESS_TOKEN_EXPIRE_MINUTES: int = int(
            os.getenv("JWT_ACCESS_TOKEN_EXPIRE_MINUTES", "720")
        )

        self.GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "").strip()
        self.GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip()

        self.TWILIO_ACCOUNT_SID: str = os.getenv("TWILIO_ACCOUNT_SID", "").strip()
        self.TWILIO_AUTH_TOKEN: str = os.getenv("TWILIO_AUTH_TOKEN", "").strip()
        self.TWILIO_FROM_NUMBER: str = os.getenv("TWILIO_FROM_NUMBER", "").strip()
        self.TWILIO_WHATSAPP_FROM: str = os.getenv(
            "TWILIO_WHATSAPP_FROM", "whatsapp:+14155238886"
        ).strip()

        raw_origins = os.getenv(
            "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
        )
        self.CORS_ORIGINS: list[str] = [
            o.strip() for o in raw_origins.split(",") if o.strip()
        ]

        upload_rel = os.getenv("UPLOAD_DIR", "uploads")
        self.UPLOAD_DIR: Path = (
            Path(upload_rel)
            if Path(upload_rel).is_absolute()
            else BACKEND_DIR / upload_rel
        )
        self.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
        (self.UPLOAD_DIR / "evidence").mkdir(parents=True, exist_ok=True)
        self.MAX_UPLOAD_MB: int = int(os.getenv("MAX_UPLOAD_MB", "10"))


@lru_cache
def get_settings() -> Settings:
    return Settings()
