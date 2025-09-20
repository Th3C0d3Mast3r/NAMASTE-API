import dotenv from "dotenv";
dotenv.config();
import express from "express";
import mongoose from "mongoose";
import mappingsRouter from "./routes/mappings.js";

const app = express();
const PORT = process.env.PORT || 5000;

// MongoDB connect
mongoose.connect("mongodb://127.0.0.1:27017/namasteDB", {
  useNewUrlParser: true,
  useUnifiedTopology: true
}).then(()=>console.log("✅ MongoDB connected"))
.catch(err=>console.error(err));

app.set("view engine","ejs");
app.use(express.urlencoded({extended:true}));
app.use(express.json());

// All mappings routes under /mappings
app.use("/mappings", mappingsRouter);

// Home route
app.get("/", (req,res)=> res.send("Server running 🚀"));

app.listen(PORT, ()=>console.log(`Server running on port ${PORT}`));
