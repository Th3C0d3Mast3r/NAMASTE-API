# app/routes/mappings.py
from fastapi import APIRouter, Depends, Form
from sqlalchemy.orm import Session

from app.db import SessionLocal
from app.models import Concept, Mapping

router = APIRouter(prefix="/mappings", tags=["mappings"])


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@router.get("/")
def list_mappings(db: Session = Depends(get_db)):
    mappings = db.query(Mapping).all()
    return {
        "count": len(mappings),
        "mappings": [
            {
                "id": m.id,
                "src": f"{m.source_system}|{m.source_code}",
                "tgt": f"{m.target_system}|{m.target_code}",
                "score": m.score,
            }
            for m in mappings
        ],
    }


@router.post("/search")
def search_by_namaste_code(namasteCode: str = Form(...), db: Session = Depends(get_db)):
    # Find concept by NAMC_CODE across all CodeSystems
    cs_entries = db.query(Concept).filter(Concept.code == namasteCode).all()
    results = []
    for c in cs_entries:
        results.append(
            {
                "id": c.id,
                "code": c.code,
                "display": c.display,
                "definition": c.definition,
                "system_id": c.system_id,
            }
        )
    return {"results": results}
