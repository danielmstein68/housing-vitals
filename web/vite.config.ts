import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base "./" keeps the build portable to any static host or sub-path.
export default defineConfig({ plugins: [react()], base: "./" });
