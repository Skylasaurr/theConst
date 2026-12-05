const API_BASE = (import.meta.env.VITE_API_URL || "http://localhost:3001/api").replace(/\/$/, "");
const TOKEN_KEY = "impig_access_token";

export const getToken = () => localStorage.getItem(TOKEN_KEY);
const setToken = (token) => localStorage.setItem(TOKEN_KEY, token);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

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
    if (response.status === 401) clearToken();
    throw new Error(result?.error || `Request failed (${response.status}).`);
  }
  return result;
}

export async function login(username, password) {
  const result = await api("/auth/login", { method: "POST", body: { username, password } });
  setToken(result.token);
  return result.user;
}

export async function currentUser() {
  return api("/auth/me");
}
