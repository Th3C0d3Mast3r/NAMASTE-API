import os

import requests

API = os.getenv("API_BASE", "http://localhost:8000")


def test_fhir_bundle_upload():
    bundle = {"resourceType": "Bundle", "type": "collection", "entry": []}
    r = requests.post(f"{API}/fhir/bundle", json=bundle)
    assert r.status_code == 200
    assert r.json()["status"] == "accepted"
