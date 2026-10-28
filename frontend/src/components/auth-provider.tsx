"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import {
  getMe,
  login as loginApi,
  register as registerApi,
  logoutApi,
  refreshAccessToken,
  type RegisterOptions,
} from "@/lib/api";
import { setAccessToken } from "@/lib/auth";

export interface AuthUser {
  id: string;
  email: string;
  fullName?: string;
  role: string;
}

export function isEmployer(role: string | undefined): boolean {
  return !!role?.startsWith("employer_");
}

type AuthStatus = "loading" | "authenticated" | "unauthenticated";

interface AuthContextValue {
  user: AuthUser | null;
  status: AuthStatus;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (
    email: string,
    password: string,
    fullName: string,
    options?: RegisterOptions
  ) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<AuthStatus>("loading");

  // Bootstrap on hard load: the access token lives only in memory, so
  // re-obtain it via the httpOnly refresh cookie, then fetch the profile.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const token = await refreshAccessToken();
      if (!token) {
        if (!cancelled) setStatus("unauthenticated");
        return;
      }
      try {
        const data = await getMe();
        if (!cancelled) {
          setUser(data.user);
          setStatus("authenticated");
        }
      } catch {
        if (!cancelled) setStatus("unauthenticated");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const data = await loginApi(email, password);
    setAccessToken(data.accessToken);
    setUser(data.user);
    setStatus("authenticated");
    return data.user as AuthUser;
  }, []);

  const register = useCallback(
    async (email: string, password: string, fullName: string, options?: RegisterOptions) => {
      const data = await registerApi(email, password, fullName, options);
      setAccessToken(data.accessToken);
      setUser(data.user);
      setStatus("authenticated");
      return data.user as AuthUser;
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await logoutApi();
    } catch {}
    setAccessToken(null);
    setUser(null);
    setStatus("unauthenticated");
    router.push("/login");
  }, [router]);

  const refreshUser = useCallback(async () => {
    const data = await getMe();
    setUser(data.user);
  }, []);

  const value = useMemo(
    () => ({ user, status, login, register, logout, refreshUser }),
    [user, status, login, register, logout, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within <AuthProvider>");
  return ctx;
}
