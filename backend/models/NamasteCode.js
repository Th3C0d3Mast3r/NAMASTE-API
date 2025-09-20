// models/NamasteCode.js
import mongoose from "mongoose";

const namasteCodeSchema=new mongoose.Schema({
  system:{type:String,required:true}, // Ayurveda, Siddha, etc.
  NAMC_ID:{type:String,required:true},
  NAMC_CODE:{type:String,required:true},
  
  // Common
  NAMC_TERM:{type:String},
  Short_definition:{type:String},
  Long_definition:{type:String},
  Reference:{type:String},

  // Siddha specific
  Tamil_term:{type:String},

  // Ayurveda specific
  NAMC_term_diacritical:{type:String},
  NAMC_term_DEVANAGARI:{type:String},
  Ontology_branches:{type:String},
  Name_English:{type:String},
  Name_English_Under_Index:{type:String},
  Primary_Index_Related:{type:String}
},
{timestamps:true});

export default mongoose.model("NamasteCode",namasteCodeSchema);