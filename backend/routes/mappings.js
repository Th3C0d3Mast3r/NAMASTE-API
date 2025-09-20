import dotenv from "dotenv";
import express from "express";
import multer from "multer";
import ExcelJS from "exceljs";
import axios from "axios";
import qs from "qs";
import NamasteCode from "../models/NamasteCode.js";

const router = express.Router();
const upload = multer({dest:"uploads/"});

// ==== WHO OAuth Token Caching ====
let cachedToken = null;
let tokenExpiry = null;

async function getWhoToken() {
  if(cachedToken && tokenExpiry && Date.now() < tokenExpiry){
    return cachedToken;
  }

  const data = qs.stringify({
    grant_type: "client_credentials",
    client_id: process.env.WHO_CLIENT_ID,
    client_secret: process.env.WHO_CLIENT_SECRET
  });

  try {
    const resp = await axios.post(
      "https://icd.who.int/icdapi/oauth/token",
      data,
      { headers: { "Content-Type": "application/x-www-form-urlencoded" } }
    );

    cachedToken = resp.data.access_token;
    tokenExpiry = Date.now() + (resp.data.expires_in - 60)*1000;
    return cachedToken;
  } catch(err){
    console.error("Error getting WHO token:", err.response?.status, err.response?.data || err.message);
    throw new Error("Cannot get WHO API token");
  }
}

// ==== GET /mappings ====
router.get("/", async (req,res)=>{
  const all = await NamasteCode.find();
  res.render("mappings",{data:all});
});

// ==== POST /mappings/search ====
router.post("/search", async (req,res)=>{
  const {namasteCode} = req.body;
  const result = await NamasteCode.findOne({NAMC_CODE: namasteCode});
  res.render("mappings",{data: result ? [result] : []});
});

// ==== POST /mappings/upload ====
router.post("/upload", upload.single("file"), async (req,res)=>{
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(req.file.path);
  const sheet = workbook.worksheets[0];
  const system = req.body.system || "Unknown";
  let inserted = [];

  sheet.eachRow({includeEmpty:false}, (row, idx)=>{
    if(idx === 1) return; // skip header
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
});

// ==== GET /icd-search-chunks/:namasteId ====
// 5️⃣ GET /mappings/icd-search-chunks/:id -> split & map to ICD-11
router.get("/icd-search-chunks/:id", async (req,res)=>{
  const namaste = await NamasteCode.findById(req.params.id);
  if(!namaste) return res.status(404).json({error:"Namaste code not found"});

  // Split Short_definition into chunks by comma, semicolon, period
  const chunks = namaste.Short_definition
                  .split(/[,;.]/)
                  .map(c=>c.trim())
                  .filter(c=>c.length>0);

  // Function to get WHO token
  async function getWhoToken(){
    try{
      const params = new URLSearchParams();
      params.append("grant_type","client_credentials");
      params.append("client_id", process.env.WHO_CLIENT_ID);
      params.append("client_secret", process.env.WHO_CLIENT_SECRET);

      const tokenResp = await axios.post("https://icd.who.int/icdapi/oauth/token", params, {
        headers: {"Content-Type": "application/x-www-form-urlencoded"}
      });

      return tokenResp.data.access_token;
    }catch(err){
      console.error("Error getting WHO token:", err.response?.data || err.message);
      return null;
    }
  }

  const token = await getWhoToken();
  if(!token) return res.status(500).json({error:"Cannot get WHO API token"});

  const results = [];

  for(let chunk of chunks){
    try{
      const r = await axios.get(`https://id.who.int/icd/release/11/2025-01/mms/search?q=${encodeURIComponent(chunk)}`, {
        headers: {Authorization: `Bearer ${token}`, Accept:"application/json"}
      });

      if(r.data?.destinationEntities?.length > 0){
        results.push({
          chunk,
          matches: r.data.destinationEntities.map(e=>({
            code: e.code,
            title: e.title,
            description: e.definition
          }))
        });
      }
    }catch(err){
      console.error("ICD-11 fetch error for chunk:", chunk, err.response?.data || err.message);
    }
  }

  res.json({namaste: namaste.NAMC_CODE, chunks: results});
});


export default router;
