import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.sincuyang.lifeworkshop",
  appName: "人生工坊",
  webDir: "dist",
  server: {
    androidScheme: "https",
  },
  android: {
    // Keep the WebView clear of system bars and cutouts under Android 15+ edge-to-edge.
    adjustMarginsForEdgeToEdge: "auto",
    allowMixedContent: false,
    backgroundColor: "#f5f6f8",
  },
};

export default config;
