import { isYoutubeVisitorData, visitorDataRepository } from "@/lib/customPlaylistRepository";

const VISITOR_DATA_URL = "/api/visitor-data";

type VisitorDataSnapshot =
  | { status: "idle" | "loading"; visitorData: null; error: null }
  | { status: "ready"; visitorData: string; error: null }
  | { status: "error"; visitorData: null; error: Error };

let snapshot: VisitorDataSnapshot = { status: "idle", visitorData: null, error: null };
let initialization: Promise<string> | undefined;
const listeners = new Set<() => void>();

function updateSnapshot(next: VisitorDataSnapshot) {
  snapshot = next;
  listeners.forEach((listener) => listener());
}

async function loadVisitorData() {
  const stored = await visitorDataRepository.get();
  if (stored) return stored;

  const response = await fetch(VISITOR_DATA_URL, {
    credentials: "omit",
    cache: "no-store",
  });
  if (!response.ok) throw new Error("No se pudo consultar YouTube Music.");

  const text = await response.text();
  const data: unknown = JSON.parse(text.replace(/^\)\]\}'/, ""));
  const values = Array.isArray(data) && Array.isArray(data[0]) ? data[0][2] : undefined;
  const value = Array.isArray(values) ? values.find(isYoutubeVisitorData) : undefined;
  if (!value) throw new Error("La respuesta de YouTube Music no contiene un visitorData válido.");

  return visitorDataRepository.saveIfMissing(value);
}

function getOrCreate(): Promise<string> {
  if (snapshot.status === "ready") return Promise.resolve(snapshot.visitorData);
  if (initialization) return initialization;

  initialization = loadVisitorData()
    .then((visitorData) => {
      updateSnapshot({ status: "ready", visitorData, error: null });
      return visitorData;
    })
    .catch(() => {
      const error = new Error("No se pudo inicializar la conexión con YouTube Music. Intenta de nuevo.");
      updateSnapshot({ status: "error", visitorData: null, error });
      throw error;
    })
    .finally(() => {
      initialization = undefined;
    });

  updateSnapshot({ status: "loading", visitorData: null, error: null });
  return initialization;
}

export const visitorDataService = {
  getOrCreate,
  getSnapshot: () => snapshot,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
};
