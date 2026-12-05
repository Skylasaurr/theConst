import { Router } from "express";
import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import { pool } from "../db.js";
import { HttpError, route } from "../errors.js";
import { requireAuth, ROLE_KEYS } from "../middleware/auth.js";
import { authMode, clearSessionCookie, setSessionCookie, signSession } from "../lib/session.js";

const router = Router();

const USER_SQL = [
  "SELECT u.user_id, u.employee_id, u.user_name, u.password_hash, u.account_status,",
  "r.role_name, e.first_name, e.last_name, e.contact_number, p.position_name",
  "FROM users u",
  "JOIN user_role r ON r.role_id = u.role_id",
  "JOIN employee_info e ON e.employee_id = u.employee_id",
  "JOIN `position` p ON p.position_id = e.position_id",
].join(" ");

const publicUser = (row) => ({
  id: `u${row.employee_id}`,
  employeeNo: `E-${String(row.employee_id).padStart(3, "0")}`,
  no: `E-${String(row.employee_id).padStart(3, "0")}`,
  employeeId: row.employee_id,
  userId: row.user_id,
  name: `${row.first_name} ${row.last_name}`,
  pos: row.position_name,
  contact: row.contact_number ?? "",
  role: ROLE_KEYS[row.role_name],
});

const loginLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20 });

router.post(
  "/login",
  loginLimit,
  route(async (req, res) => {
    const body = req.body ?? {};
    const login = String(body.username ?? "").trim();
    const password = String(body.password ?? "");
    const employeeId = login.toUpperCase().startsWith("E-")
      ? Number(login.slice(2))
      : 0;

    const [[row]] = await pool.query(
      USER_SQL + " WHERE u.user_name = ? OR u.employee_id = ? LIMIT 1",
      [login, employeeId],
    );
    const ok =
      row &&
      row.account_status === "Active" &&
      (await bcrypt.compare(password, row.password_hash));
    if (!ok) throw new HttpError(401, "Wrong ID or password.");

    const user = publicUser(row);
    if (!user.role) throw new HttpError(403, "This account does not have an application role.");
    const token = signSession(user);
    if (authMode() === "cookie") {
      setSessionCookie(res, token);
      return res.json({ user });
    }
    res.json({ token, user });
  }),
);

router.post("/logout", (req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

router.get(
  "/me",
  requireAuth,
  route(async (req, res) => {
    const [[row]] = await pool.query(USER_SQL + " WHERE u.user_id = ?", [
      req.user.userId,
    ]);
    if (!row || row.account_status !== "Active")
      throw new HttpError(401, "Please log in again.");
    res.json(publicUser(row));
  }),
);

export default router;
