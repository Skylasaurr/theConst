import jwt from "jsonwebtoken";

// How a signed-in browser proves who it is:
//   cookie (default) - httpOnly cookie the page's JavaScript can never read (safest against XSS).
//   token            - token returned in the login response and sent as a Bearer header.
//                      Needed when the website and API are on different sites (e.g. github.io + onrender.com),
//                      because Safari/iOS blocks cross-site cookies.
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
  // SameSite=None is only accepted by browsers together with Secure.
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

/** Reads one cookie from the Cookie header (no cookie-parser dependency needed). */
export function readCookie(req, name) {
  for (const part of String(req.headers.cookie ?? "").split(";")) {
    const index = part.indexOf("=");
    if (index > 0 && part.slice(0, index).trim() === name) {
      try { return decodeURIComponent(part.slice(index + 1).trim()); } catch { return null; }
    }
  }
  return null;
}
