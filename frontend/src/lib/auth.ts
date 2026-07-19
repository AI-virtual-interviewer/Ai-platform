// In-memory access token store.
//
// The access token deliberately never touches localStorage: it lives in
// module memory and is re-obtained on a hard reload via the httpOnly
// refreshToken cookie (POST /auth/refresh). Session state for components
// lives in AuthProvider (components/auth-provider.tsx).

let accessToken: string | null = null;

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null) {
  accessToken = token;
}
