import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { nitro } from "nitro/vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";

// Independent staging must use explicitly configured public Supabase variables.
// Never build against a previous project's local environment file.
if (process.env["VERCEL"] === "1") {
  const url = process.env["VITE_SUPABASE_URL"];
  const ref = process.env["VITE_SUPABASE_PROJECT_ID"];
  const key = process.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
  if (!ref || !/^[a-z0-9]{20}$/.test(ref) ||
      url !== `https://${ref}.supabase.co` || !key ||
      (!key.startsWith("sb_publishable_") && !key.startsWith("eyJ"))) {
    throw new Error("Configure the independent Supabase public environment in Vercel before building.");
  }
}

export default defineConfig({
  plugins: [
    tsconfigPaths(),
    tailwindcss(),
    tanstackStart({ server: { entry: "server" } }),
    nitro(),
    react(),
  ],
  resolve: { dedupe: ["react", "react-dom", "@tanstack/react-router", "@tanstack/react-query"] },
});
