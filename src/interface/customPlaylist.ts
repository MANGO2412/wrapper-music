import type { PlaylistItem } from "@/interface/songPlaylist";

export interface CustomPlaylist {
  id: string;
  name: string;
  created_at: Date;
  updated_at: Date;
  contentSong: PlaylistItem[];
}

export interface PlaylistMedia {
  videoId: string;
  thumbnail: Blob;
  audio: Blob;
}
