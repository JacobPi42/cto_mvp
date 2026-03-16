const ACCESS_KEY = "auth_access";
const REFRESH_KEY = "auth_refresh";

export function getAccessToken(): string | null {
  return localStorage.getItem(ACCESS_KEY);
}

export function getRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_KEY);
}

export function setTokens(tokens: { access: string; refresh: string }) {
  localStorage.setItem(ACCESS_KEY, tokens.access);
  localStorage.setItem(REFRESH_KEY, tokens.refresh);
}

export function clearTokens() {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

export async function login(username: string, password: string) {
  const res = await fetch("/api/auth/token/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username, password }),
  });

  if (!res.ok) {
    if (res.status === 401) {
      throw new Error("Invalid username or password.");
    }
    throw new Error("Login failed. Please try again.");
  }

  const data = (await res.json()) as { access: string; refresh: string };
  if (!data.access || !data.refresh) throw new Error("Login failed: missing tokens");
  setTokens({ access: data.access, refresh: data.refresh });
}

export async function refreshAccessToken() {
  const refresh = getRefreshToken();
  if (!refresh) throw new Error("No refresh token");

  const res = await fetch("/api/auth/token/refresh/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ refresh }),
  });

  if (!res.ok) throw new Error(`Token refresh failed (${res.status})`);
  const data = (await res.json()) as { access: string; refresh?: string };
  if (!data.access) throw new Error("Token refresh failed: missing access token");
  localStorage.setItem(ACCESS_KEY, data.access);
  if (data.refresh) localStorage.setItem(REFRESH_KEY, data.refresh);
}

export async function authFetch(input: RequestInfo | URL, init: RequestInit = {}) {
  const access = getAccessToken();
  const headers = new Headers(init.headers);
  if (access) headers.set("authorization", `Bearer ${access}`);

  const attempt = async () => fetch(input, { ...init, headers });

  let res = await attempt();
  if (res.status !== 401) return res;

  try {
    await refreshAccessToken();
  } catch {
    clearTokens();
    return res;
  }

  const retryHeaders = new Headers(init.headers);
  const access2 = getAccessToken();
  if (access2) retryHeaders.set("authorization", `Bearer ${access2}`);
  res = await fetch(input, { ...init, headers: retryHeaders });
  return res;
}
