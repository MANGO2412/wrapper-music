export const URL_API_YOUTUBE:string="https://music.youtube.com/youtubei/v1/"
export const URL_API_RADIO:string="https://de1.api.radio-browser.info/json/stations/search";

// API propia (pixis-mp2-api)
export const URL_API_PIXIS:string= import.meta.env.VITE_PROXY_API_REST || "http://192.168.1.7:3000/v1/";

export const popularFillter="?page=1&hidebroken=true&has_extended_info=true&order=votes&reverse=true";
export const englishFillter="?page=1&order=clickcount&reverse=true&hidebroken=true&language=english";
export const mxSpanishFillter="?page=1&order=clickcount&reverse=true&hidebroken=true&language=español%20mexico"
export const rock="?page=1&order=clickcount&reverse=true&hidebroken=true&tagList=album%20rock"



//filter search api youtube
export const songFillter:string="EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D"
export const videoFillter:string="EgWKAQIQAWoKEAkQChAFEAMQBA%3D%3D"
export const albumFillter:string="EgWKAQIYAWoKEAkQChAFEAMQBA%3D%3D"
export const artistFillter:string="EgWKAQIgAWoKEAkQChAFEAMQBA%3D%3D"
export const communityPlaylistFillter:string="EgeKAQQoAEABagoQAxAEEAoQCRAF"
export const featuredPlaylistFillter:string="EgeKAQQoADgBagwQDhAKEAMQBRAJEAQ%3D"