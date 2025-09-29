import mongoose from "mongoose";

const icdCodeSchema = new mongoose.Schema({
  CodeType: { type: String, required: true },
  Code: { type: String, required: true, unique: true },
  Title: { type: String, required: true },
  timestamp: { type: Date, default: Date.now }
});

export default mongoose.model("ICDCode", icdCodeSchema);