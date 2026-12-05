import express from "express";
import cors from "cors";
import helmet from "helmet";
import { HttpError, route } from "./errors.js";
import { pool } from "./db.js";
import { publishDataUpdate } from "./lib/liveUpdates.js";
import { allowedOrigins } from "./lib/session.js";
import auth from "./routes/auth.js";
import api from "./routes/index.js";
import productImport from "./routes/productImport.js";

export function createApp() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(helmet());
  const origins = allowedOrigins();
  app.use(cors({ origin: origins.length ? origins : false, credentials: true }));
  app.use(express.json());

  app.get(
    "/api/health",
    route(async (req, res) => {
      await pool.query("SELECT 1");
      res.json({ ok: true, database: "connected" });
    }),
  );
  app.use("/api/auth", auth);
  app.use("/api", (req, res, next) => {
    const mutatingMethod = ["POST", "PUT", "PATCH", "DELETE"].includes(req.method);
    const noDataChange = ["/attendance/kiosk/session", "/products/import/preview"].includes(req.path);
    if (!mutatingMethod || noDataChange) return next();

    res.once("finish", () => {
      if (res.statusCode >= 200 && res.statusCode < 300) publishDataUpdate();
    });
    next();
  });
  app.use("/api", api);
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

  return app;
}
