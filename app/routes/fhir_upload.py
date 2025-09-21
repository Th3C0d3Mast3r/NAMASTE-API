# app/routes/fhir_upload.py
import os
from datetime import datetime

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from fhir.resources.bundle import Bundle
from sqlalchemy.orm import Session

from app.auth import introspect_abha_token
from app.db import SessionLocal
from app.models import AuditLog

router = APIRouter(prefix="/fhir", tags=["fhir"])

ALLOW_ANON_UPLOAD = os.getenv("ALLOW_ANON_UPLOAD", "false").lower() in (
    "1",
    "true",
    "yes",
)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


async def require_abha(authorization: str = Header(None)):
    if ALLOW_ANON_UPLOAD:
        return {"anonymous": True}
    if not authorization:
        raise HTTPException(status_code=401, detail="Missing Authorization header")
    parts = authorization.split()
    if len(parts) != 2 or parts[0].lower() != "bearer":
        raise HTTPException(status_code=401, detail="Invalid Authorization header")
    token = parts[1]
    meta = introspect_abha_token(token)
    if not meta or not meta.get("active", True):  # ABDM schemas vary; adapt accordingly
        raise HTTPException(status_code=401, detail="Invalid ABHA token")
    return meta


@router.post("/bundle")
async def upload_bundle(
    request: Request, meta: dict = Depends(require_abha), db: Session = Depends(get_db)
):
    payload = await request.json()
    try:
        bundle = Bundle(**payload)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid FHIR Bundle: {e}")

    audit = AuditLog(
        actor=(meta.get("sub") if isinstance(meta, dict) else "anonymous"),
        action="upload_bundle",
        resource="Bundle",
        resource_id=bundle.id or "",
        metadata={"entry_count": len(bundle.entry)},
        timestamp=datetime.utcnow(),
    )
    db.add(audit)
    db.commit()
    return {"status": "accepted", "entries": len(bundle.entry)}
