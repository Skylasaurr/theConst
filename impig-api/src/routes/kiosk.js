import { Router } from "express";
import { timingSafeEqual } from "node:crypto";
import jwt from "jsonwebtoken";
import rateLimit from "express-rate-limit";
import { pool, withTransaction } from "../db.js";
import { HttpError, route } from "../errors.js";
import { requireKioskAuth } from "../middleware/auth.js";
import { attendanceSessionAt, validateClockIn } from "../services/attendanceValidation.js";
import { displayTime, employeeNo } from "../lib/shapes.js";

// Public attendance kiosk: protected by a short-lived kiosk token, not by a user login.
const router = Router();
const attendanceKioskLimit = rateLimit({ windowMs: 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false });
const kioskPinLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false });

router.post("/attendance/kiosk/session", kioskPinLimit, route(async (req, res) => {
  const expectedPin = process.env.KIOSK_KEY;
  if (!expectedPin || Buffer.byteLength(expectedPin) < 16)
    throw new HttpError(503, "Attendance kiosk access is not securely configured.");

  const expected = Buffer.from(expectedPin);
  const provided = Buffer.from(String(req.body?.pin ?? ""));
  if (expected.length !== provided.length || !timingSafeEqual(expected, provided))
    throw new HttpError(401, "Invalid kiosk access code.");

  const token = jwt.sign({ scope: "attendance_kiosk" }, process.env.JWT_SECRET, { expiresIn: "1h" });
  res.json({ token });
}));

router.get("/attendance/kiosk", requireKioskAuth, attendanceKioskLimit, route(async (req, res) => {
  const [rows] = await pool.query(
    "SELECT e.employee_id,e.first_name,e.middle_name,e.last_name,a.session,a.time_in,a.time_out FROM employee_info e JOIN attendance a ON a.employee_id=e.employee_id AND a.attendance_date=CURRENT_DATE() WHERE e.employment_status='Active' AND a.time_in IS NOT NULL ORDER BY a.time_in DESC,e.first_name,e.last_name",
  );
  const grouped = new Map();
  for (const row of rows) {
    const key = employeeNo(row.employee_id);
    const record = grouped.get(key) ?? {
      employeeNo: key,
      employeeName: [row.first_name, row.middle_name, row.last_name].filter(Boolean).join(" "),
      am: {},
      pm: {},
    };
    record[row.session.toLowerCase()] = { timeIn: displayTime(row.time_in), timeOut: displayTime(row.time_out) };
    grouped.set(key, record);
  }
  res.json([...grouped.values()]);
}));

router.post("/attendance/kiosk", requireKioskAuth, attendanceKioskLimit, route(async (req, res) => {
  const match = /^E-(\d+)$/i.exec(String(req.body?.employeeNo ?? "").trim());
  const employeeId = Number(match?.[1]);
  if (!match || !Number.isSafeInteger(employeeId) || employeeId < 1)
    throw new HttpError(400, "Enter a valid employee ID.");

  const record = await withTransaction(async (conn) => {
    const [[employee]] = await conn.query(
      "SELECT employee_id,first_name,middle_name,last_name FROM employee_info WHERE employee_id=? AND employment_status='Active'",
      [employeeId],
    );
    if (!employee) throw new HttpError(404, "Active employee not found.");

    const [[clock]] = await conn.query("SELECT TIME_FORMAT(CURRENT_TIME(),'%H:%i:%s') AS nowTime");
    const session = attendanceSessionAt(clock.nowTime);
    const [[existing]] = await conn.query(
      "SELECT * FROM attendance WHERE employee_id=? AND attendance_date=CURRENT_DATE() AND session=? FOR UPDATE",
      [employeeId,session],
    );
    if (existing?.time_in && existing.time_out)
      throw new HttpError(409, "Attendance is already completed for today.");

    const [[category]] = await conn.query(
      "SELECT category_id FROM attendance_category WHERE category_name='Present' LIMIT 1",
    );
    if (!category) throw new HttpError(500, "Attendance categories are not configured.");

    const action = existing?.time_in ? "out" : "in";
    if (action === "in" && existing) {
      const timeIn = validateClockIn(session, clock.nowTime);
      if (!timeIn) throw new HttpError(400, `The ${session} shift has ended; a new clock-in is not allowed.`);
      await conn.query(
        "UPDATE attendance SET category_id=?,time_in=? WHERE attendance_id=?",
        [category.category_id, timeIn, existing.attendance_id],
      );
    } else if (action === "in") {
      const timeIn = validateClockIn(session, clock.nowTime);
      if (!timeIn) throw new HttpError(400, `The ${session} shift has ended; a new clock-in is not allowed.`);
      await conn.query(
        "INSERT INTO attendance (employee_id,category_id,attendance_date,session,time_in) VALUES (?,?,CURRENT_DATE(),?,?)",
        [employeeId, category.category_id, session, timeIn],
      );
    } else {
      await conn.query(
        "UPDATE attendance SET time_out=CURRENT_TIME() WHERE employee_id=? AND attendance_date=CURRENT_DATE() AND session=? AND time_out IS NULL",
        [employeeId,session],
      );
    }

    const [[row]] = await conn.query(
      "SELECT time_in,time_out FROM attendance WHERE employee_id=? AND attendance_date=CURRENT_DATE() AND session=?",
      [employeeId,session],
    );
    return {
      action,
      session,
      employeeNo: employeeNo(employee.employee_id),
      employeeName: [employee.first_name, employee.middle_name, employee.last_name]
        .filter(Boolean)
        .join(" "),
      timeIn: displayTime(row.time_in),
      timeOut: displayTime(row.time_out),
    };
  });
  res.json(record);
}));

export default router;
