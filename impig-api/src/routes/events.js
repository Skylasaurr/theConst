import { Router } from "express";
import { streamDataUpdates } from "../lib/liveUpdates.js";

const router = Router();

router.get("/events", (req, res) => streamDataUpdates(req, res));

export default router;
