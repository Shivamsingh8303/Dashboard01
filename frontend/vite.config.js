import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Marketing Automation Bot has its own server. Vercel hands /automation-api to it (vercel.json), and here Vite does.
// BOT_URL leads to another copy of it, such as one on this PC.
const live = new URL(JSON.parse(readFileSync(new URL("./vercel.json", import.meta.url))).rewrites[0].destination).origin;

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { "/automation-api": { target: process.env.BOT_URL || live, changeOrigin: true, rewrite: (p) => p.replace("/automation-api", "/api") } },
  },
});
