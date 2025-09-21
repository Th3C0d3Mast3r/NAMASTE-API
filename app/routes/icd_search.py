# app/routes/icd_search.py
import re

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db import SessionLocal
from app.models import Concept, Mapping
from app.services.mapping_service import fuzzy_score
from app.services.who_client import search_mms

router = APIRouter(prefix="/icd", tags=["icd"])


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _split_into_chunks(text: str):
    if not text:
        return []
    # split on punctuation/spaces and filter short tokens
    tokens = re.split(r"[\s,.;:()\\-\\/]+", text)
    chunks = [t for t in tokens if len(t) > 2]
    # also create sliding bi-grams of tokens to capture phrases
    n = len(chunks)
    phrases = []
    for i in range(n):
        phrases.append(chunks[i])
        if i + 1 < n:
            phrases.append(f"{chunks[i]} {chunks[i + 1]}")
    # unique and preserve order
    seen = set()
    out = []
    for p in phrases:
        lp = p.lower()
        if lp not in seen:
            seen.add(lp)
            out.append(p)
    return out


@router.get("/search_chunks/{namaste_concept_id}")
def search_chunks(namaste_concept_id: int, db: Session = Depends(get_db)):
    # find the NAMASTE concept by id
    concept = db.query(Concept).filter_by(id=namaste_concept_id).first()
    if not concept:
        raise HTTPException(status_code=404, detail="NAMASTE concept not found")

    text = concept.definition or concept.display
    chunks = _split_into_chunks(text)

    results = []
    for chunk in chunks:
        try:
            resp = search_mms(chunk)
            # resp format: response.destinationEntities etc. adapt as WHO returns
            dest = resp.get("destinationEntities") or resp.get("entities") or []
            matches = []
            for e in dest:
                code = e.get("code") or e.get("id") or e.get("theCode")
                title = e.get("title") or e.get("label") or e.get("prefLabel") or ""
                synonyms = []
                if e.get("matchingPVs"):
                    synonyms = [
                        pv.get("label")
                        for pv in e.get("matchingPVs", [])
                        if pv.get("label")
                    ]
                matches.append({"code": code, "title": title, "synonyms": synonyms})
                # save a candidate mapping to DB with fuzzy score if code exists
                if code:
                    score = fuzzy_score(concept.display or "", title or "")
                    # create mapping record (do not duplicate)
                    existing = (
                        db.query(Mapping)
                        .filter_by(
                            source_system=concept.codesystem.system,
                            source_code=concept.code,
                            target_system="ICD-11-MMS",
                            target_code=code,
                        )
                        .first()
                    )
                    if not existing:
                        m = Mapping(
                            source_system=concept.codesystem.system,
                            source_code=concept.code,
                            target_system="ICD-11-MMS",
                            target_code=code,
                            score=score,
                            equivalence="related",
                            provenance={"chunk": chunk},
                        )
                        db.add(m)
            db.commit()
            results.append({"chunk": chunk, "matches": matches})
        except Exception as e:
            results.append({"chunk": chunk, "error": str(e)})
    return {"concept_id": concept.id, "chunks": results}
