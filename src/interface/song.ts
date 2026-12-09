import type {Album} from "./album"
import type {Artist} from "./artist"

export interface Song{
    thumbnail:string;
    videoId:string;
    artist:Omit<Artist,"thumbnail">[];
    title:string;
    duration?:string;
    playlistId?:string;
    album?:Omit<Album,"artist"|"year"|"thumbnail">
    index?:number,
    isThisSongWithPlaylist?:boolean,
    url?:string
    repeat?:boolean
}