import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router";
import { DownloadToasts } from "@/components/playlists/download-toasts";
import { Toaster } from "@/components/ui/toast";
import { resumePlaylistDownloads } from "@/service/playlistDownloads";
import "./index.css";
import App from "./App";

const root = document.getElementById("root");

function resumeDownloads() {
  void resumePlaylistDownloads().catch(console.warn);
}

window.addEventListener("online", resumeDownloads);
resumeDownloads();

ReactDOM.createRoot(root!).render(
  <BrowserRouter>
    <App />
    <DownloadToasts>
      <Toaster />
    </DownloadToasts>
  </BrowserRouter>,
);
