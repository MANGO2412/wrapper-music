import { useEffect, useSyncExternalStore, type ReactNode } from "react";

import { VisitorDataContext } from "@/context/visitor-data-context";
import { visitorDataService } from "@/service/visitorData";

export function VisitorDataProvider({ children }: { children: ReactNode }) {
  const state = useSyncExternalStore(visitorDataService.subscribe, visitorDataService.getSnapshot);

  useEffect(() => {
    void visitorDataService.getOrCreate().catch(() => {
      // El servicio expone el error sin bloquear la aplicación local.
    });
  }, []);

  return (
    <VisitorDataContext.Provider value={{ ...state, retry: visitorDataService.getOrCreate }}>
      {children}
    </VisitorDataContext.Provider>
  );
}
