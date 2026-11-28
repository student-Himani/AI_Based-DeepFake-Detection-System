import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useUser, useAuth as useClerkAuth, useClerk } from "@clerk/clerk-react";
import api, { setClerkTokenGetter } from "../services/api";
import type { User } from "../types";

export type AuthContextValue = {
  user: User | null;
  loading: boolean;
  isClerk: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
export const isClerkConfigured = Boolean(
  PUBLISHABLE_KEY &&
  PUBLISHABLE_KEY.startsWith("pk_") &&
  !PUBLISHABLE_KEY.includes("placeholder") &&
  !PUBLISHABLE_KEY.includes("your_clerk")
);

function ClerkAuthAdapter({ children }: { children: React.ReactNode }) {
  const { user: clerkUser, isLoaded: isUserLoaded } = useUser();
  const { getToken, isLoaded: isAuthLoaded, isSignedIn } = useClerkAuth();
  const { signOut } = useClerk();

  useEffect(() => {
    setClerkTokenGetter(() => getToken({ skipCache: true }));
    return () => setClerkTokenGetter(null);
  }, [getToken]);

  const user: User | null = useMemo(() => {
    if (!isSignedIn || !clerkUser) return null;
    const email = clerkUser.primaryEmailAddress?.emailAddress ?? clerkUser.emailAddresses[0]?.emailAddress ?? "";
    const name = clerkUser.fullName || clerkUser.firstName || email.split("@")[0] || "Forensic Analyst";
    const role = (clerkUser.publicMetadata?.role as "user" | "admin") || "user";
    return {
      id: clerkUser.id,
      name,
      email,
      role,
    };
  }, [isSignedIn, clerkUser]);

  const logout = () => {
    signOut();
  };

  const login = async () => {
    // Clerk manages authentication via UI components
  };

  const signup = async () => {
    // Clerk manages registration via UI components
  };

  const loading = !isUserLoaded || !isAuthLoaded;

  return (
    <AuthContext.Provider value={{ user, loading, isClerk: true, login, signup, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

function LocalAuthAdapter({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    const stored = localStorage.getItem("deepfake_user");
    return stored ? JSON.parse(stored) : null;
  });
  const [loading, setLoading] = useState(false);

  const applySession = (token: string, nextUser: User) => {
    localStorage.setItem("deepfake_token", token);
    localStorage.setItem("deepfake_user", JSON.stringify(nextUser));
    setUser(nextUser);
  };

  const login = async (email: string, password: string) => {
    setLoading(true);
    try {
      const { data } = await api.post("/auth/login", { email, password });
      applySession(data.access_token, data.user);
    } finally {
      setLoading(false);
    }
  };

  const signup = async (name: string, email: string, password: string) => {
    setLoading(true);
    try {
      const { data } = await api.post("/auth/signup", { name, email, password });
      applySession(data.access_token, data.user);
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    localStorage.removeItem("deepfake_token");
    localStorage.removeItem("deepfake_user");
    setUser(null);
  };

  useEffect(() => {
    const token = localStorage.getItem("deepfake_token");
    if (!token) {
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, isClerk: false, login, signup, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  if (isClerkConfigured) {
    return <ClerkAuthAdapter>{children}</ClerkAuthAdapter>;
  }
  return <LocalAuthAdapter>{children}</LocalAuthAdapter>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}


