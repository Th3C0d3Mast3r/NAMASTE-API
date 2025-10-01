// backend/routes/mappings.js
import express from "express";
import multer from "multer";
import ExcelJS from "exceljs";
import axios from "axios";
import https from "https";
import NamasteCode from "../models/NamasteCode.js";
import mongoose from "mongoose";
import csv from "csv-parser";
import fs from "fs";
import path from "path";
import { spawn } from "child_process";

const router = express.Router();
const upload = multer({ dest: "uploads/" }); // temp storage
const httpsAgent = new https.Agent({ rejectUnauthorized: false });

// Helper: clean ICD titles, remove leading dash sequences like "- - - " or "--- "
function sanitizeTitle(title) {
  if (!title) return title;
  return String(title)
    .replace(/^\s*(-\s*){1,}\s*/g, "")
    .trim();
}

// GET /mappings -> show ALL NAMASTE codes from DB
router.get("/", async (req, res) => {
  try {
    const all = await NamasteCode.find({}).sort({ NAMC_CODE: 1 });
    res.render("mappings", { data: all, results: [] });
  } catch (err) {
    console.error("Error loading NAMASTE codes:", err);
    res.render("mappings", { data: [], results: [] });
  }
});

// POST /mappings/search -> search by NAMC_CODE
router.post("/search", async (req, res) => {
  try {
    const { namasteCode } = req.body;
    const result =
      (await NamasteCode.findOne({ NAMC_CODE: namasteCode })) ||
      (await NamasteCode.findOne({
        NAMC_CODE: { $regex: `^${(namasteCode || "").trim()}$`, $options: "i" },
      }));
    res.render("mappings", { data: result ? [result] : [], results: [] });
  } catch (err) {
    console.error("Search error:", err);
    res.render("mappings", { data: [], results: [] });
  }
});

// POST /mappings/upload -> upload Excel & refresh DB
router.post("/upload", upload.single("file"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).send("No Excel file uploaded.");

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(req.file.path);
    const sheet = workbook.worksheets[0];

    const system = (req.body.system || "Unknown").trim();
    const inserted = [];

    sheet.eachRow({ includeEmpty: false }, (row, idx) => {
      if (idx === 1) return; // skip header
      const doc = {
        system,
        NAMC_ID: row.getCell(2).text,
        NAMC_CODE: (row.getCell(3).text || "").trim(),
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
        Primary_Index_Related: row.getCell(10)?.text || null,
      };
      inserted.push(doc);
    });

    await NamasteCode.deleteMany({});
    await NamasteCode.insertMany(inserted);

    // Trigger Python script (optional)
    console.log("⏳ Running ICDscript.py...");
    const py = spawn("python", ["ICDscript.py"], { cwd: process.cwd() });
    py.stdout.on("data", (data) => console.log(`[PYTHON]: ${data}`));
    py.stderr.on("data", (data) => console.error(`[PYTHON ERROR]: ${data}`));
    py.on("close", (code) => {
      if (code === 0) console.log("✅ ICDscript.py finished successfully");
      else console.error(`❌ ICDscript.py exited with code ${code}`);
    });

    res.send("✅ Excel imported, DB refreshed & ICDscript triggered");
  } catch (err) {
    console.error("Excel Upload Error:", err);
    res.status(500).send("Internal server error during Excel upload.");
  } finally {
    if (req.file && req.file.path && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
  }
});

// GET /mappings/icd-all -> fetch ICD-11 codes preview (clean titles)
router.get("/icd-all", async (req, res) => {
  try {
    const db = mongoose.connection.db;
    const icdData = await db
      .collection("icd_codes")
      .find({})
      .limit(10)
      .toArray();

    // Clean titles before returning
    const cleaned = icdData.map((code) => ({
      ...code,
      Title: sanitizeTitle(code.Title),
    }));

    res.json(cleaned);
  } catch (err) {
    console.error("Error fetching ICD-11 codes:", err);
    res.status(500).json({ error: "Failed to fetch ICD-11 codes" });
  }
});

// GET /mappings/icd-search-chunks/:id -> split sentence, fetch ICD-11 matches (clean titles)
router.get("/icd-search-chunks/:id", async (req, res) => {
  try {
    const item = await NamasteCode.findById(req.params.id);
    if (!item) return res.status(404).json({ error: "NAMASTE code not found" });

    const sentence = item.Short_definition || "";
    const chunks = sentence.split(/[\s,.-]+/).filter((c) => c.length > 2);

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
        {
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          httpsAgent,
        }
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
          `https://id.who.int/icd/release/11/2025-01/mms/search?q=${encodeURIComponent(
            chunk
          )}`,
          {
            headers: {
              Authorization: `BEARER ${token}`,
              "API-Version": "v2",
              "Accept-Language": "en",
              Accept: "application/json",
            },
          }
        );

        if (response.data?.destinationEntities?.length > 0) {
          const matches = response.data.destinationEntities.map((e) => ({
            code: e.code || e.theCode,
            title: sanitizeTitle(e.title),
            synonyms: e.matchingPVs?.map((pv) => pv.label) || [],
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

// POST /mappings/upload-csv -> Robust CSV parsing and mapping (clean titles)
router.post("/upload-csv", upload.single("file"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).send("No CSV file uploaded.");

    const filePath = path.resolve(req.file.path);
    const preferredSystem = (req.body.system || "Siddha").trim();

    // Normalize codes (strip BOM, CR, trim)
    const normalizeCode = (val) =>
      String(val || "")
        .replace(/^\uFEFF/, "")
        .replace(/\r/g, "")
        .trim();

    const rawValues = [];
    let hasHeader = false;

    fs.createReadStream(filePath)
      .pipe(csv({ mapHeaders: ({ header }) => String(header || "").trim() }))
      .on("headers", (headers) => {
        hasHeader = headers.includes("NAMC_CODE");
      })
      .on("data", (row) => {
        if (hasHeader) {
          if (row.NAMC_CODE != null) rawValues.push(row.NAMC_CODE);
        } else {
          for (const val of Object.values(row)) {
            rawValues.push(val);
          }
        }
      })
      .on("end", async () => {
        try {
          const normalized = rawValues
            .map(normalizeCode)
            .filter((c) => c.length > 0);
          const uniqueCodes = [...new Set(normalized)];

          console.log("Parsed CSV codes:", uniqueCodes);

          // WHO OAuth token once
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
              {
                headers: {
                  "Content-Type": "application/x-www-form-urlencoded",
                },
                httpsAgent,
              }
            );
            token = tokenResp.data.access_token;
          } catch (err) {
            console.error("Error getting WHO token:", err.message);
            fs.unlinkSync(filePath);
            return res.status(500).json({ error: "Cannot get WHO API token" });
          }

          const results = [];

          for (const code of uniqueCodes) {
            // Try preferred system exact, then case-insensitive code, then any system
            let record =
              (await NamasteCode.findOne({
                NAMC_CODE: code,
                system: { $regex: `^${preferredSystem}$`, $options: "i" },
              })) ||
              (await NamasteCode.findOne({
                NAMC_CODE: { $regex: `^${code}$`, $options: "i" },
                system: { $regex: `^${preferredSystem}$`, $options: "i" },
              })) ||
              (await NamasteCode.findOne({ NAMC_CODE: code })) ||
              (await NamasteCode.findOne({
                NAMC_CODE: { $regex: `^${code}$`, $options: "i" },
              }));

            if (!record || !record.Short_definition) {
              results.push({
                code,
                status: "❌ CODE NOT IN DATABASE",
                mappings: [],
              });
              continue;
            }

            const sentence = record.Short_definition;
            const chunks = sentence
              .split(/[\s,.-]+/)
              .filter((c) => c.length > 2);
            const icdMatches = [];

            for (const chunk of chunks) {
              try {
                const response = await axios.get(
                  `https://id.who.int/icd/release/11/2025-01/mms/search?q=${encodeURIComponent(
                    chunk
                  )}`,
                  {
                    headers: {
                      Authorization: `BEARER ${token}`,
                      "API-Version": "v2",
                      "Accept-Language": "en",
                      Accept: "application/json",
                    },
                  }
                );

                if (response.data?.destinationEntities?.length > 0) {
                  const matches = response.data.destinationEntities.map(
                    (e) => ({
                      code: e.code || e.theCode,
                      title: sanitizeTitle(e.title),
                      synonyms: e.matchingPVs?.map((pv) => pv.label) || [],
                    })
                  );
                  icdMatches.push({ chunk, matches });
                }
              } catch (err) {
                console.log(
                  `ICD-11 fetch error for chunk '${chunk}':`,
                  err.message
                );
              }
            }

            results.push({
              code: record.NAMC_CODE,
              term: record.NAMC_TERM,
              definition: record.Short_definition,
              mappings: icdMatches,
            });
          }

          fs.unlinkSync(filePath);
          res.json({ results });
        } catch (innerErr) {
          console.error("CSV processing error:", innerErr);
          if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
          res.status(500).send("Error processing CSV contents.");
        }
      })
      .on("error", (err) => {
        console.error("CSV Parse Error:", err);
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
        res.status(500).send("Error processing CSV file.");
      });
  } catch (err) {
    console.error("CSV Upload Error:", err);
    res.status(500).send("Internal server error.");
  }
});

export default router;
