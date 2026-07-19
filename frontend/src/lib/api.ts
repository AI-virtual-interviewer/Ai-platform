import { getAccessToken, setAccessToken } from "./auth";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

/**
 * Obtain a fresh access token using the httpOnly refreshToken cookie.
 * Returns the new token, or null if the cookie is missing/expired/revoked.
 */
export async function refreshAccessToken(): Promise<string | null> {
  try {
    const res = await fetch(`${API_URL}/api/v1/auth/refresh`, {
      method: "POST",
      credentials: "include",
    });
    if (!res.ok) return null;
    const data = await res.json();
    setAccessToken(data.accessToken);
    return data.accessToken as string;
  } catch {
    return null;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getAccessToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${API_URL}${path}`, { ...options, headers, credentials: "include" });

  if (res.status === 401) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      headers["Authorization"] = `Bearer ${newToken}`;
      const retryRes = await fetch(`${API_URL}${path}`, { ...options, headers, credentials: "include" });
      if (retryRes.ok) return retryRes.json();
      const err = await retryRes.json().catch(() => ({ error: "Request failed" }));
      throw new Error(err.error || `HTTP ${retryRes.status}`);
    }
    setAccessToken(null);
    if (typeof window !== "undefined") window.location.href = "/login";
    throw new Error("Session expired");
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Request failed" }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }

  return res.json();
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "POST", body: JSON.stringify(body ?? {}) }),
  patch: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "PATCH", body: body ? JSON.stringify(body) : undefined }),
  delete: <T>(path: string) => request<T>(path, { method: "DELETE" }),
};

// Auth
export const login = (email: string, password: string) =>
  api.post<{ user: any; accessToken: string }>("/api/v1/auth/login", { email, password });

export const register = (email: string, password: string, fullName: string) =>
  api.post<{ user: any; accessToken: string }>("/api/v1/auth/register", { email, password, fullName });

export const getMe = () => api.get<{ user: any }>("/api/v1/auth/me");
export const logoutApi = () => api.post<{ ok: boolean }>("/api/v1/auth/logout");
export const deleteAccount = () => api.delete<{ ok: boolean }>("/api/v1/auth/account");

// Templates
export const getTemplates = () => api.get<{ templates: any[] }>("/api/v1/templates");
export const getTemplate = (id: string) => api.get<{ template: any }>(`/api/v1/templates/${id}`);

// Sessions
export const createSession = (templateId: string, language: string = "en") =>
  api.post<{ session: any; livekitToken: string }>("/api/v1/sessions", { templateId, language });
export const getSessions = () => api.get<{ sessions: any[] }>("/api/v1/sessions");
export const getSession = (id: string) =>
  api.get<{ session: any; evaluation: any; template: any }>(`/api/v1/sessions/${id}`);
export const joinSession = (id: string) =>
  api.post<{ livekitToken: string; roomName: string }>(`/api/v1/sessions/${id}/join`);
export const endSession = (id: string) => api.post<{ session: any }>(`/api/v1/sessions/${id}/end`);
export const getTranscript = (id: string) =>
  api.get<{ transcript: any[] }>(`/api/v1/sessions/${id}/transcript`);
export const getEvaluation = (id: string) =>
  api.get<{ evaluation: any }>(`/api/v1/sessions/${id}/evaluation`);
export const getRecording = (id: string) =>
  api.get<{ url: string }>(`/api/v1/sessions/${id}/recording`);
export const deleteSession = (id: string) =>
  api.delete<{ ok: boolean }>(`/api/v1/sessions/${id}`);
