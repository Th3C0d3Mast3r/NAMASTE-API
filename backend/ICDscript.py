import os
import requests
import zipfile
import datetime
import openpyxl
from pymongo import MongoClient
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

# ---- Setup session with retries + headers ----
session=requests.Session()
retries=Retry(total=5,backoff_factor=1,status_forcelist=[502,503,504,429])
session.mount("https://",HTTPAdapter(max_retries=retries))
HEADERS={"User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64)"}

# ---- MongoDB setup ----
MONGO_URI="mongodb://localhost:27017"
client=MongoClient(MONGO_URI)
db=client["ICD_Database"]
collection=db["icd_codes"]

# ---- Download function ----
def download_zip(url,dest):
    print(f"⏳ Downloading {dest} ...")
    with session.get(url,headers=HEADERS,stream=True,verify=False,timeout=60) as r:
        r.raise_for_status()
        with open(dest,"wb") as f:
            for chunk in r.iter_content(chunk_size=8192):
                f.write(chunk)
    print(f"✅ Downloaded {dest}")

# ---- Process ZIP ----
def process_zip(url_obj):
    url=url_obj["url"]
    codetype=url_obj["type"]
    zipname=f"downloads/{codetype}.zip"

    os.makedirs("downloads",exist_ok=True)

    download_zip(url,zipname)

    with zipfile.ZipFile(zipname,"r") as z:
        for file in z.namelist():
            if file.endswith(".xlsx") or file.endswith(".xls"):
                print(f"📂 Extracting {file} ...")
                z.extract(file,"downloads")
                filepath=os.path.join("downloads",file)
                parse_excel(filepath,codetype)

# ---- Parse Excel and push to Mongo ----
def parse_excel(path,codetype):
    print(f"📖 Parsing {path} ...")
    wb=openpyxl.load_workbook(path)
    ws=wb.active

    docs=[]
    for i,row in enumerate(ws.iter_rows(values_only=True),start=1):
        if i==1: # skip header
            continue
        code=str(row[0]).strip() if row[0] else None
        title=str(row[1]).strip() if len(row)>1 and row[1] else None
        if not code or not title:
            continue
        docs.append({
            "CodeType":codetype,
            "Code":code,
            "Title":title,
            "timestamp":datetime.datetime.now().isoformat()
        })

    if docs:
        collection.insert_many(docs)
        print(f"✅ Inserted {len(docs)} records for {codetype}")

# ---- Main ----
def main():
    urls=[
        {"type":"MMS","url":"https://icd.who.int/dev11/Downloads/Download?fileName=LinearizationMiniOutput-MMS-en.zip"},
        # {"type":"PCL","url":"https://icd.who.int/dev11/Downloads/Download?fileName=LinearizationMiniOutput-PCL-en.zip"},
        # {"type":"DER","url":"https://icd.who.int/dev11/Downloads/Download?fileName=LinearizationMiniOutput-DER-en.zip"},
        # {"type":"NER","url":"https://icd.who.int/dev11/Downloads/Download?fileName=LinearizationMiniOutput-NER-en.zip"},
        # {"type":"OPH","url":"https://icd.who.int/dev11/Downloads/Download?fileName=LinearizationMiniOutput-OPH-en.zip"},
        # {"type":"ICF","url":"https://icd.who.int/dev11/Downloads/Download?fileName=LinearizationMiniOutput-ICF-en.zip"},
        # {"type":"ICHI","url":"https://icd.who.int/dev11/Downloads/Download?fileName=LinearizationMiniOutput-ICHI-en.zip"},
        # {"type":"LST","url":"https://icd.who.int/dev11/Downloads/Download?fileName=LinearizationMiniOutput-LST-en.zip"}
    ]
    for u in urls:
        try:
            process_zip(u)
        except Exception as e:
            print(f"❌ Failed for {u['type']}: {e}")
    print("🎉 All ICD ZIPs processed successfully")

if __name__=="__main__":
    main()
