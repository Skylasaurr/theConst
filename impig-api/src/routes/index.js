import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import kiosk from "./kiosk.js";
import events from "./events.js";
import bootstrap from "./bootstrap.js";
import products from "./products.js";
import employees from "./employees.js";
import attendance from "./attendance.js";
import requests from "./requests.js";
import cashFlow from "./cashFlow.js";
import sales from "./sales.js";

const router = Router();

// Public: the attendance kiosk authenticates with its own short-lived kiosk token.
router.use(kiosk);

// Everything below requires a signed-in user.
router.use(requireAuth);
router.use(events);
router.use(bootstrap);
router.use(products);
router.use(employees);
router.use(attendance);
router.use(requests);
router.use(cashFlow);
router.use(sales);

export default router;
