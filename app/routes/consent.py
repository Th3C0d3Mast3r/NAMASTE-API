from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db import SessionLocal
from app.models import Consent

router = APIRouter(prefix="/consent", tags=["consent"])


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@router.post("/")
def save_consent(abha: str, payload: dict, db: Session = Depends(get_db)):
    c = Consent(abha=abha, consent_payload=payload, status="active")
    db.add(c)
    db.commit()
    return {"status": "stored", "id": c.id}


@router.get("/{abha}")
def list_consent(abha: str, db: Session = Depends(get_db)):
    return db.query(Consent).filter_by(abha=abha).all()
