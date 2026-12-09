import type {Song} from "./song"
import type { ArtistMoreContentRequest } from "./artistMoreContent";

export interface Artist{
    browseId:string,
    name:string
    thumbnail:string,
    subscribers?:string,
    description?:string,
    // Contrato real del endpoint POST /v1/artist: el backend devuelve las
    // canciones del artista en la forma completa de Song (videoId, título,
    // miniatura y artistas). Así son directamente compatibles con SongItem.
    songs?:Song[],
    albums?:{
        thumbnail:string,
        browseId:string,
        title:string,
        year:string
    }[],
    singlesAndEps?:{
        thumbnail:string,
        browseId:string,
        title:string,
        subtitle:string
    }[],
    relatedArtists?:{
        browseId:string,
        name:string,
        thumbnail:string,
        subscribers?:string
    }[],
    songsParams?:string
    moreContent?: ArtistMoreContentRequest[];
}

