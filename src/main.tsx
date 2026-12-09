import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router";
import { Toaster } from "@/components/ui/toast";
import { VisitorDataProvider } from "@/context/visitor-data-provider";
import "./index.css";
import App from "./App";

const root = document.getElementById("root");

ReactDOM.createRoot(root!).render(
  <BrowserRouter>
    <VisitorDataProvider>
      <App />
      <Toaster />
    </VisitorDataProvider>
  </BrowserRouter>,
);
