# app/routes/ingest.py
import csv
import io
from typing import Optional

import chardet
import pandas as pd
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.db import SessionLocal, engine
from app.models import Base, CodeSystem, Concept

router = APIRouter(prefix="/ingest", tags=["ingest"])

# ensure tables exist
Base.metadata.create_all(bind=engine)


# Dependency
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def clean_str(val):
    """
    Convert to string, strip whitespace, remove NUL characters.
    """
    if pd.isna(val):
        return None
    return str(val).replace("\x00", "").strip()


def _find_col_lower(columns, candidates):
    """
    Finds the first matching column from candidates (case-insensitive)
    """
    cols_lower = {c.lower(): c for c in columns}
    for cand in candidates:
        if cand.lower() in cols_lower:
            return cols_lower[cand.lower()]
    return None


@router.post("/namaste")
async def ingest_namaste(file: UploadFile = File(...), db: Session = Depends(get_db)):
    """
    Upload NAMASTE Excel (.xlsx/.xls) or CSV files.
    Handles mixed delimiters, quotes, tabs, and different encodings.
    Cleans strings and removes NUL characters.
    """
    content = await file.read()

    # ---------- READ FILE ----------
    try:
        if file.filename.lower().endswith((".xls", ".xlsx")):
            # Excel files
            df = pd.read_excel(io.BytesIO(content))
        else:
            # CSV files
            result = chardet.detect(content)
            encoding = result["encoding"] if result["encoding"] else "utf-8"

            # Use python engine with sep=None for automatic delimiter detection
            df = pd.read_csv(
                io.BytesIO(content),
                encoding=encoding,
                sep=None,  # auto-detect separator
                engine="python",  # more tolerant parser
                on_bad_lines="skip",  # skip malformed lines
                quoting=csv.QUOTE_MINIMAL,  # use standard csv quoting
            )
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to read file: {e}")

    if df.empty:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")

    # ---------- COLUMN HEURISTICS ----------
    columns = list(df.columns)

    code_col = _find_col_lower(columns, ["NAMC_CODE", "NAMC_ID", "Code", "ID"])
    display_col = _find_col_lower(columns, ["NAMC_term", "Term", "Display"])
    short_def_col = _find_col_lower(
        columns, ["Short_definition", "Short_def", "Definition"]
    )

    # Fallback if heuristics fail
    if not code_col or not display_col:
        if len(columns) >= 3:
            code_col = code_col or columns[1]
            display_col = display_col or columns[2]
        else:
            raise HTTPException(
                status_code=400,
                detail=f"Cannot find code/display columns. Found: {columns}",
            )

    # ---------- CREATE OR GET CODESYSTEM ----------
    system_uri = f"urn:namaste:{file.filename}"
    cs: Optional[CodeSystem] = db.query(CodeSystem).filter_by(system=system_uri).first()
    if not cs:
        cs = CodeSystem(
            system=system_uri,
            name="NAMASTE",
            version="imported",
            metadata={"source_file": file.filename},
        )
        db.add(cs)
        db.commit()
        db.refresh(cs)

    # ---------- INSERT OR UPDATE CONCEPTS ----------
    inserted = 0
    updated = 0
    for _, row in df.iterrows():
        code = clean_str(row[code_col])
        display = clean_str(row[display_col])
        definition = clean_str(row[short_def_col]) if short_def_col else None

        if not code or not display:
            continue  # skip rows missing essential info

        existing: Optional[Concept] = (
            db.query(Concept).filter_by(system_id=cs.id, code=code).first()
        )
        if existing:
            existing.display = display
            existing.definition = definition
            updated += 1
        else:
            concept = Concept(
                system_id=cs.id, code=code, display=display, definition=definition
            )
            db.add(concept)
            inserted += 1

    db.commit()

    return {
        "status": "ok",
        "inserted": inserted,
        "updated": updated,
        "codesystem": system_uri,
        "rows_in_file": len(df),
    }
