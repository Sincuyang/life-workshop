import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import App from "./App";
import "./index.css";
import "./compactLandscape.css";
import "./pages/libraryLandscape.css";
import "./pages/findLandscape.css";
import "./pages/studioLandscape.css";
import { initializePwaInstallPrompt } from "./pwa";

initializePwaInstallPrompt();
async function initializeOfflineSupport() {
  if (!("serviceWorker" in navigator)) return;
  if (Capacitor.isNativePlatform()) {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.map((registration) => registration.unregister()));
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key.startsWith("life-workshop-")).map((key) => caches.delete(key)));
    }
    return;
  }
  if (!document.querySelector('script[src="/src/main.tsx"]')) {
    window.addEventListener("load", () => void navigator.serviceWorker.register("/service-worker.js", { updateViaCache: "none" }));
  }
}
void initializeOfflineSupport();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter><App /></BrowserRouter>
  </React.StrictMode>,
);
