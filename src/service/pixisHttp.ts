import axios from "axios";

import { URL_API_PIXIS } from "@/lib/initialValue";
import { createPixisResponseCache } from "./pixisHttpCache";
import { visitorDataService } from "./visitorData";

const useLocalProxy = (import.meta.env.DEV || import.meta.env.MODE === "preview") &&
  globalThis.location?.protocol === "https:";

export const pixisHttp = axios.create({
  baseURL: useLocalProxy ? "/api/pixis/v1/" : URL_API_PIXIS,
  headers: {
    Accept: "*/*",
    post: { "Content-Type": "application/json" },
  },
  withXSRFToken: false,
  // Cada servicio comprueba el estado HTTP antes de leer el JSON.
  validateStatus: () => true,
  responseType: "text",
});

const withResponseCache = createPixisResponseCache(pixisHttp);

pixisHttp.interceptors.request.use(async (config) => {
  if (config.signal?.aborted) throw new axios.CanceledError();
  config.headers.set("visitorData", await visitorDataService.getOrCreate());
  return withResponseCache(config);
});
