import { Router } from "express";
import bcrypt from "bcryptjs";
import { pool, withTransaction } from "../db.js";
import { HttpError, route } from "../errors.js";
import { owner } from "../middleware/roles.js";
import { dateOnly, positiveInt, text } from "../lib/validators.js";
import { EMPLOYEE_SELECT, employeeShape } from "../lib/shapes.js";

const router = Router();

router.post(
  "/employees",
  owner,
  route(async (req, res) => {
    const b = req.body;
    const first = text(b.first, "First name", 45),
      last = text(b.last, "Last name", 45);
    const accountRoles = {
      owner: "Administrator",
      cashier: "Cashier",
      inventory: "Inventory Staff",
    };
    const fixedPositions = {
      owner: "Administrator",
      cashier: "Cashier",
      inventory: "Inventory staff",
    };
    const pos = text(fixedPositions[b.role] ?? b.pos, "Position", 45);
    if (
      b.role === "staff" &&
      ["administrator", "cashier", "inventory staff", "inventory"].includes(
        pos.toLowerCase(),
      )
    )
      throw new HttpError(400, "Select a regular staff position.");
    if (b.hired) {
      const hired = dateOnly(b.hired);
      const today = await pool.query(
        "SELECT DATE_FORMAT(CURRENT_DATE(),'%Y-%m-%d') AS today",
      );
      if (hired > String(today[0][0].today).slice(0, 10))
        throw new HttpError(400, "Date hired cannot be in the future.");
    }
    const [[position]] = await pool.query(
      "SELECT position_id FROM `position` WHERE position_name=?",
      [pos],
    );
    if (!position) throw new HttpError(400, "Choose an existing position.");
    const accountRole = accountRoles[b.role];
    let roleId = null,
      passwordHash = null,
      username = null;
    if (accountRole) {
      username = text(b.username, "Username", 45);
      if (String(b.password ?? "").length < 8)
        throw new HttpError(
          400,
          "Account password must contain at least 8 characters.",
        );
      const [[duplicate]] = await pool.query(
        "SELECT user_id FROM users WHERE user_name=?",
        [username],
      );
      if (duplicate) throw new HttpError(409, "Username is already in use.");
      const [[role]] = await pool.query(
        "SELECT role_id FROM user_role WHERE role_name=?",
        [accountRole],
      );
      if (!role) throw new HttpError(400, "Account role is not configured.");
      roleId = role.role_id;
      passwordHash = await bcrypt.hash(b.password, 10);
    }
    if (!accountRole && b.role !== "staff")
      throw new HttpError(400, "Employee role is invalid.");
    const employee = await withTransaction(async (conn) => {
      const [r] = await conn.query(
        "INSERT INTO employee_info (first_name,middle_name,last_name,position_id,address,birthdate,contact_number,email_address,date_hired,employment_status) VALUES (?,?,?,?,?,?,?,?,?,'Active')",
        [
          first,
          String(b.middle ?? "").slice(0, 45) || null,
          last,
          position.position_id,
          String(b.address ?? "").slice(0, 100) || null,
          b.birthdate || null,
          String(b.contact ?? "").slice(0, 20) || null,
          String(b.email ?? "").slice(0, 100) || null,
          b.hired || null,
        ],
      );
      if (accountRole)
        await conn.query(
          "INSERT INTO users (employee_id,user_name,password_hash,role_id) VALUES (?,?,?,?)",
          [r.insertId, username, passwordHash, roleId],
        );
      const [[e]] = await conn.query(
        `${EMPLOYEE_SELECT} WHERE e.employee_id=?`,
        [r.insertId],
      );
      return employeeShape(e);
    });
    res.status(201).json(employee);
  }),
);
router.patch(
  "/employees/:id",
  owner,
  route(async (req, res) => {
    const id = positiveInt(req.params.id, "Employee ID"),
      b = req.body;
    if (b.hired) {
      const hired = dateOnly(b.hired);
      const [[today]] = await pool.query(
        "SELECT DATE_FORMAT(CURRENT_DATE(),'%Y-%m-%d') AS today",
      );
      if (hired > String(today.today).slice(0, 10))
        throw new HttpError(400, "Date hired cannot be in the future.");
    }
    const [[current]] = await pool.query(
      "SELECT * FROM employee_info WHERE employee_id=? AND employment_status='Active'",
      [id],
    );
    if (!current) throw new HttpError(404, "Employee not found.");
    const fields = {
      first_name: "first",
      middle_name: "middle",
      last_name: "last",
      contact_number: "contact",
      email_address: "email",
      birthdate: "birthdate",
      date_hired: "hired",
      address: "address",
    };
    const next = { ...current };
    for (const [column, key] of Object.entries(fields))
      if (b[key] !== undefined) next[column] = b[key] || null;
    if (b.pos !== undefined) {
      const [[p]] = await pool.query(
        "SELECT position_id FROM `position` WHERE position_name=?",
        [text(b.pos, "Position", 45)],
      );
      if (!p) throw new HttpError(400, "Choose an existing position.");
      next.position_id = p.position_id;
    }
    let accountChange = null;
    const deactivateAccount = b.role === "staff";
    if (b.username !== undefined || b.password) {
      const accountRoles = {
          owner: "Administrator",
          cashier: "Cashier",
          inventory: "Inventory Staff",
        },
        accountRole = accountRoles[b.role];
      if (!accountRole)
        throw new HttpError(
          400,
          "An account cannot be changed to a non-login role.",
        );
      const username = text(b.username, "Username", 45);
      const [[duplicate]] = await pool.query(
        "SELECT user_id FROM users WHERE user_name=? AND employee_id<>?",
        [username, id],
      );
      if (duplicate) throw new HttpError(409, "Username is already in use.");
      const [[role]] = await pool.query(
        "SELECT role_id FROM user_role WHERE role_name=?",
        [accountRole],
      );
      if (!role) throw new HttpError(400, "Account role is not configured.");
      const [[existingUser]] = await pool.query(
        "SELECT user_id FROM users WHERE employee_id=?",
        [id],
      );
      if (b.password && String(b.password).length < 8)
        throw new HttpError(
          400,
          "Account password must contain at least 8 characters.",
        );
      if (!existingUser && !b.password)
        throw new HttpError(
          400,
          "A password is required when creating an account.",
        );
      accountChange = {
        username,
        roleId: role.role_id,
        existing: !!existingUser,
        hash: b.password ? await bcrypt.hash(b.password, 10) : null,
      };
    }
    const employee = await withTransaction(async (conn) => {
      await conn.query(
        "UPDATE employee_info SET first_name=?,middle_name=?,last_name=?,position_id=?,address=?,birthdate=?,contact_number=?,email_address=?,date_hired=? WHERE employee_id=?",
        [
          next.first_name,
          next.middle_name,
          next.last_name,
          next.position_id,
          next.address,
          next.birthdate,
          next.contact_number,
          next.email_address,
          next.date_hired,
          id,
        ],
      );
      if (accountChange) {
        if (accountChange.existing)
          await conn.query(
            `UPDATE users SET user_name=?,role_id=?,account_status='Active'${accountChange.hash ? ",password_hash=?" : ""} WHERE employee_id=?`,
            accountChange.hash
              ? [
                  accountChange.username,
                  accountChange.roleId,
                  accountChange.hash,
                  id,
                ]
              : [accountChange.username, accountChange.roleId, id],
          );
        else
          await conn.query(
            "INSERT INTO users (employee_id,user_name,password_hash,role_id) VALUES (?,?,?,?)",
            [
              id,
              accountChange.username,
              accountChange.hash,
              accountChange.roleId,
            ],
          );
      }
      if (deactivateAccount)
        await conn.query(
          "UPDATE users SET account_status='Inactive' WHERE employee_id=?",
          [id],
        );
      const [[e]] = await conn.query(
        `${EMPLOYEE_SELECT} WHERE e.employee_id=?`,
        [id],
      );
      return employeeShape(e);
    });
    res.json(employee);
  }),
);
router.delete(
  "/employees/:id",
  owner,
  route(async (req, res) => {
    const id = positiveInt(req.params.id, "Employee ID");
    await withTransaction(async (conn) => {
      const [[target]] = await conn.query(
        "SELECT r.role_name FROM employee_info e JOIN users u ON u.employee_id=e.employee_id JOIN user_role r ON r.role_id=u.role_id WHERE e.employee_id=?",
        [id],
      );
      if (target?.role_name === "Administrator")
        throw new HttpError(
          403,
          "The primary Administrator account cannot be deleted.",
        );
      const [r] = await conn.query(
        "UPDATE employee_info SET employment_status='Inactive' WHERE employee_id=? AND employment_status='Active'",
        [id],
      );
      if (!r.affectedRows) throw new HttpError(404, "Employee not found.");
      await conn.query(
        "UPDATE users SET account_status='Inactive' WHERE employee_id=?",
        [id],
      );
    });
    res.json({ ok: true });
  }),
);

export default router;
