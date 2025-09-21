# app/routes/translate.py
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db import SessionLocal
from app.models import Mapping
from app.schemas import TranslateRequest

router = APIRouter(prefix="/translate", tags=["translate"])


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@router.post("/lookup")
def lookup(req: TranslateRequest, db: Session = Depends(get_db)):
    # first try direct DB mappings
    q = db.query(Mapping).filter_by(
        source_system=req.source_system, source_code=req.source_code
    )
    if req.target_system:
        q = q.filter_by(target_system=req.target_system)
    mappings = q.order_by(Mapping.score.desc()).all()
    if mappings:
        return [
            {
                "target_system": m.target_system,
                "target_code": m.target_code,
                "score": m.score,
                "equivalence": m.equivalence,
            }
            for m in mappings
        ]
    raise HTTPException(status_code=404, detail="No mapping found")
