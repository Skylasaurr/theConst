const API_BASE = (import.meta.env.VITE_API_URL || "http://localhost:3001/api").replace(/\/$/, "");

// Two ways to stay signed in, chosen by the server (AUTH_MODE):
//  - cookie: the API sets an httpOnly cookie that JavaScript cannot read. We only remember a harmless
//    "signed in" hint so we know whether to ask the API who we are.
//  - token:  the API returns a token that we keep here and send as a Bearer header.
const TOKEN_KEY = "impig_access_token";
const SESSION_HINT_KEY = "impig_session";

const getToken = () => localStorage.getItem(TOKEN_KEY);
export const hasSession = () => localStorage.getItem(SESSION_HINT_KEY) === "1" || !!getToken();
const markSignedIn = (token) => {
  localStorage.setItem(SESSION_HINT_KEY, "1");
  if (token) localStorage.setItem(TOKEN_KEY, token);
};
export const clearSession = () => {
  localStorage.removeItem(SESSION_HINT_KEY);
  localStorage.removeItem(TOKEN_KEY);
};

export async function api(path, options = {}) {
  const { authToken, ...requestOptions } = options;
  const headers = new Headers(requestOptions.headers || {});
  const token = authToken === undefined ? getToken() : authToken;
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (requestOptions.body && !(requestOptions.body instanceof FormData)) headers.set("Content-Type", "application/json");
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...requestOptions,
      credentials: "include",
      headers,
      body: requestOptions.body && !(requestOptions.body instanceof FormData) ? JSON.stringify(requestOptions.body) : requestOptions.body,
    });
  } catch {
    throw new Error("Cannot connect to the IMPIG API. Check the backend service and API URL.");
  }
  let result = null;
  if (response.status !== 204) {
    const body = await response.text();
    if (body) {
      try {
        result = JSON.parse(body);
      } catch {
        if (response.ok) throw new Error("The API returned an invalid response.");
      }
    }
  }
  if (!response.ok) {
    if (response.status === 401) clearSession();
    throw new Error(result?.error || `Request failed (${response.status}).`);
  }
  return result;
}

export async function login(username, password) {
  const result = await api("/auth/login", { method: "POST", body: { username, password } });
  markSignedIn(result.token);
  return result.user;
}

export async function logout() {
  try {
    await api("/auth/logout", { method: "POST" });
  } catch {
    // Signing out locally must work even if the API is unreachable.
  }
  clearSession();
}

export async function currentUser() {
  return api("/auth/me");
}
