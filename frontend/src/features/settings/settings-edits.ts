import { createContext, useContext, useId, useEffect } from "react";
export const SettingsEdits = createContext<(id: string, state?: "busy" | "dirty") => void>(
  () => {},
);

export function useSettingsEdit(dirty: boolean, busy: boolean) {
  const report = useContext(SettingsEdits);
  const id = useId();
  useEffect(() => {
    if (!dirty && !busy) return;
    report(id, busy ? "busy" : "dirty");
    return () => report(id);
  }, [dirty, busy, id, report]);
}
