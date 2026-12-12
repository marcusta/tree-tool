// The lab link, started: the tree-tool page as the control panel of the Unity 6 tree lab.
//
//   bun scripts/lab-link/start.ts [--project <lab project>] [--from <tree lab project to copy>] [--no-unity] [--no-page]
//       [--port <n>] [--page-port <n>] [--unity-port <n>] [--textures <folder>] [--bridge <call.ts>]
//
// It makes sure the receiver (scripts/unity-lab-link/Editor/TreeLabLink.cs) is in the lab project and that the project
// is open in Unity (starting the editor when it is not), runs the link's local process (the generator and the way to
// Unity) and serves the page with the lab link in it. Open the address it prints; Ctrl+C stops the page and the local
// process and leaves Unity open.
//
// The lab project is a copy of the tree lab of its own (default C:/gspro_courses/TreeLabLink, or
// TREE_LAB_LINK_PROJECT), so that a lab another session shoots in is never touched. When the folder does not exist,
// --from <tree lab project> makes it: that project's Assets (without the built trees), Packages and ProjectSettings.
//
// The local process answers on 127.0.0.1 (the page reaches it through its own server, as /lab-link/...):
//   GET  /lab-link/status     the receiver's state, the project, the views
//   GET  /lab-link/controls   species, presets and sliders (packages/trees/controls.ts as it is now)
//   POST /lab-link/values     { recipe }: the recipe's value for every slider and everything --set can name
//   POST /lab-link/show       { recipe, views?, maxPx?, still? }: the tree shown in Unity, pictures and numbers
//   POST /lab-link/save       { recipe, name, views? }: the tree written through scripts/lab.ts, with its recipe
//   GET  /lab-link/picture    ?file=<a picture under the link's out folder>
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { checkRecipe, controlList, recipeValues, repo } from './tree';
import { DEFAULTS, save, setsFor, show, unityStatus, viewList, type LinkOptions } from './link';

const args = process.argv.slice(2);
const value = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
const o: LinkOptions = { ...DEFAULTS, ...(value('project') ? { project: value('project')! } : {}), ...(value('unity-port') ? { unityPort: Number(value('unity-port')) } : {}),
    ...(value('textures') ? { textures: value('textures') } : {}), ...(value('bridge') ? { bridge: value('bridge') } : {}) };
const port = Number(value('port') ?? 5191), pagePort = Number(value('page-port') ?? 5193);
const bridge = o.bridge ?? path.resolve(repo, '..', 'golf-map', 'unity', 'mcp', 'call.ts');
const say = (line: string) => console.log(`[lab-link] ${line}`);

// ---- the lab project and its editor ----
if (!existsSync(path.join(o.project, 'Assets'))) {
    const from = value('from');
    if (!from) { console.error(`No lab project at ${o.project}. Make it from the tree lab with --from <tree lab project> (its Assets without the built trees, Packages and ProjectSettings are copied).`); process.exit(1); }
    say(`copying ${from} to ${o.project} (no Library, no built trees)`);
    const trees = path.join(from, 'Assets', 'TreeTool', 'Trees');
    cpSync(path.join(from, 'Assets'), path.join(o.project, 'Assets'), { recursive: true, filter: src => path.resolve(src) === path.resolve(trees) || !path.resolve(src).startsWith(path.resolve(trees)) });
    for (const dir of ['Packages', 'ProjectSettings']) cpSync(path.join(from, dir), path.join(o.project, dir), { recursive: true });
}
const receiverFrom = path.join(repo, 'scripts', 'unity-lab-link', 'Editor', 'TreeLabLink.cs'), receiverTo = path.join(o.project, 'Assets', 'TreeToolLab', 'Editor', 'TreeLabLink.cs');
const receiverChanged = !existsSync(receiverTo) || readFileSync(receiverFrom, 'utf8') !== readFileSync(receiverTo, 'utf8');
if (receiverChanged) { mkdirSync(path.dirname(receiverTo), { recursive: true }); cpSync(receiverFrom, receiverTo); say('receiver copied into the lab project'); }

/** Is an editor open on the project? Unity keeps Temp/UnityLockfile while it is. */
const editorOpen = () => existsSync(path.join(o.project, 'Temp', 'UnityLockfile'));
function unityExe(): string | null {
    if (process.env.UNITY_EXE) return process.env.UNITY_EXE;
    const version = /m_EditorVersion: (\S+)/.exec(readFileSync(path.join(o.project, 'ProjectSettings', 'ProjectVersion.txt'), 'utf8'))?.[1];
    const hub = 'C:/Program Files/Unity/Hub/Editor';
    const found = version && existsSync(`${hub}/${version}/Editor/Unity.exe`) ? `${hub}/${version}/Editor/Unity.exe` : existsSync(hub) ? readdirSync(hub).filter(v => v.startsWith('6000.')).sort().map(v => `${hub}/${v}/Editor/Unity.exe`).filter(f => existsSync(f)).pop() : undefined;
    return found ?? null;
}
async function receiverUp(seconds: number, what: string): Promise<boolean> {
    for (let i = 0; i < seconds; i += 2) {
        if (await unityStatus(o)) return true;
        if (i % 20 === 0) say(what);
        await Bun.sleep(2000);
    }
    return false;
}
if (!args.includes('--no-unity')) {
    if (!editorOpen()) {
        const exe = unityExe();
        if (!exe) { console.error('No Unity 6 editor found under C:/Program Files/Unity/Hub/Editor: set UNITY_EXE, or open the lab project yourself and pass --no-unity.'); process.exit(1); }
        say(`starting Unity on ${o.project} (a first start imports the project: some minutes)`);
        Bun.spawn([exe, '-projectPath', o.project.replace(/\//g, '\\')], { stdio: ['ignore', 'ignore', 'ignore'] }).unref();
        if (!await receiverUp(900, 'waiting for Unity')) { console.error('Unity did not bring the receiver up in 15 minutes: look at the editor.'); process.exit(1); }
    } else if (receiverChanged || !await unityStatus(o)) {
        // an open editor reads a changed script only when told to (or when its window gets the focus)
        if (existsSync(bridge)) Bun.spawnSync(['bun', bridge, 'refresh', '{}', '300', path.basename(o.project)], { stdout: 'ignore', stderr: 'ignore' });
        if (!await receiverUp(180, existsSync(bridge) ? 'waiting for Unity to compile the receiver' : 'click the Unity window once, so that it reads the receiver')) {
            console.error(`The receiver does not answer on port ${o.unityPort}: look at the editor's console.`); process.exit(1);
        }
    }
    const status = await unityStatus(o);
    say(status ? `receiver up in ${status.project} (Unity ${status.unity})` : 'no receiver: the page will say so');
}

// ---- the local process ----
let queue: Promise<unknown> = Promise.resolve();
/** One piece of work in Unity at a time, in the order asked for. */
const inTurn = <T>(work: () => Promise<T>): Promise<T> => { const next = queue.then(work, work); queue = next.catch(() => {}); return next; };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const pictureUrl = (file: string) => `/lab-link/picture?file=${encodeURIComponent(file)}&t=${Date.now()}`;
const liveDir = path.join(o.outDir, 'live');
const DEFAULT_VIEW = 'form-front';

Bun.serve({
    hostname: '127.0.0.1', port, idleTimeout: 255,
    async fetch(req) {
        const url = new URL(req.url), route = url.pathname.replace(/^\/lab-link\//, '');
        // a page of another origin has no business here; the link's own page comes through its dev server
        const origin = req.headers.get('origin');
        if (origin && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return json({ error: 'not for this caller' }, 403);
        try {
            if (route === 'status') { const receiver = await unityStatus(o); return json({ receiver, project: o.project, views: viewList(), defaultView: DEFAULT_VIEW, outDir: o.outDir }); }
            if (route === 'controls') return json(controlList());
            if (route === 'picture') {
                const file = path.resolve(url.searchParams.get('file') ?? '');
                if (!file.startsWith(path.resolve(o.outDir) + path.sep) || !/\.png$/i.test(file) || !existsSync(file)) return json({ error: 'no such picture' }, 404);
                return new Response(Bun.file(file), { headers: { 'content-type': 'image/png', 'cache-control': 'no-store' } });
            }
            if (req.method !== 'POST') return json({ error: `no ${route} here` }, 404);
            const body = await req.json() as { recipe?: unknown; views?: string[]; maxPx?: number; still?: boolean; name?: string };
            const recipe = checkRecipe(body.recipe);
            if (route === 'values') return json({ recipe, values: recipeValues(recipe) });
            const views = body.views?.length ? body.views : [DEFAULT_VIEW];
            if (route === 'show') {
                const shown = await inTurn(() => show(recipe, setsFor(views, { maxPx: body.maxPx, still: body.still }), liveDir, o, say));
                const { print: _print, ...rest } = shown;
                return json({ ...rest, pictures: shown.pictures.map(p => ({ ...p, url: pictureUrl(p.file) })) });
            }
            if (route === 'save') {
                const saved = await inTurn(() => save(recipe, body.name ?? '', views, o, say));
                return json({ ...saved, pictures: saved.pictures.map(p => ({ ...p, shownUrl: pictureUrl(p.shown), builtUrl: p.built ? pictureUrl(p.built) : '' })) });
            }
            return json({ error: `no ${route} here` }, 404);
        } catch (e) {
            return json({ error: (e as Error).message }, 500);
        }
    },
});
say(`local process on http://127.0.0.1:${port}/lab-link/status`);

// ---- the page ----
if (!args.includes('--no-page')) {
    const vite = Bun.spawn(['bun', 'x', 'vite', '--config', path.join(import.meta.dir, 'vite.config.ts')], {
        cwd: path.join(repo, 'app'), stdout: 'inherit', stderr: 'inherit',
        env: { ...process.env, TREE_LAB_LINK_API_PORT: String(port), TREE_LAB_LINK_PAGE_PORT: String(pagePort) },
    });
    process.on('SIGINT', () => { vite.kill(); process.exit(0); });
    say(`the page: http://localhost:${pagePort}/`);
}
