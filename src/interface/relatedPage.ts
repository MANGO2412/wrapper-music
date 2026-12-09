import type {Artist} from "@/interface/artist";
import type {Album} from "@/interface/album";
import type {Song} from "@/interface/song";

export interface RelatedPage {
    relatedSongs?: Song[][] | null;
    relatedAlbums?: Album[] | null;
    relatedArtists?: Artist[] | null;
}
