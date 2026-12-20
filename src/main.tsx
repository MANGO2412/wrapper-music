import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router";
import { DownloadToasts } from "@/components/playlists/download-toasts";
import { Toaster } from "@/components/ui/toast";
import { AuthProvider } from "@/context/auth-provider";
import "./index.css";
import App from "./App";

const root = document.getElementById("root");

ReactDOM.createRoot(root!).render(
  <BrowserRouter>
    <AuthProvider>
      <App />
      <DownloadToasts>
        <Toaster />
      </DownloadToasts>
    </AuthProvider>
  </BrowserRouter>,
);
