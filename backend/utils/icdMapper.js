import axios from "axios";
import https from "https";

const httpsAgent = new https.Agent({ rejectUnauthorized: false });

export async function getICD11Mappings(shortDef) {
  if (!shortDef) return ["No definition provided"];

  // 1️⃣ Get OAuth token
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
    return ["❌ Cannot get WHO API token"];
  }

  // 2️⃣ Search ICD-11
  try {
    const chunks = shortDef.split(/[\s,.-]+/).filter(c => c.length > 2);
    const results = [];

    for (const chunk of chunks) {
      const response = await axios.get(
        `https://id.who.int/icd/release/11/2025-01/mms/search?q=${encodeURIComponent(chunk)}`,
        {
          headers: {
            "Authorization": `BEARER ${token}`,
            "API-Version": "v2",
            "Accept-Language": "en",
            "Accept": "application/json"
          },
          httpsAgent
        }
      );

      if (response.data?.destinationEntities?.length > 0) {
        const matches = response.data.destinationEntities.map(e => `${e.code} ${e.title}`);
        results.push(...matches);
      }
    }

    if (results.length === 0) return ["⚠ No direct ICD-11 match"];
    return results;

  } catch (err) {
    console.error("ICD-11 API error:", err.message);
    return ["❌ Error fetching ICD-11"];
  }
}
