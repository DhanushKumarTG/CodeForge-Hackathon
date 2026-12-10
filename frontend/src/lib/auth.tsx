import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "./api";
import type { Me, Permission } from "./types";

interface AuthValue {
  me: Me;
  can: (...p: Permission[]) => boolean;
  refresh: () => Promise<unknown>;
  signOut: () => Promise<void>;
}
const AuthCtx = createContext<AuthValue | null>(null);
export const useAuth = () => {
  const v = useContext(AuthCtx);
  if (!v) throw new Error("useAuth used outside the signed-in area");
  return v;
};

export const meQuery = {
  queryKey: ["me"],
  queryFn: () => api.get<Me>("/auth/me"),
  retry: false,
  staleTime: 60_000,
} as const;
export const isUnauthorized = (e: unknown) => e instanceof ApiError && e.status === 401;

export function AuthProvider({ me, children }: { me: Me; children: ReactNode }) {
  const qc = useQueryClient();
  const query = useQuery({ ...meQuery, initialData: me });
  const value = useMemo<AuthValue>(
    () => ({
      me: query.data ?? me,
      can: (...p) => p.some((x) => (query.data ?? me).permissions.includes(x)),
      refresh: () => qc.invalidateQueries({ queryKey: ["me"] }),
      signOut: async () => {
        await api.post("/auth/logout").catch(() => undefined);
        qc.clear();
        window.location.assign("/login");
      },
    }),
    [query.data, me, qc],
  );
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
