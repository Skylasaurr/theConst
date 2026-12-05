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

const waitForReconnect = (signal, delay) =>
  new Promise((resolve) => {
    if (signal.aborted) {
      resolve();
      return;
    }

    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    const timer = setTimeout(finish, delay);
    signal.addEventListener("abort", finish, { once: true });
  });

export async function subscribeToLiveUpdates(onUpdate, signal) {
  let reconnectDelay = 1000;

  while (!signal.aborted) {
    try {
      const headers = new Headers({ Accept: "text/event-stream" });
      const token = getToken();
      if (token) headers.set("Authorization", `Bearer ${token}`);

      const response = await fetch(`${API_BASE}/events`, {
        credentials: "include",
        headers,
        signal,
      });
      if (response.status === 401) {
        clearSession();
        window.dispatchEvent(new Event("impig:session-expired"));
        return;
      }
      if (!response.ok || !response.body) {
        throw new Error(`Live update connection failed (${response.status}).`);
      }

      reconnectDelay = 1000;
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (!signal.aborted) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split(/\r?\n\r?\n/);
        buffer = frames.pop() ?? "";
        for (const frame of frames) {
          if (frame.split(/\r?\n/).some((line) => line === "event: ready" || line === "event: update")) {
            onUpdate();
          }
        }
      }
    } catch (error) {
      if (signal.aborted || error.name === "AbortError") return;
      console.warn("Live update connection lost; reconnecting.", error);
    }

    if (!signal.aborted) {
      await waitForReconnect(signal, reconnectDelay);
      reconnectDelay = Math.min(reconnectDelay * 2, 30_000);
    }
  }
}
