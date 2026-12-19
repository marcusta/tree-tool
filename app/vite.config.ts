import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { defaultClientConditions, defineConfig, type Plugin } from 'vite';

/** Serves a sibling ../tree-tool-models/models folder and local ../out/pine-compare folder during `vite` dev. */
function localModelsPlugin(): Plugin {
    const modelsRoot = path.resolve(__dirname, '..', '..', 'tree-tool-models', 'models');
    const compareRoot = path.resolve(__dirname, '..', 'out', 'pine-compare');
    const mime: Record<string, string> = {
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.webp': 'image/webp',
        '.json': 'application/json',
    };
    return {
        name: 'tree-tool-local-models',
        configureServer(server) {
            server.middlewares.use('/pine-compare', (req, res, next) => {
                const urlPath = decodeURIComponent((req.url ?? '/').split('?')[0]!);
                const file = path.resolve(compareRoot, '.' + urlPath);
                try {
                    if (!file.startsWith(compareRoot + path.sep) || !existsSync(file) || !statSync(file).isFile()) {
                        next();
                        return;
                    }
                    const ext = path.extname(file).toLowerCase();
                    res.setHeader('Content-Type', mime[ext] ?? 'application/octet-stream');
                    res.setHeader('Cache-Control', 'no-cache');
                    res.end(readFileSync(file));
                } catch {
                    next();
                }
            });
            server.middlewares.use('/local-models', (req, res, next) => {
                const urlPath = decodeURIComponent((req.url ?? '/').split('?')[0]!);
                if (urlPath === '/manifest.json') {
                    const out: Record<string, string[]> = {};
                    try {
                        if (existsSync(modelsRoot)) {
                            for (const entry of readdirSync(modelsRoot)) {
                                const dir = path.join(modelsRoot, entry);
                                if (!statSync(dir).isDirectory()) continue;
                                out[entry] = readdirSync(dir).filter(f => /\.(png|jpe?g|webp|json)$/i.test(f)).sort();
                            }
                        }
                    } catch { /* sibling models folder not readable */ }
                    res.setHeader('Content-Type', 'application/json');
                    res.end(JSON.stringify(out));
                    return;
                }
                const file = path.resolve(modelsRoot, '.' + urlPath);
                try {
                    if (!file.startsWith(modelsRoot + path.sep) || !existsSync(file) || !statSync(file).isFile()) {
                        next();
                        return;
                    }
                    const ext = path.extname(file).toLowerCase();
                    res.setHeader('Content-Type', mime[ext] ?? 'application/octet-stream');
                    res.setHeader('Cache-Control', 'public, max-age=3600');
                    res.end(readFileSync(file));
                } catch {
                    next();
                }
            });
        },
    };
}

// A static site: `bun run build` writes app/dist, which any static file server can serve under any path.
// `source`: the package's TypeScript, not its built dist/, so a change there shows without building it.
export default defineConfig({
    base: './',
    server: { port: 5190 },
    plugins: [localModelsPlugin()],
    resolve: { conditions: ['source', ...defaultClientConditions] },
    worker: { format: 'es' },
    // three.js in a chunk of its own: it changes less often than the page, so browsers keep it cached.
    build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 800, rollupOptions: { output: { manualChunks: { three: ['three'] } } } },
});
