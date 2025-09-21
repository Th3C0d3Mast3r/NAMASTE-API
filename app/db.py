# app/db.py
import os

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, declarative_base, sessionmaker

DATABASE_URL = os.getenv("DATABASE_URL")
if not DATABASE_URL:
    raise RuntimeError("DATABASE_URL not set in env")

engine = create_engine(DATABASE_URL, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)
Base = declarative_base()


# -----------------------
# Add this function:
# -----------------------
def get_db():
    """
    Dependency for FastAPI routes.
    Yields a database session and ensures it is closed after use.
    """
    db: Session = SessionLocal()
    try:
        yield db
    finally:
        db.close()
