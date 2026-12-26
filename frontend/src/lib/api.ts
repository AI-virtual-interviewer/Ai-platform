import { getAccessToken, setAccessToken } from "./auth";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

/** Error carrying the HTTP status and parsed response body. */
export class ApiError extends Error {
  status: number;
  body: any;
  constructor(message: string, status: number, body?: any) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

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

/**
 * Endpoints where a 401 means "these credentials are wrong", not "your session
 * expired". The refresh-and-redirect path below must not run for them: a failed
 * login would otherwise trigger a pointless /auth/refresh, then a hard
 * `window.location.href` reload that destroys the form before its error banner
 * can render -- and would surface "Session expired" instead of the server's
 * actual "Invalid credentials".
 *
 * /auth/me and /auth/logout are deliberately NOT here. A 401 from those really
 * does mean the session is gone, so they should still refresh and redirect.
 */
const CREDENTIAL_ENDPOINTS = ["/api/v1/auth/login", "/api/v1/auth/register"];

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getAccessToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${API_URL}${path}`, { ...options, headers, credentials: "include" });

  if (res.status === 401 && !CREDENTIAL_ENDPOINTS.includes(path)) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      headers["Authorization"] = `Bearer ${newToken}`;
      const retryRes = await fetch(`${API_URL}${path}`, { ...options, headers, credentials: "include" });
      if (retryRes.ok) return retryRes.json();
      const err = await retryRes.json().catch(() => ({ error: "Request failed" }));
      throw new ApiError(err.error || `HTTP ${retryRes.status}`, retryRes.status, err);
    }
    setAccessToken(null);
    if (typeof window !== "undefined") window.location.href = "/login";
    throw new ApiError("Session expired", 401);
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Request failed" }));
    throw new ApiError(err.error || `HTTP ${res.status}`, res.status, err);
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

export interface RegisterOptions {
  accountType?: "candidate" | "employer";
  companyName?: string;
  inviteToken?: string;
}

export const register = (email: string, password: string, fullName: string, options: RegisterOptions = {}) =>
  api.post<{ user: any; accessToken: string }>("/api/v1/auth/register", {
    email,
    password,
    fullName,
    ...options,
  });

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

// Jobs (employer)
export const createJob = (title: string, templateId: string, publicUrlSlug: string) =>
  api.post<{ job: any }>("/api/v1/jobs", { title, templateId, publicUrlSlug });
export const getJobs = () => api.get<{ jobs: any[] }>("/api/v1/jobs");
export const getJob = (id: string) =>
  api.get<{ job: any; template: any; counts: { invited: number; completed: number } }>(`/api/v1/jobs/${id}`);
export const updateJob = (id: string, patch: { title?: string; templateId?: string; isActive?: boolean }) =>
  api.patch<{ job: any }>(`/api/v1/jobs/${id}`, patch);
export const getJobCandidates = (id: string) =>
  api.get<{ candidates: any[] }>(`/api/v1/jobs/${id}/candidates`);

// Invitations
export const createJobInvitations = (jobId: string, emails: string[]) =>
  api.post<{ invitations: any[]; alreadyInvited: string[] }>(`/api/v1/jobs/${jobId}/invitations`, { emails });
export const resendJobInvitation = (jobId: string, invitationId: string) =>
  api.post<{ invitation: any; recentlyEmailed: boolean }>(
    `/api/v1/jobs/${jobId}/invitations/${invitationId}/resend`
  );
export const getJobInvitations = (jobId: string) =>
  api.get<{ invitations: any[] }>(`/api/v1/jobs/${jobId}/invitations`);
export const acceptInvite = (token: string) =>
  api.post<{ session: any }>(`/api/v1/invitations/${token}/accept`);

/**
 * Public invite lookup — plain fetch (NOT request()) so an anonymous visitor
 * is never bounced to /login by the 401 refresh handler.
 */
export async function getInvitePublic(token: string) {
  const res = await fetch(`${API_URL}/api/v1/invitations/${token}/public`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Invitation not found" }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json() as Promise<{
    kind: string;
    email: string;
    status: string;
    job: { title: string } | null;
    template: { title: string; durationMinutes: number } | null;
  }>;
}

// Decisions (employer)
export const setDecision = (sessionId: string, decision: "advance" | "reject" | "hold", notes?: string) =>
  api.patch<{ session: any }>(`/api/v1/sessions/${sessionId}/decision`, { decision, notes });

// Team (employer)
export const getTeam = () => api.get<{ members: any[] }>("/api/v1/team");
export const createTeamInvitation = (email: string, role: "employer_admin" | "employer_viewer") =>
  api.post<{ invitation: any; recentlyEmailed: boolean }>("/api/v1/team/invitations", { email, role });
