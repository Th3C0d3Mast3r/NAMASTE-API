import express from "express";
import multer from "multer";
import ExcelJS from "exceljs";
import axios from "axios";
import https from "https";
import NamasteCode from "../models/NamasteCode.js";
import ICDCode from "../models/ICDCode.js";
import { spawn } from "child_process";
import mongoose from "mongoose";

const router = express.Router();
const upload = multer({ dest: "uploads/" }); // temp storage

const httpsAgent = new https.Agent({ rejectUnauthorized: false });

// 1️⃣ GET /mappings -> show all codes
router.get("/", async (req, res) => {
  const all = await NamasteCode.find();
  res.render("mappings", { data: all });
});

// 2️⃣ POST /mappings/search -> search by NAMC_CODE
router.post("/search", async (req, res) => {
  const { namasteCode } = req.body;
  const result = await NamasteCode.findOne({ NAMC_CODE: namasteCode });
  res.render("mappings", { data: result ? [result] : [] });
});

// 3️⃣ POST /mappings/upload -> upload Excel & refresh DB
router.post("/upload", upload.single("file"), async (req, res) => {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(req.file.path);
  const sheet = workbook.worksheets[0];

  const system = req.body.system || "Unknown";
  let inserted = [];

  sheet.eachRow({ includeEmpty: false }, (row, idx) => {
    if (idx === 1) return;
    let doc = {
      system,
      NAMC_ID: row.getCell(2).text,
      NAMC_CODE: row.getCell(3).text,
      NAMC_TERM: row.getCell(4).text || null,
      Tamil_term: row.getCell(5)?.text || null,
      Short_definition: row.getCell(6)?.text || null,
      Long_definition: row.getCell(7)?.text || null,
      Reference: row.getCell(8)?.text || null,
      NAMC_term_diacritical: row.getCell(5)?.text || null,
      NAMC_term_DEVANAGARI: row.getCell(6)?.text || null,
      Ontology_branches: row.getCell(7)?.text || null,
      Name_English: row.getCell(8)?.text || null,
      Name_English_Under_Index: row.getCell(9)?.text || null,
      Primary_Index_Related: row.getCell(10)?.text || null
    };
    inserted.push(doc);
  });

  await NamasteCode.deleteMany({});
  await NamasteCode.insertMany(inserted);
  res.send("✅ Excel imported and DB refreshed");

  // iske neeche is the edit:-
  await NamasteCode.deleteMany({});
await NamasteCode.insertMany(inserted);

// 🐍 Run Python ICDscript.py
console.log("⏳ Running ICDscript.py...");
const py = spawn("python", ["ICDscript.py"], { cwd: process.cwd() });

py.stdout.on("data", data => {
  console.log(`[PYTHON]: ${data}`);
});

py.stderr.on("data", data => {
  console.error(`[PYTHON ERROR]: ${data}`);
});

py.on("close", code => {
  if (code === 0) {
    console.log("✅ ICDscript.py finished successfully");
  } else {
    console.error(`❌ ICDscript.py exited with code ${code}`);
  }
});

res.send("✅ Excel imported, DB refreshed & ICDscript triggered");
});


// this is the part for loading the frontend pe ICD:-
router.get("/icd-all", async (req,res)=>{
  try {
    const db = mongoose.connection.db; // get native DB instance
    const icdData = await db.collection("icd_codes").find({}).limit(10).toArray();
    //console.log("Fetched ICD codes:", icdData);
    res.json(icdData);
  } catch(err) {
    console.error("Error fetching ICD-11 codes:", err);
    res.status(500).json({ error: "Failed to fetch ICD-11 codes" });
  }
});

// 4️⃣ GET /icd-search-chunks/:id -> split sentence, fetch ICD-11 matches
router.get("/icd-search-chunks/:id", async (req, res) => {
  try {
    const item = await NamasteCode.findById(req.params.id);
    if (!item) return res.status(404).json({ error: "NAMASTE code not found" });

    const sentence = item.Short_definition;
    const chunks = sentence.split(/[\s,.-]+/).filter(c => c.length > 2); // basic filtering

    // 1️⃣ Get WHO OAuth token
    const tokenParams = new URLSearchParams();
    tokenParams.append("grant_type", "client_credentials");
    tokenParams.append("client_id", process.env.WHO_CLIENT_ID);
    tokenParams.append("client_secret", process.env.WHO_CLIENT_SECRET);
    tokenParams.append("scope", "icdapi_access");

    let token = "";
    try {
      const tokenResp = await axios.post(
        "https://icdaccessmanagement.who.int/connect/token",
        tokenParams,
        { headers: { "Content-Type": "application/x-www-form-urlencoded" }, httpsAgent }
      );
      token = tokenResp.data.access_token;
    } catch (err) {
      console.error("Error getting WHO token:", err.message);
      return res.status(500).json({ error: "Cannot get WHO API token" });
    }

    // 2️⃣ Search ICD-11 per chunk (q=chunk)
    const results = [];
    for (const chunk of chunks) {
      try {
        console.log("ENTERS THE TRY-CATCH OF HITTING THE API")
        const response = await axios.get(
          `https://id.who.int/icd/release/11/2025-01/mms/search?q=${encodeURIComponent(chunk)}`,
          {
            headers: {
              "Authorization": `BEARER ${token}`,
              "API-Version": "v2",
              "Accept-Language": "en",
              "Accept": "application/json"
            },
            // httpsAgent
          }
        );

        if (response.data?.destinationEntities?.length > 0) {
      const matches = response.data.destinationEntities.map(e => ({
        code: e.code || e.theCode,
        title: e.title,
        synonyms: e.matchingPVs?.map(pv => pv.label) || []
      }));

      results.push({ chunk, matches });

      console.log("Chunk:", chunk);
      console.log("Matches:", JSON.stringify(matches, null, 2)); // <-- Pretty JSON output
      console.log("Results so far:", JSON.stringify(results, null, 2));
    }
  } catch (err) {
    console.log(`ICD-11 fetch error for chunk '${chunk}':`, err.message);
  }
}

    res.json({ results });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

export default router;
