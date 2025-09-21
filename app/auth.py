# app/auth.py
import os
from typing import Optional

import requests
from requests.auth import HTTPBasicAuth

WHO_CLIENT_ID = os.getenv("WHO_CLIENT_ID")
WHO_CLIENT_SECRET = os.getenv("WHO_CLIENT_SECRET")
WHO_TOKEN_URL = os.getenv(
    "WHO_TOKEN_URL", "https://icdaccessmanagement.who.int/connect/token"
)

# simple token cache
_token_cache = {"access_token": None, "expires_at": 0}


def get_who_token(scope: str = "icdapi_access") -> str:
    """
    Get OAuth2 client_credentials token from WHO ICD access management.
    Caches token until expiry for efficiency.
    """
    import time

    global _token_cache
    if (
        _token_cache.get("access_token")
        and _token_cache.get("expires_at", 0) > time.time() + 10
    ):
        return _token_cache["access_token"]

    if not WHO_CLIENT_ID or not WHO_CLIENT_SECRET:
        raise RuntimeError("WHO_CLIENT_ID/WHO_CLIENT_SECRET not set in env")

    resp = requests.post(
        WHO_TOKEN_URL,
        data={
            "grant_type": "client_credentials",
            "client_id": WHO_CLIENT_ID,
            "client_secret": WHO_CLIENT_SECRET,
            "scope": scope,
        },
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        timeout=15,
    )
    resp.raise_for_status()
    data = resp.json()
    access_token = data["access_token"]
    expires_in = data.get("expires_in", 3600)
    _token_cache["access_token"] = access_token
    _token_cache["expires_at"] = time.time() + expires_in
    return access_token


# ABHA introspection for FHIR bundle upload
ABHA_INTROSPECTION_URL = os.getenv("ABHA_INTROSPECTION_URL")
ABHA_CLIENT_ID = os.getenv("ABHA_CLIENT_ID")
ABHA_CLIENT_SECRET = os.getenv("ABHA_CLIENT_SECRET")


def introspect_abha_token(token: str) -> Optional[dict]:
    """
    Call ABDM introspection / verify endpoint to validate ABHA token.
    Implementation varies by ABDM sandbox/prod - adapt if required.
    Returns token metadata dict or raises.
    """
    if not ABHA_INTROSPECTION_URL:
        raise RuntimeError("ABHA_INTROSPECTION_URL not set")

    resp = requests.post(
        ABHA_INTROSPECTION_URL,
        headers={"Accept": "application/json"},
        json={
            "token": token
        },  # some ABDM endpoints accept JSON; adapt to your endpoint
        auth=HTTPBasicAuth(ABHA_CLIENT_ID or "", ABHA_CLIENT_SECRET or ""),
        timeout=10,
    )
    resp.raise_for_status()
    return resp.json()
