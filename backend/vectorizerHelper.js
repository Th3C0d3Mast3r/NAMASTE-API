import mongoose from "mongoose";
import NamasteCode from "./models/NamasteCode.js";
import ICDCode from "./models/ICDCode.js";
import embedText from "./utils/embedding.js"; // your embed function
import { pushVectorToQdrant } from "./utils/pushVector.js";
import {v4 as uuidv4} from "uuid"

// MongoDB connect
mongoose.connect("mongodb://127.0.0.1:27017/namasteDB", {
  useNewUrlParser: true,
  useUnifiedTopology: true
}).then(()=>console.log("✅ MongoDB connected"))
.catch(err=>console.error(err));


export async function processNamasteBatch(skip = 0, batchSize = 10) {
  const docs = await NamasteCode.find().skip(skip).limit(batchSize);
  if (docs.length === 0) return false; // done

  for (const doc of docs) {
    const vector = await embedText(doc.Short_definition || "");
    // console.log(vector.length);
    const tempuuid = uuidv4()
    await pushVectorToQdrant("namaste_vectors", tempuuid, vector, {
      codeType: doc.system,
      code: doc.NAMC_CODE,
      title: doc.NAMC_TERM,
      def: doc.Short_definition
    });
  }
  return true; // processed
}

export async function processICDBatch(skip = 0, batchSize = 10) {
  const docs = await ICDCode.find().skip(skip).limit(batchSize);
  if (docs.length === 0) return false; // done

  for (const doc of docs) {
    const vector = await embedText(doc.Title || "");
    // console.log(vector.length);
    const tempuuid = uuidv4()
    await pushVectorToQdrant("icd_vectors", tempuuid, vector, {
      codeType: doc.CodeType,
      code: doc.Code,
      title: doc.Title,
    });
  }
  return true; // processed
}
