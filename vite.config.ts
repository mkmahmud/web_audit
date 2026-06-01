import { defineConfig } from "vite";
import path from "path";

export default defineConfig({
    resolve: {
        alias: {
            "@shared": path.resolve(__dirname, "src/shared"),
            "@config": path.resolve(__dirname, "src/config")
        }
    },
    build: {
        outDir: "extension",
        emptyOutDir: true,
        rollupOptions: {
            input: {
                sidepanel: path.resolve(__dirname, "src/sidepanel/index.html"),
                background: path.resolve(__dirname, "src/background/worker.ts"),
                content: path.resolve(__dirname, "src/content/content.ts")
            },
            output: {
                entryFileNames: "[name].js",
                chunkFileNames: "chunks/[name].js",
                assetFileNames: "assets/[name][extname]"
            }
        }
    }
});
