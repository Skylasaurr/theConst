import express from "express";
import cors from "cors";
import helmet from "helmet";
import "dotenv/config";
import { HttpError, route } from "./errors.js";
import { pool } from "./db.js";
import auth from "./routes/auth.js";
import operations from "./routes/operations.js";
import productImport from "./routes/productImport.js";

const app = express();
app.set("trust proxy", 1);
app.use(helmet());
const origins = (process.env.CLIENT_ORIGIN ?? "").split(",").map((s) => s.trim()).filter(Boolean);
app.use(cors({ origin: origins.length ? origins : false }));
app.use(express.json());

app.get(
  "/api/health",
  route(async (req, res) => {
    await pool.query("SELECT 1");
    res.json({ ok: true, database: "connected" });
  }),
);
app.use("/api/auth", auth);
app.use("/api", operations);
app.use("/api/products/import", productImport);

app.use((err, req, res, next) => {
  if (err instanceof HttpError)
    return res.status(err.status).json({ error: err.message, ...(err.details ? { details: err.details } : {}) });
  if (err.code === "ER_DUP_ENTRY")
    return res.status(409).json({ error: "A conflicting record already exists." });
  if (err.code === "ER_ROW_IS_REFERENCED_2" || err.code === "ER_NO_REFERENCED_ROW_2")
    return res.status(409).json({ error: "This record is referenced by other data and cannot be changed." });
  console.error(err);
  res.status(500).json({ error: "Something went wrong on the server." });
});

app.listen(process.env.PORT, () =>
  console.log("API running on port", process.env.PORT),
);
