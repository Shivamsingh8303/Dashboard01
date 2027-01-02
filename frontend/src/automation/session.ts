import { createContext, useContext, useCallback } from "react";
import { may, type Area } from "./shared/access.ts";
import type { Me } from "./shared/api.ts";

export const Session = createContext<{ me: Me; shared: boolean; logOut: () => void } | null>(null);

export function useSession() {
  const session = useContext(Session);
  if (!session) throw new Error("Used outside the login");
  return session;
}
export const useMe = (): Me => useSession().me;

/** `may("campaigns", "change")`: what this person's role allows. The server checks it again. */
export function useMay() {
  const { access } = useMe();
  return useCallback((area: Area, level: "see" | "change" = "see") => may(access, area, level), [access]);
}
