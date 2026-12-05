import { requireRole } from "./auth.js";

export const owner = requireRole("owner");
export const inventory = requireRole("owner", "inventory");
export const sellers = requireRole("owner", "cashier");
