// The page for the lab link: the app as `bun run dev` serves it, with app/src/lab-link.ts added to it and /lab-link
// passed on to the link's local process (start.ts). The app's own files are not changed: the script tag is put into
// the page as it is served here, so the published page never asks for a lab.
import path from 'node:path';
import { defineConfig, mergeConfig } from 'vite';
import app from '../../app/vite.config';

const api = `http://127.0.0.1:${process.env.TREE_LAB_LINK_API_PORT ?? 5191}`;

export default mergeConfig(app, defineConfig({
    root: path.resolve(import.meta.dirname, '..', '..', 'app'),
    // a cache of its own: the app's dev server may run beside this one
    cacheDir: 'node_modules/.vite-lab-link',
    server: { port: Number(process.env.TREE_LAB_LINK_PAGE_PORT ?? 5193), strictPort: true, proxy: { '/lab-link': api } },
    plugins: [{
        name: 'tree-lab-link',
        transformIndexHtml: () => [{ tag: 'script', attrs: { type: 'module', src: '/src/lab-link.ts' }, injectTo: 'body' }],
    }],
}));
