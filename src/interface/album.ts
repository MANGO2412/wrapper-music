import type {Song} from "@/interface/song"
import type {Artist} from "@/interface/artist"

export interface AlbumPageResponse {
    albumContent?: {
        title?: string;
        description?: string;
        thumbnail?: string;
        year?: string;
        duration?: string;
        artist?: Pick<Artist, "browseId" | "name">;
        songs?: Song[] | null;
    } | null;
    releaseAlbum?: Array<Pick<Album, "browseId" | "title" | "thumbnail" | "subtitle">> | null;
}

export interface Album {
    browseId: string;
    title: string;
    type?: 'Album' | 'EP' | 'Single' | 'Compilation';
    year: string;
    thumbnail: string;
    artist?: Artist;
    duration?: string;
    songs?: Song[];
    description?: string;
    params?:string
    subtitle?:string
 
}


