from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, DeclarativeBase
import os
from pathlib import Path
from dotenv import load_dotenv

# Ưu tiên nạp .env.local nếu tồn tại để chạy PostgreSQL local biệt lập, không đụng .env Supabase deploy
_base_dir = Path(__file__).resolve().parent.parent.parent
_env_local = _base_dir / ".env.local"
if _env_local.exists():
    load_dotenv(_env_local, override=True)
else:
    load_dotenv()

DATABASE_URL = os.getenv("LOCAL_DATABASE_URL") or os.getenv("DATABASE_URL")

_engine_kwargs = {"pool_pre_ping": True}
if DATABASE_URL and not DATABASE_URL.startswith("sqlite"):
    _engine_kwargs.update(
        {
            "pool_size": int(os.getenv("DB_POOL_SIZE", "5")),
            "max_overflow": int(os.getenv("DB_MAX_OVERFLOW", "5")),
            "pool_timeout": 30,
            "pool_recycle": 180,
        }
    )

engine = create_engine(DATABASE_URL, **_engine_kwargs)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()