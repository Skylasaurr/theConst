import jwt from "jsonwebtoken";
import { HttpError } from "../errors.js";
import { pool } from "../db.js";
import { SESSION_COOKIE, allowedOrigins, readCookie } from "../lib/session.js";

export const ROLE_KEYS = {
  Administrator: "owner",
  Cashier: "cashier",
  "Inventory Staff": "inventory",
};

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Finds the session token: Bearer header first, otherwise the httpOnly cookie. */
function credentialsFrom(req) {
  const [scheme, bearer] = (req.headers.authorization ?? "").split(/\s+/, 2);
  if (scheme?.toLowerCase() === "bearer" && bearer) return { token: bearer, viaCookie: false };
  const cookie = readCookie(req, SESSION_COOKIE);
  return cookie ? { token: cookie, viaCookie: true } : null;
}

export async function requireAuth(req, res, next) {
  const credentials = credentialsFrom(req);
  if (!credentials) return next(new HttpError(401, "Please log in again."));

  // Cookies are sent automatically by browsers, so state-changing requests must come from our own site (CSRF defence).
  if (credentials.viaCookie && !SAFE_METHODS.has(req.method) && !allowedOrigins().includes(req.headers.origin ?? ""))
    return next(new HttpError(403, "Request origin is not allowed."));

  try {
    req.user = jwt.verify(credentials.token, process.env.JWT_SECRET);
  } catch {
    return next(new HttpError(401, "Please log in again."));
  }
  try {
    if (!req.user || typeof req.user !== "object" || !req.user.userId)
      throw new HttpError(401, "Please log in again.");
    const [[account]] = await pool.query(
      "SELECT u.account_status,r.role_name FROM users u JOIN user_role r ON r.role_id=u.role_id WHERE u.user_id = ?",
      [req.user.userId],
    );
    if (
      !account ||
      account.account_status !== "Active" ||
      ROLE_KEYS[account.role_name] !== req.user.role
    )
      throw new HttpError(401, "Please log in again.");
    next();
  } catch (error) {
    next(error);
  }
}

export function requireKioskAuth(req, res, next) {
  const header = req.headers.authorization ?? "";
  const [scheme, token] = header.split(/\s+/, 2);
  if (scheme?.toLowerCase() !== "bearer" || !token)
    return next(new HttpError(401, "Kiosk session expired. Unlock the kiosk again."));

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (!payload || typeof payload !== "object" || payload.scope !== "attendance_kiosk")
      throw new HttpError(401, "Kiosk session expired. Unlock the kiosk again.");
  } catch {
    return next(new HttpError(401, "Kiosk session expired. Unlock the kiosk again."));
  }
  next();
}

export const requireRole =
  (...roles) =>
  (req, res, next) =>
    roles.includes(req.user.role)
      ? next()
      : next(new HttpError(403, "You are not allowed to do this."));
