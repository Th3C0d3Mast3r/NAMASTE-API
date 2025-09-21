import json
import os

import pandas as pd
import requests
import streamlit as st

API_BASE = os.getenv("API_BASE", "http://localhost:8000")

st.set_page_config(page_title="NAMASTE ↔ ICD-11 Mapping", layout="wide")

st.sidebar.title("Navigation")
page = st.sidebar.radio(
    "Go to",
    [
        "Upload",
        "Search & ICD",
        "Autocomplete",
        "Translate",
        "Export",
        "Audit",
        "Consent",
    ],
)


def safe_request(method, url, **kwargs):
    """
    Wrapper around requests to handle network errors and invalid JSON
    """
    try:
        res = requests.request(method, url, **kwargs)
    except requests.exceptions.RequestException as e:
        st.error(f"Error connecting to API:\n{e}")
        return None

    if res.ok:
        try:
            return res.json()
        except Exception:
            st.error(f"Failed to parse JSON. Raw response:\n{res.text}")
            return None
    else:
        st.error(f"Request failed with status {res.status_code}:\n{res.text}")
        return None


# ------------------ Upload ------------------
if page == "Upload":
    st.header("Upload NAMASTE Codes")
    file = st.file_uploader("Upload Excel/CSV", type=["xlsx", "xls", "csv"])
    if file:
        data = safe_request(
            "POST",
            f"{API_BASE}/ingest/namaste",
            files={"file": file.getvalue()},
            timeout=30,
        )
        if data:
            st.success("File uploaded successfully!")
            st.json(data)

# ------------------ Search & ICD ------------------
elif page == "Search & ICD":
    st.header("Search NAMASTE & Run ICD Search")
    code = st.text_input("Enter NAMASTE code")
    if st.button("Search Code"):
        if code.strip():
            data = safe_request(
                "POST",
                f"{API_BASE}/mappings/search",
                data={"namasteCode": code.strip()},
            )
            if data:
                st.json(data)

    cid = st.text_input("Enter Concept ID for ICD search")
    if st.button("Run ICD Search"):
        if cid.strip():
            data = safe_request("GET", f"{API_BASE}/icd/search_chunks/{cid.strip()}")
            if data:
                st.json(data)

# ------------------ Autocomplete ------------------
elif page == "Autocomplete":
    st.header("🔍 Search NAMASTE Terms")
    col1, col2 = st.columns([3, 1])

    with col1:
        query = st.text_input(
            "Type to search NAMASTE terms",
            placeholder="Start typing (minimum 2 characters)...",
            help="Search in both display names and definitions",
        )

    with col2:
        limit = st.number_input(
            "Max results", min_value=1, max_value=100, value=20, step=5
        )

    if query and len(query) >= 2:
        with st.spinner(f"Searching for '{query}'..."):
            data = safe_request(
                "GET", f"{API_BASE}/autocomplete", params={"q": query, "limit": limit}
            )
            if data:
                if data:
                    st.success(f"Found {len(data)} results")
                    df = pd.DataFrame(data)
                    # Expandable results
                    for i, result in enumerate(data):
                        with st.expander(
                            f"🏷️ {result['code']} - {result['display'][:60]}{'...' if len(result['display']) > 60 else ''}"
                        ):
                            st.markdown(f"**Code:** `{result['code']}`")
                            st.markdown(f"**Display:** {result['display']}")
                            if result.get("definition"):
                                st.markdown(f"**Definition:** {result['definition']}")
                            if result.get("system"):
                                st.markdown(f"**System:** {result['system']}")
                            if result.get("system_name"):
                                st.markdown(f"**System Name:** {result['system_name']}")

                    # Table view
                    st.subheader("📊 Results Table")
                    display_df = df[["code", "display", "system"]].copy()
                    display_df.columns = ["Code", "Display", "System"]
                    st.dataframe(display_df, use_container_width=True)

                    # Download CSV
                    csv = df.to_csv(index=False)
                    st.download_button(
                        label="📥 Download results as CSV",
                        data=csv,
                        file_name=f"namaste_search_{query}_{pd.Timestamp.now().strftime('%Y%m%d_%H%M%S')}.csv",
                        mime="text/csv",
                    )
                else:
                    st.info(f"No results found for '{query}'")
    elif query and len(query) < 2:
        st.warning("Please enter at least 2 characters to search.")

# ------------------ Translate ------------------
elif page == "Translate":
    st.header("Translate NAMASTE → ICD")
    src_sys = st.text_input("Source system")
    src_code = st.text_input("Source code")
    tgt_sys = st.text_input("Target system", "ICD-11-MMS")
    if st.button("Translate"):
        if src_sys.strip() and src_code.strip():
            data = safe_request(
                "POST",
                f"{API_BASE}/translate/lookup",
                json={
                    "source_system": src_sys.strip(),
                    "source_code": src_code.strip(),
                    "target_system": tgt_sys.strip(),
                },
            )
            if data:
                st.json(data)

# ------------------ Export ------------------
elif page == "Export":
    st.header("Export ConceptMap")
    data = safe_request("GET", f"{API_BASE}/mappings/")
    if data and "mappings" in data:
        mappings = data["mappings"]
        cm = {
            "resourceType": "ConceptMap",
            "url": "urn:conceptmap:namaste-to-icd11",
            "status": "active",
            "group": [
                {
                    "source": "urn:namaste",
                    "target": "ICD-11-MMS",
                    "element": [
                        {
                            "code": m["src"].split("|")[1],
                            "target": [
                                {
                                    "code": m["tgt"].split("|")[1],
                                    "equivalence": "related",
                                }
                            ],
                        }
                        for m in mappings
                    ],
                }
            ],
        }
        st.download_button(
            "Download ConceptMap JSON",
            data=json.dumps(cm, indent=2),
            file_name="conceptmap.json",
        )

# ------------------ Audit ------------------
elif page == "Audit":
    st.header("Audit Logs")
    data = safe_request("GET", f"{API_BASE}/audit/")
    if data:
        st.json(data)

# ------------------ Consent ------------------
elif page == "Consent":
    st.header("Consent Records")
    abha = st.text_input("ABHA ID")
    if st.button("View Consents"):
        if abha.strip():
            data = safe_request("GET", f"{API_BASE}/consent/{abha.strip()}")
            if data:
                st.json(data)
