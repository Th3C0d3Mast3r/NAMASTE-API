# app/models.py
import datetime

from sqlalchemy import (
    JSON,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from app.db import Base


class CodeSystem(Base):
    __tablename__ = "code_systems"
    id = Column(Integer, primary_key=True)
    system = Column(
        String, unique=True, index=True
    )  # e.g. 'urn:namaste' or WHO ICD uri
    name = Column(String)
    version = Column(String)
    system_metadata = Column(JSON)


class Concept(Base):
    __tablename__ = "concepts"
    id = Column(Integer, primary_key=True)
    system_id = Column(Integer, ForeignKey("code_systems.id"))
    code = Column(String, index=True)
    display = Column(String)
    definition = Column(Text)
    properties = Column(JSON, nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    codesystem = relationship("CodeSystem")
    __table_args__ = (UniqueConstraint("system_id", "code", name="uix_system_code"),)


class Mapping(Base):
    __tablename__ = "mappings"
    id = Column(Integer, primary_key=True)
    source_system = Column(String, index=True)
    source_code = Column(String, index=True)
    target_system = Column(String, index=True)
    target_code = Column(String, index=True)
    score = Column(Float, default=0.0)  # fuzzy score or confidence
    equivalence = Column(String, default="related")
    provenance = Column(JSON)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)


class AuditLog(Base):
    __tablename__ = "audit_logs"
    id = Column(Integer, primary_key=True)
    actor = Column(String)
    action = Column(String)
    resource = Column(String)
    resource_id = Column(String)
    audit_metadata = Column(JSON)
    timestamp = Column(DateTime, default=datetime.datetime.utcnow)


class Consent(Base):
    __tablename__ = "consents"
    id = Column(Integer, primary_key=True)
    abha = Column(String, index=True)
    consent_payload = Column(JSON)
    status = Column(String)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
