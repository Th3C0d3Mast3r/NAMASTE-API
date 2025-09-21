import io
import os

import pandas as pd
import requests

API = os.getenv("API_BASE", "http://localhost:8000")


def test_ingest_and_translate(tmp_path):
    df = pd.DataFrame(
        [
            {
                "NAMC_CODE": "TESTX",
                "NAMC_TERM": "Dummy Term",
                "Short_definition": "Dummy disease",
            }
        ]
    )
    buf = io.BytesIO()
    df.to_excel(buf, index=False)
    buf.seek(0)
    files = {
        "file": (
            "test.xlsx",
            buf,
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
    }
    r = requests.post(f"{API}/ingest/namaste", files=files)
    assert r.status_code == 200

    # Search translation (may be empty if no mappings yet)
    res = requests.post(
        f"{API}/translate/lookup",
        json={"source_system": "urn:namaste:test.xlsx", "source_code": "TESTX"},
    )
    assert res.status_code in (200, 404)
