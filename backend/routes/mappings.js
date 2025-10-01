import express from "express";
import multer from "multer";
import ExcelJS from "exceljs";
import axios from "axios";
import https from "https";
import NamasteCode from "../models/NamasteCode.js";
import ICDCode from "../models/ICDCode.js";
import { spawn } from "child_process";
import mongoose from "mongoose";
import csv from "csv-parser";
import fs from "fs";
import path from "path";
import { getICD11Mappings } from "../utils/icdMapper.js";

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
  try {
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

    // Refresh DB
    await NamasteCode.deleteMany({});
    await NamasteCode.insertMany(inserted);

    // 🐍 Run Python ICDscript.py
    console.log("⏳ Running ICDscript.py...");
    const py = spawn("python", ["ICDscript.py"], { cwd: process.cwd() });

    py.stdout.on("data", data => console.log(`[PYTHON]: ${data}`));
    py.stderr.on("data", data => console.error(`[PYTHON ERROR]: ${data}`));
    py.on("close", code => {
      if (code === 0) console.log("✅ ICDscript.py finished successfully");
      else console.error(`❌ ICDscript.py exited with code ${code}`);
    });

    res.send("✅ Excel imported, DB refreshed & ICDscript triggered");
  } catch (err) {
    console.error("Excel Upload Error:", err);
    res.status(500).send("Internal server error during Excel upload.");
  }
});

// 4️⃣ GET /icd-all -> fetch ICD-11 codes
router.get("/icd-all", async (req,res)=>{
  try {
    const db = mongoose.connection.db;
    const icdData = await db.collection("icd_codes").find({}).limit(10).toArray();
    res.json(icdData);
  } catch(err) {
    console.error("Error fetching ICD-11 codes:", err);
    res.status(500).json({ error: "Failed to fetch ICD-11 codes" });
  }
});

// 5️⃣ GET /icd-search-chunks/:id -> split sentence, fetch ICD-11 matches
router.get("/icd-search-chunks/:id", async (req, res) => {
  try {
    const item = await NamasteCode.findById(req.params.id);
    if (!item) return res.status(404).json({ error: "NAMASTE code not found" });

    const sentence = item.Short_definition || "";
    const chunks = sentence.split(/[\s,.-]+/).filter(c => c.length > 2);

    // WHO OAuth token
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

    const results = [];
    for (const chunk of chunks) {
      try {
        const response = await axios.get(
          `https://id.who.int/icd/release/11/2025-01/mms/search?q=${encodeURIComponent(chunk)}`,
          {
            headers: {
              "Authorization": `BEARER ${token}`,
              "API-Version": "v2",
              "Accept-Language": "en",
              "Accept": "application/json"
            }
          }
        );

        if (response.data?.destinationEntities?.length > 0) {
          const matches = response.data.destinationEntities.map(e => ({
            code: e.code || e.theCode,
            title: e.title,
            synonyms: e.matchingPVs?.map(pv => pv.label) || []
          }));
          results.push({ chunk, matches });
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

// CSV Upload Route -> Reads codes line-by-line and maps with ICD-11
router.post("/upload-csv", upload.single("file"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).send("No CSV file uploaded.");

    const filePath = path.resolve(req.file.path);
    const codes = [];

    // Read CSV line-by-line
    fs.createReadStream(filePath)
      .pipe(csv())
      .on("data", (row) => {
        // Assume CSV has one column "NAMC_CODE"
        if (row.NAMC_CODE) codes.push(row.NAMC_CODE.trim());
      })
      .on("end", async () => {
        const results = [];

        // 🔑 1. Get WHO OAuth token once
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

        // 🔑 2. Process codes
        for (const code of codes) {
          const record = await NamasteCode.findOne({ NAMC_CODE: code, system: "SIDDHA" });

          if (!record || !record.Short_definition) {
            results.push({
              code,
              status: "❌ CODE NOT IN DATABASE",
              mappings: []
            });
            continue;
          }

          const sentence = record.Short_definition;
          const chunks = sentence.split(/[\s,.-]+/).filter(c => c.length > 2);
          const icdMatches = [];

          // 🔑 3. ICD API per chunk
          for (const chunk of chunks) {
            try {
              const response = await axios.get(
                `https://id.who.int/icd/release/11/2025-01/mms/search?q=${encodeURIComponent(chunk)}`,
                {
                  headers: {
                    "Authorization": `BEARER ${token}`,
                    "API-Version": "v2",
                    "Accept-Language": "en",
                    "Accept": "application/json"
                  }
                }
              );

              if (response.data?.destinationEntities?.length > 0) {
                const matches = response.data.destinationEntities.map(e => ({
                  code: e.code || e.theCode,
                  title: e.title,
                  synonyms: e.matchingPVs?.map(pv => pv.label) || []
                }));
                icdMatches.push({ chunk, matches });
              }
            } catch (err) {
              console.log(`ICD-11 fetch error for chunk '${chunk}':`, err.message);
            }
          }

          results.push({
            code: record.NAMC_CODE,
            term: record.NAMC_TERM,
            definition: record.Short_definition,
            mappings: icdMatches
          });
        }

        fs.unlinkSync(filePath); // cleanup temp file
        res.json({ results });   // ✅ Return JSON directly
      })
      .on("error", (err) => {
        console.error("CSV Parse Error:", err);
        res.status(500).send("Error processing CSV file.");
      });
  } catch (err) {
    console.error("CSV Upload Error:", err);
    res.status(500).send("Internal server error.");
  }
});


export default router;
