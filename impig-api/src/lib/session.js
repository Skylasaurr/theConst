import jwt from "jsonwebtoken";

export const SESSION_COOKIE = "impig_session";
const SESSION_HOURS = 8;

export const authMode = () => (process.env.AUTH_MODE === "token" ? "token" : "cookie");

export const allowedOrigins = () =>
  (process.env.CLIENT_ORIGIN ?? "").split(",").map((s) => s.trim()).filter(Boolean);

const sameSite = () => {
  const value = String(process.env.COOKIE_SAMESITE ?? "lax").toLowerCase();
  return ["lax", "strict", "none"].includes(value) ? value : "lax";
};

const cookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production" || sameSite() === "none",
  sameSite: sameSite(),
  path: "/api",
});

export const signSession = (user) =>
  jwt.sign(
    { userId: user.userId, employeeId: user.employeeId, name: user.name, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: `${SESSION_HOURS}h` },
  );

export const setSessionCookie = (res, token) =>
  res.cookie(SESSION_COOKIE, token, { ...cookieOptions(), maxAge: SESSION_HOURS * 3600 * 1000 });

export const clearSessionCookie = (res) => res.clearCookie(SESSION_COOKIE, cookieOptions());


export function readCookie(req, name) {
  for (const part of String(req.headers.cookie ?? "").split(";")) {
    const index = part.indexOf("=");
    if (index > 0 && part.slice(0, index).trim() === name) {
      try { return decodeURIComponent(part.slice(index + 1).trim()); } catch { return null; }
    }
  }
  return null;
}
