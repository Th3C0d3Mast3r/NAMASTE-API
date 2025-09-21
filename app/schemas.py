# app/schemas.py
from typing import List, Optional

from pydantic import BaseModel


class TranslateRequest(BaseModel):
    source_system: str
    source_code: str
    target_system: Optional[str] = None


class AutocompleteResult(BaseModel):
    code: str
    display: str
    system: str


class ICDSearchMatch(BaseModel):
    code: str
    title: str
    synonyms: Optional[List[str]] = []
