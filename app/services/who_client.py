# app/services/who_client.py
import os

import requests

from app.auth import get_who_token

WHO_API_BASE = os.getenv("WHO_API_BASE", "https://id.who.int")
ICD_RELEASE = os.getenv("ICD_RELEASE", "2025-01")


def search_mms(query: str, release: str = None):
    """
    Call WHO ICD MMS search endpoint:
    GET https://id.who.int/icd/release/11/<release>/mms/search?q=<query>
    Returns JSON (parsed).
    """
    if not release:
        release = ICD_RELEASE
    token = get_who_token()
    url = f"{WHO_API_BASE}/icd/release/11/{release}/mms/search"
    headers = {
        "Authorization": f"BEARER {token}",
        "API-Version": "v2",
        "Accept-Language": "en",
        "Accept": "application/json",
    }
    params = {"q": query}
    r = requests.get(url, headers=headers, params=params, timeout=20)
    r.raise_for_status()
    return r.json()
