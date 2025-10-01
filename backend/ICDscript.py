# update_icd_mongo.py
import os,requests,zipfile,datetime,shutil
import openpyxl
from pymongo import MongoClient,errors
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry
import urllib3

# silence InsecureRequestWarning for verify=False (dev only)
urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

# ---- HTTP session with retries + header ----
session=requests.Session()
retries=Retry(total=5,backoff_factor=1,status_forcelist=[429,502,503,504])
session.mount("https://",HTTPAdapter(max_retries=retries))
HEADERS={"User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64)"}

# ---- Mongo setup (change MONGO_URI if needed) ----
MONGO_URI=os.environ.get("MONGO_URL", "mongodb://localhost:27017/")
client=MongoClient(MONGO_URI)
db=client["namasteDB"]  # the same DB where apne namaste ke codes hai-just that, this will be in a new collection
collection=db["icd_codes"]
# ensure unique index on Code (safe even if index exists)
try:
    collection.create_index("Code",unique=True)
except Exception as e:
    print("⚠️ create_index warning:",e)

# ---- URLs to download ---- (uncomment them if you want all of them downloaded!) 
ICD_ZIP_URLS=[
  {"type":"MMS","url":"https://icd.who.int/dev11/Downloads/Download?fileName=LinearizationMiniOutput-MMS-en.zip"},
  {"type":"PCL","url":"https://icd.who.int/dev11/Downloads/Download?fileName=LinearizationMiniOutput-PCL-en.zip"},
#   {"type":"DER","url":"https://icd.who.int/dev11/Downloads/Download?fileName=LinearizationMiniOutput-DER-en.zip"},
#   {"type":"NER","url":"https://icd.who.int/dev11/Downloads/Download?fileName=LinearizationMiniOutput-NER-en.zip"},
#   {"type":"OPH","url":"https://icd.who.int/dev11/Downloads/Download?fileName=LinearizationMiniOutput-OPH-en.zip"},
#   {"type":"ICF","url":"https://icd.who.int/dev11/Downloads/Download?fileName=LinearizationMiniOutput-ICF-en.zip"},
#   {"type":"ICHI","url":"https://icd.who.int/dev11/Downloads/Download?fileName=LinearizationMiniOutput-ICHI-en.zip"},
#   {"type":"LST","url":"https://icd.who.int/dev11/Downloads/Download?fileName=LinearizationMiniOutput-LST-en.zip"}
]

DOWNLOAD_ROOT="downloads"

def download_zip(url,dest):
    os.makedirs(os.path.dirname(dest),exist_ok=True)
    print(f"[DOWNLOADING] -> {dest} ...")
    with session.get(url,headers=HEADERS,stream=True,verify=False,timeout=120) as r:
        r.raise_for_status()
        with open(dest,"wb") as f:
            for chunk in r.iter_content(chunk_size=8192):
                if chunk:
                    f.write(chunk)
    print(f"[STATUS]: DOWNLOADED | {dest}")

def find_excel_files(folder):
    out=[]
    for root,_,files in os.walk(folder):
        for fn in files:
            if fn.lower().endswith((".xlsx",".xls")):
                full=os.path.join(root,fn)
                # skip tiny files
                if os.path.getsize(full)>100:
                    out.append(full)
    return out

def parse_and_upsert_excel(path,code_type):
    print(f"[PARSING] {path} ...")
    try:
        wb=openpyxl.load_workbook(path,read_only=True,data_only=True)
    except Exception as e:
        print("❌ openpyxl failed to load:",e)
        return 0
    # get first worksheet
    try:
        ws=wb[wb.sheetnames[0]]
    except Exception as e:
        print("❌ no sheets found:",e)
        return 0

    # read header row to locate columns
    header=None
    for row in ws.iter_rows(min_row=1,max_row=1,values_only=True):
        header=list(row)
        break
    if not header:
        print("❌ empty header, skipping")
        return 0

    code_idx=None;title_idx=None
    for idx,cell in enumerate(header):
        if cell is None: continue
        key=str(cell).strip().lower()
        if key=="code": code_idx=idx
        if key=="title": title_idx=idx

    # fallback: search for substrings if exact match not found
    if code_idx is None or title_idx is None:
        for idx,cell in enumerate(header):
            if cell is None: continue
            key=str(cell).strip().lower()
            if code_idx is None and "code" in key: code_idx=idx
            if title_idx is None and "title" in key: title_idx=idx

    if code_idx is None or title_idx is None:
        print("❌ Could not find Code/Title columns in header:",header)
        return 0

    docs=0
    bulk=[]
    for row in ws.iter_rows(min_row=2,values_only=True):
        try:
            raw_code=row[code_idx] if code_idx<len(row) else None
            raw_title=row[title_idx] if title_idx<len(row) else None
        except Exception:
            raw_code=None;raw_title=None
        code=(str(raw_code).strip() if raw_code is not None else None)
        title=(str(raw_title).strip() if raw_title is not None else None)
        if not code or not title: continue
        doc={"CodeType":code_type,"Code":code,"Title":title,"timestamp":datetime.datetime.utcnow()}
        # prepare upsert
        bulk.append(doc)
        # To avoid huge memory usage, flush per 1000
        if len(bulk)>=1000:
            upsert_bulk(bulk);docs+=len(bulk);bulk=[]
    if bulk:
        upsert_bulk(bulk);docs+=len(bulk)
    print(f"✅ Parsed and queued {docs} records from {os.path.basename(path)}")
    return docs

def upsert_bulk(docs):
    for d in docs:
        try:
            collection.update_one({"Code":d["Code"]},{"$set":{"CodeType":d["CodeType"],"Title":d["Title"],"timestamp":d["timestamp"]}},upsert=True)
        except errors.DuplicateKeyError:
            # unlikely because we use update_one with upsert, but catch anyway
            pass
        except Exception as e:
            print("⚠️ upsert error for",d.get("Code"),e)

def process_zip(url_obj):
    typ=url_obj["type"]
    url=url_obj["url"]
    zip_path=os.path.join(DOWNLOAD_ROOT,f"{typ}.zip")
    extract_dir=os.path.join(DOWNLOAD_ROOT,typ)

    try:
        download_zip(url,zip_path)
    except Exception as e:
        print(f"❌ Failed download {typ}:",e);return

    # extract to dedicated directory
    try:
        if os.path.exists(extract_dir):
            shutil.rmtree(extract_dir)
        os.makedirs(extract_dir,exist_ok=True)
        with zipfile.ZipFile(zip_path,"r") as z:
            z.extractall(extract_dir)
    except Exception as e:
        print("❌ extraction failed:",e);return

    # find excel files recursively
    xls_files=find_excel_files(extract_dir)
    if not xls_files:
        print(f"❌ No Excel files found in {typ} zip")
    total=0
    for xf in xls_files:
        total+=parse_and_upsert_excel(xf,typ)

    # cleanup: remove extracted dir and zip
    try:
        if os.path.exists(extract_dir):
            shutil.rmtree(extract_dir);print(f"[REMOVED FOLDER] {extract_dir}")
        if os.path.exists(zip_path):
            os.remove(zip_path);print(f"[REMOVED ZIP] {zip_path}")
    except Exception as e:
        print("⚠️ cleanup failed:",e)

    print(f"[TOTAL RECORDS PROCESSED] {typ}: {total}")

def main():
    os.makedirs(DOWNLOAD_ROOT,exist_ok=True)
    for u in ICD_ZIP_URLS:
        try:
            process_zip(u)
        except Exception as e:
            print(f"[FAILED] {u['type']}: {e}")
    # remove downloads root if empty
    try:
        if os.path.exists(DOWNLOAD_ROOT) and not os.listdir(DOWNLOAD_ROOT):
            os.rmdir(DOWNLOAD_ROOT);print("[REMOVED DIRECTORY]")
    except Exception:
        pass
    print("[PROCESS COMPLETED]")

if __name__=="__main__":
    main()
