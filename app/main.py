from fastapi import FastAPI

from app.db import Base, engine
from app.routes import (
    audit,
    autocomplete,
    consent,
    fhir_upload,
    icd_search,
    ingest,
    mappings,
    translate,
)

Base.metadata.create_all(bind=engine)

app = FastAPI(title="NAMASTE Terminology Service", version="1.0")

app.include_router(ingest.router)
app.include_router(mappings.router)
app.include_router(icd_search.router)
app.include_router(translate.router)
app.include_router(fhir_upload.router)
app.include_router(consent.router)
app.include_router(audit.router)
app.include_router(autocomplete.router)


@app.get("/health")
def health():
    return {"status": "ok"}
