import axios, {
  AxiosHeaders,
  type AxiosInstance,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
  type RawAxiosHeaders,
} from "axios";

const CACHEABLE_POST_ROUTES = new Set(["album", "artist", "artist/morecontent", "song/lyrics"]);

type CachedResponse = Pick<AxiosResponse<string>, "status" | "statusText" | "data"> & { headers: AxiosHeaders };

interface PendingRequest {
  controller: AbortController;
  response: Promise<AxiosResponse>;
  consumers: number;
}

function isCacheableRequest(config: InternalAxiosRequestConfig) {
  if (config.responseType !== "text" || config.cancelToken) return false;
  if (config.signal && (!config.signal.addEventListener || !config.signal.removeEventListener)) return false;

  const url = config.url ?? "";
  if (config.method === "get") return /^relationPage\/[^/?#]+$/.test(url);
  return config.method === "post" && CACHEABLE_POST_ROUTES.has(url);
}

function isCacheableResponse(response: AxiosResponse): response is AxiosResponse<string> {
  if (response.status < 200 || response.status >= 300 || typeof response.data !== "string") return false;
  try {
    JSON.parse(response.data);
    return true;
  } catch {
    return false;
  }
}

function copyHeaders(headers: AxiosResponse["headers"]) {
  return new AxiosHeaders(headers as RawAxiosHeaders | AxiosHeaders);
}

function waitForResponse(entry: PendingRequest, config: InternalAxiosRequestConfig, onAbandoned: () => void) {
  const { signal } = config;
  entry.consumers++;

  return new Promise<AxiosResponse>((resolve, reject) => {
    let finished = false;
    function finish() {
      if (finished) return false;
      finished = true;
      signal?.removeEventListener?.("abort", cancel);
      entry.consumers--;
      return true;
    }

    function cancel() {
      if (!finish()) return;
      if (entry.consumers === 0) onAbandoned();
      reject(new axios.CanceledError(undefined, config));
    }

    signal?.addEventListener?.("abort", cancel, { once: true });
    if (signal?.aborted) cancel();

    void entry.response.then(
      (response) => {
        if (finish()) resolve({ ...response, config, headers: copyHeaders(response.headers) });
      },
      (error: unknown) => {
        if (finish()) reject(error);
      },
    );
  });
}

export function createPixisResponseCache(client: AxiosInstance) {
  const completed = new Map<string, CachedResponse>();
  const inFlight = new Map<string, PendingRequest>();

  return (config: InternalAxiosRequestConfig) => {
    if (!isCacheableRequest(config)) return config;
    const networkAdapter = axios.getAdapter(config.adapter ?? axios.defaults.adapter, config);

    config.adapter = async (request) => {
      // Axios serializes the body before it calls the adapter.
      if (request.data !== undefined && typeof request.data !== "string") return networkAdapter(request);
      if (request.signal?.aborted) throw new axios.CanceledError(undefined, request);

      const key = JSON.stringify([request.method, client.getUri(request), request.data,
        request.headers.get("visitorData")]);
      const cached = completed.get(key);
      if (cached) return { ...cached, config: request, headers: new AxiosHeaders(cached.headers) };

      let entry = inFlight.get(key);
      if (!entry) {
        const controller = new AbortController();
        const response = Promise.resolve().then(() => {
          if (controller.signal.aborted) throw new axios.CanceledError();
          return networkAdapter({ ...request, signal: controller.signal });
        }).then((result) => {
          if (!controller.signal.aborted && isCacheableResponse(result)) {
            const { data, status, statusText, headers } = result;
            completed.set(key, { data, status, statusText, headers: copyHeaders(headers) });
          }
          return result;
        }).finally(() => {
          if (inFlight.get(key)?.controller === controller) inFlight.delete(key);
        });
        entry = { controller, response, consumers: 0 };
        inFlight.set(key, entry);
      }

      const pending = entry;
      return waitForResponse(pending, request, () => {
        if (inFlight.get(key) !== pending) return;
        inFlight.delete(key);
        pending.controller.abort();
      });
    };

    return config;
  };
}
