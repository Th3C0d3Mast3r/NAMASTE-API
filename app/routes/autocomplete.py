from fastapi import APIRouter, Query, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List

from app.db import get_db
from app.models import Concept

router = APIRouter(prefix="/autocomplete", tags=["autocomplete"])


@router.get("/")
def autocomplete_search(
    q: str = Query(..., min_length=2, description="Search query (minimum 2 characters)"),
    limit: int = Query(20, ge=1, le=100, description="Maximum number of results"),
    db: Session = Depends(get_db)
):
    """
    Search NAMASTE codes by display/definition substring.
    Returns concepts that match the search query in display name or definition.
    """
    try:
        # Search in both display and definition fields for better results
        results = (
            db.query(Concept)
            .join(Concept.codesystem)
            .filter(
                (Concept.display.ilike(f"%{q}%")) | 
                (Concept.definition.ilike(f"%{q}%"))
            )
            .order_by(Concept.display.asc())
            .limit(limit)
            .all()
        )
        
        return [
            {
                "code": c.code,
                "display": c.display,
                "definition": c.definition[:200] + "..." if c.definition and len(c.definition) > 200 else c.definition,
                "system": c.codesystem.system if c.codesystem else None,
                "system_name": c.codesystem.name if c.codesystem else None
            }
            for c in results
        ]
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Search failed: {str(e)}")


@router.get("/by-system/{system}")
def autocomplete_by_system(
    system: str,
    q: str = Query(..., min_length=2, description="Search query (minimum 2 characters)"),
    limit: int = Query(20, ge=1, le=100, description="Maximum number of results"),
    db: Session = Depends(get_db)
):
    """
    Search concepts within a specific code system.
    """
    try:
        results = (
            db.query(Concept)
            .join(Concept.codesystem)
            .filter(
                (Concept.codesystem.has(system=system)) &
                ((Concept.display.ilike(f"%{q}%")) | (Concept.definition.ilike(f"%{q}%")))
            )
            .order_by(Concept.display.asc())
            .limit(limit)
            .all()
        )
        
        return [
            {
                "code": c.code,
                "display": c.display,
                "definition": c.definition[:200] + "..." if c.definition and len(c.definition) > 200 else c.definition,
                "system": c.codesystem.system if c.codesystem else None,
                "system_name": c.codesystem.name if c.codesystem else None
            }
            for c in results
        ]
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Search failed: {str(e)}")