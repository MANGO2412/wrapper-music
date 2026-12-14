export function audioLength(response: Response) {
  const length = Number(response.headers.get("Content-Length"));
  return Number.isSafeInteger(length) && length > 0 ? length : undefined;
}

export function assertAudioResponse(response: Response) {
  const type = response.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase();
  if (response.status !== 200 || type !== "audio/mp4") {
    throw new Error("No se pudo descargar el audio.");
  }
}

export async function readDownloadedAudio(response: Response) {
  assertAudioResponse(response);
  const length = audioLength(response);
  const audio = await response.blob();
  if (!audio.size || (length !== undefined && audio.size !== length)) {
    throw new Error("La descarga del audio está incompleta.");
  }
  return audio;
}

export function downloadPercent(downloaded: number, total: number) {
  return Math.min(99, Math.floor(downloaded / total * 100));
}

export function downloadErrorMessage(error: unknown) {
  if (error instanceof Error && error.name === "QuotaExceededError") {
    return "No hay suficiente espacio para guardar la canción.";
  }
  if (error instanceof TypeError || (error instanceof Error && error.name === "AxiosError")) {
    return "Se interrumpió la descarga. Puedes reintentar.";
  }
  return error instanceof Error ? error.message : "No se pudo guardar la canción.";
}
