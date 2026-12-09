import { createContext } from "react";

import type { visitorDataService } from "@/service/visitorData";

type VisitorDataContextValue = ReturnType<typeof visitorDataService.getSnapshot> & {
  retry: () => Promise<string>;
};

export const VisitorDataContext = createContext<VisitorDataContextValue | null>(null);
