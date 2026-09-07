import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from "react";
import { api, setAccessToken, getAccessToken } from "../lib/api";
import { connectSocket, disconnectSocket } from "../lib/socket";
import type { AuthUser, Profile } from "../lib/types";

interface AuthContextValue {
  user: AuthUser | null;
  profile: Profile | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, displayName: string) => Promise<void>;
  verifyEmail: (email: string, otp: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  setTokenFromCallback: (token: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async () => {
    try {
      const p = await api<Profile>("/users/me/profile");
      setProfile(p);
    } catch {
      setProfile(null); // 404 = onboarding not done yet
    }
  }, []);

  const bootstrapUser = useCallback(async () => {
    try {
      const me = await api<AuthUser & { sessionId: string }>("/auth/me");
      setUser(me);
      connectSocket();
      await loadProfile();
    } catch {
      setUser(null);
      setProfile(null);
    } finally {
      setLoading(false);
    }
  }, [loadProfile]);

  useEffect(() => {
    if (getAccessToken()) {
      void bootstrapUser();
    } else {
      // Try a cookie-based refresh once on load
      void api<{ accessToken: string | null }>("/auth/refresh", {
        method: "POST"
      })
        .then((res) => {
          if (res.accessToken) {
            setAccessToken(res.accessToken);
            return bootstrapUser();
          }
          setLoading(false);
        })
        .catch(() => setLoading(false));
    }
  }, [bootstrapUser]);

  const handleAuthResult = useCallback(
    async (result: { accessToken: string; user: AuthUser }) => {
      setAccessToken(result.accessToken);
      setUser(result.user);
      connectSocket();
      await loadProfile();
    },
    [loadProfile]
  );

  const login = useCallback(
    async (email: string, password: string) => {
      const result = await api<{ accessToken: string; user: AuthUser }>("/auth/login", {
        method: "POST",
        body: { email, password }
      });
      await handleAuthResult(result);
    },
    [handleAuthResult]
  );

  const register = useCallback(
    async (email: string, password: string, displayName: string) => {
      const result = await api<{ accessToken: string; user: AuthUser }>("/auth/register", {
        method: "POST",
        body: { email, password, displayName }
      });
      await handleAuthResult(result);
    },
    [handleAuthResult]
  );

  const verifyEmail = useCallback(
    async (email: string, otp: string) => {
      const result = await api<{ accessToken: string; user: AuthUser }>("/auth/verify-email", {
        method: "POST",
        body: { email, otp }
      });
      await handleAuthResult(result);
    },
    [handleAuthResult]
  );

  const logout = useCallback(async () => {
    try {
      await api("/auth/logout", { method: "POST" });
    } catch {
      // Best-effort — clear locally regardless
    }
    setAccessToken(null);
    setUser(null);
    setProfile(null);
    disconnectSocket();
  }, []);

  const setTokenFromCallback = useCallback(
    async (token: string) => {
      setAccessToken(token);
      await bootstrapUser();
    },
    [bootstrapUser]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        login,
        register,
        verifyEmail,
        logout,
        refreshProfile: loadProfile,
        setTokenFromCallback
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
