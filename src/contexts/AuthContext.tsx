import React, { createContext, useContext, useState, useCallback } from "react";
import { api, setAuthToken } from "@/src/lib/api";
import type { User } from "@/src/types/api";

interface AuthContextValue {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, fullName: string, password: string, role?: string) => Promise<void>;
  loginDemo: () => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const applyAuth = useCallback((nextToken: string, nextUser: User) => {
    setAuthToken(nextToken);
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      setLoading(true);
      try {
        const res = await api.login({ email, password });
        applyAuth(res.access_token, res.user);
      } finally {
        setLoading(false);
      }
    },
    [applyAuth]
  );

  const register = useCallback(
    async (email: string, fullName: string, password: string, role = "analyst") => {
      setLoading(true);
      try {
        const res = await api.register({ email, full_name: fullName, password, role });
        applyAuth(res.access_token, res.user);
      } finally {
        setLoading(false);
      }
    },
    [applyAuth]
  );

  const loginDemo = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.demoLogin();
      applyAuth(res.access_token, res.user);
    } finally {
      setLoading(false);
    }
  }, [applyAuth]);

  const logout = useCallback(() => {
    setAuthToken(null);
    setToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, token, loading, login, register, loginDemo, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
