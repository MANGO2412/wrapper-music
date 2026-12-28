import { isAxiosError } from "axios";

export class PlaybackHttpError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`HTTP ${status}`);
    this.status = status;
  }
}

export function isTransientPlaybackError(error: unknown): boolean {
  if (error instanceof PlaybackHttpError) {
    return error.status === 408 || error.status === 429 || error.status >= 500;
  }
  if (isAxiosError(error)) {
    return error.code === "ERR_NETWORK" || error.code === "ECONNABORTED" || error.code === "ETIMEDOUT";
  }
  return error instanceof TypeError || (error instanceof Error && error.name === "TimeoutError");
}

export function playbackErrorLabel(error: unknown): string {
  if (error instanceof PlaybackHttpError) return `HTTP ${error.status}`;
  if (isAxiosError(error) && isTransientPlaybackError(error)) return error.code ?? "red";
  return error instanceof Error ? error.name : "Error";
}
