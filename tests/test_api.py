import os

import requests

API = os.getenv("API_BASE", "http://localhost:8000")


def test_health():
    r = requests.get(f"{API}/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"
