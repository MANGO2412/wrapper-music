/**
 * src/lib/imageCache.ts
 * ===========================================================================
 * Caché de imágenes con reintentos ante el error 429 (Too Many Requests).
 *
 * Adaptación al navegador del snippet Java original:
 * - El "directorio" en disco pasa a ser un Cache Storage (Cache API).
 * - El filename por hashCode pasa a ser la URL de la imagen (clave exacta,
 *   sin colisiones).
 * - convertFileToBase64 pasa a ser convertBlobToBase64 (FileReader).
 * - Se añade deduplicación: N renders de la misma imagen = 1 sola petición.
 * ===========================================================================
 */

import axios from "axios";

// "Directorio" de caché: nombre del Cache Storage.
const CACHE_DIR = "pixis-images";
// Reintentos ante 429 y espera inicial (backoff exponencial: 1s → 2s → 4s).
const MAX_RETRIES = 5;
const INITIAL_WAIT_MS = 1000;

// Peticiones en vuelo por URL: evita descargar la misma imagen varias veces.
const inFlightRequests = new Map<string, Promise<string>>();

/** Espera asíncrona (equivalente a TimeUnit.MILLISECONDS.sleep). */
function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/** ¿Está disponible la Cache API? (requiere contexto seguro: https/localhost). */
function isCacheApiAvailable(): boolean {
  return typeof caches !== "undefined";
}

/** Convierte un Blob a data URL base64 (equivalente a convertFileToBase64). */
async function convertBlobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/**
 * Lee la imagen de la caché.
 * Devuelve la data URL base64 o null si no está cacheada o falla la lectura.
 */
async function getCachedImage(imageUrl: string): Promise<string | null> {
  if (!isCacheApiAvailable()) return null;

  try {
    const cache = await caches.open(CACHE_DIR);
    const cachedResponse = await cache.match(imageUrl);
    if (!cachedResponse) return null;

    return await convertBlobToBase64(await cachedResponse.blob());
  } catch (error) {
    console.warn("Could not read from image cache:", error);
    return null;
  }
}

/** Guarda la imagen en caché (best effort: un fallo no rompe la app). */
async function putCachedImage(imageUrl: string, blob: Blob): Promise<void> {
  if (!isCacheApiAvailable()) return;

  try {
    const cache = await caches.open(CACHE_DIR);
    const response = new Response(blob, {
      headers: { "Content-Type": blob.type || "image/jpeg" },
    });
    await cache.put(imageUrl, response);
  } catch (error) {
    console.warn("Could not store image in cache:", error);
  }
}

/**
 * Descarga la imagen con reintentos y backoff exponencial ante 429.
 * Devuelve la data URL base64, o null si no se pudo obtener.
 */
async function fetchImageWithRetry(imageUrl: string): Promise<string | null> {
  let waitTime = INITIAL_WAIT_MS;

  for (let retryCount = 0; retryCount < MAX_RETRIES; retryCount++) {
    try {
      const response = await axios.get<Blob>(imageUrl, {
        headers: { Accept: "*/*" },
        withXSRFToken: false,
        responseType: "blob",
        validateStatus: () => true,
      });

      if (response.status >= 200 && response.status < 300) {
        const blob = response.data;
        await putCachedImage(imageUrl, blob);
        return await convertBlobToBase64(blob);
      }

      if (response.status === 429) {
        // Límite de peticiones alcanzado: esperar y reintentar (backoff).
        console.warn(`Rate limit hit (429). Retrying in ${waitTime}ms...`);
        await sleep(waitTime);
        waitTime *= 2;
        continue;
      }

      // Otro error HTTP: no tiene sentido reintentar (igual que el snippet).
      console.error(`Request failed with status: ${response.status}`);
      return null;
    } catch (error) {
      // Error de red: se registra y se reintenta con backoff.
      console.error("Error fetching image:", error);
      await sleep(waitTime);
      waitTime *= 2;
    }
  }

  return null;
}

/**
 * Obtiene una imagen de la caché o la descarga (con reintentos) y la cachea.
 *
 * Flujo (equivalente a fetchAndCacheImage del snippet Java):
 * 1. ¿Está en caché? → devolver su data URL base64.
 * 2. ¿Hay una petición en vuelo para la misma URL? → reutilizarla.
 * 3. Descargar con reintentos ante 429 y guardar en caché.
 * 4. Si todo falla → devolver la URL original (fallback aprobado).
 */
export async function fetchAndCacheImage(imageUrl: string): Promise<string> {
  if (!imageUrl) return imageUrl;

  // 1. Caché.
  const cachedImage = await getCachedImage(imageUrl);
  if (cachedImage) return cachedImage;

  // 2. Deduplicación de peticiones simultáneas de la misma imagen.
  const inFlightRequest = inFlightRequests.get(imageUrl);
  if (inFlightRequest) return inFlightRequest;

  // 3. Descarga + caché (con limpieza del mapa al terminar).
  const request = (async (): Promise<string> => {
    try {
      const imageDataUrl = await fetchImageWithRetry(imageUrl);
      return imageDataUrl ?? imageUrl;
    } finally {
      inFlightRequests.delete(imageUrl);
    }
  })();

  inFlightRequests.set(imageUrl, request);
  return request;
}
