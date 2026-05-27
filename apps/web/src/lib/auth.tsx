import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, getAccessToken } from "./api";

type AuthContextValue = {
  user: { id: string; email: string } | null;
  isLoading: boolean;
  login(email: string, password: string): Promise<void>;
  register(email: string, password: string): Promise<void>;
  logout(): Promise<void>;
};

const AuthContext = React.createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [token, setToken] = React.useState(() => getAccessToken());
  const me = useQuery({
    queryKey: ["me"],
    queryFn: api.me,
    enabled: Boolean(token),
    retry: false
  });

  const value: AuthContextValue = {
    user: me.data?.user ?? null,
    isLoading: me.isLoading,
    async login(email, password) {
      const response = await api.login({ email, password });
      setToken(response.accessToken);
      await queryClient.invalidateQueries({ queryKey: ["me"] });
    },
    async register(email, password) {
      const response = await api.register({ email, password });
      setToken(response.accessToken);
      await queryClient.invalidateQueries({ queryKey: ["me"] });
    },
    async logout() {
      await api.logout();
      setToken(null);
      queryClient.clear();
    }
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = React.useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
