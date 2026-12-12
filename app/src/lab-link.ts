/**
 * The lab link: the page as the control panel of the Unity 6 tree lab. Loaded only in the page scripts/lab-link/start.ts
 * serves (its Vite config adds this file); the published page never has it.
 *
 * When a slider is let go (or the species, preset or seed changes), the tree's recipe goes to the link's local process
 * (/lab-link/show), which makes the tree as the engine export does, shows it in the lab project and sends back the
 * lab's picture of it: shown here beside the three.js view, with a button per fixed lab view. Save writes the tree
 * through the lab's own run (FBX, materials, prefab) with its recipe beside it. With no lab open the page works as ever.
 *
 * The recipe is read from the page (`__tree.settings()`, which main.ts keeps for tests): nothing in main.ts knows
 * about the lab.
 */
export {};

interface Settings { species: string; preset: string; seed: number; changes: Record<string, number> }
interface View { view: string; set: string; shot: string }
interface Status { receiver: { project: string; unity: string } | null; project: string; views: View[]; defaultView: string }
interface Level { total: number; wood: number; leaves: number }
interface Shown {
    heightM: number; triangles: Record<string, Level>; bytes: number;
    ms: { generator: number; pack: number; transfer: number; unityWait: number; unityRead: number; meshes: number; tangents: number; objects: number; picture: number; total: number; materialsBuilt?: number };
    pictures: { name: string; url: string; lod: number }[];
}
interface Saved { name: string; prefab: string; folder: string; project: string; differences: string[]; pictures: { view: string; shownUrl: string; builtUrl: string }[] }

const tree = () => (window as unknown as { __tree?: { settings: () => Settings } }).__tree;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] => {
    const e = Object.assign(document.createElement(tag), props);
    e.append(...kids);
    return e;
};
async function ask<T>(route: string, body?: unknown): Promise<T> {
    const r = await fetch(`/lab-link/${route}`, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const reply = await r.json() as T & { error?: string };
    if (!r.ok || reply.error) throw Error(reply.error ?? `${route}: ${r.status}`);
    return reply;
}

document.head.append(el('style', {}, `
    #lab { flex: 1; min-width: 0; display: flex; flex-direction: column; background: #20262b; color: #e8e8e4; border-left: 1px solid #999; }
    #lab-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; padding: 5px 8px; background: #2c3338; }
    #lab-bar b { margin-right: 4px; }
    #lab-bar select, #lab-bar input { background: #fff; }
    #lab-views { display: flex; flex-wrap: wrap; gap: 3px; }
    #lab button { padding: 1px 7px; }
    #lab button.on { background: #1f5f2f; color: #fff; border-color: #1f5f2f; }
    #lab-stage { flex: 1; min-height: 0; position: relative; }
    #lab-picture { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
    #lab-stage.busy #lab-picture { opacity: .55; }
    #lab-note { position: absolute; left: 8px; top: 6px; right: 8px; font-size: 12px; text-shadow: 0 0 3px #000; white-space: pre-wrap; pointer-events: none; }
    #lab-numbers { font: 11px/1.45 ui-monospace, monospace; padding: 4px 8px; background: #2c3338; white-space: pre-wrap; }
    #lab-save { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; padding: 5px 8px; background: #2c3338; border-top: 1px solid #444; }
    #lab-save input { width: 150px; }
    #lab-saved { font-size: 12px; white-space: pre-wrap; flex-basis: 100%; }
    #lab-saved.bad { color: #ffb0a0; }
    @media (max-width: 760px) { #lab { height: 60vh; flex: none; border-left: 0; } }
`));

const setSel = el('select', { title: 'The lab\'s shot sets (scripts/lab-sets.json)' });
const viewButtons = el('div', { id: 'lab-views' });
const state = el('span', { className: 'muted' });
const picture = el('img', { id: 'lab-picture', alt: '' });
const note = el('div', { id: 'lab-note' });
const stage = el('div', { id: 'lab-stage' }, picture, note);
const numbers = el('div', { id: 'lab-numbers' });
const nameIn = el('input', { type: 'text', placeholder: 'name, e.g. park-oak-3', title: 'Saved as Assets/TreeTool/Trees/lab_<name>_s<seed> in the lab project' });
const saveBtn = el('button', { type: 'button', title: 'Write this tree through the lab\'s own run: FBX, materials and prefab, with its recipe beside it' }, 'Save tree');
const savedOut = el('div', { id: 'lab-saved' });
const lab = el('div', { id: 'lab' },
    el('div', { id: 'lab-bar' }, el('b', {}, 'Unity lab'), setSel, viewButtons, state),
    stage, numbers,
    el('div', { id: 'lab-save' }, nameIn, saveBtn, savedOut));
lab.dataset.testid = 'lab';
document.getElementById('view')!.after(lab);

let status: Status | null = null;
let view = '';
/** The recipe and view the picture on screen shows, and whether a request is out. */
let shownKey = '', busy = false, dragging = false;

const recipe = () => { const s = tree()!.settings(); return { species: s.species, preset: s.preset, seed: s.seed, set: s.changes }; };
const key = () => `${JSON.stringify(recipe())} ${view}`;

function renderViews(): void {
    if (!status) return;
    const sets = [...new Set(status.views.map(v => v.set))];
    if (!setSel.options.length) for (const s of sets) setSel.add(new Option(s, s));
    const set = status.views.find(v => v.view === view)?.set ?? sets[0]!;
    setSel.value = set;
    viewButtons.replaceChildren(...status.views.filter(v => v.set === set).map(v => {
        const b = el('button', { type: 'button', className: v.view === view ? 'on' : '' }, v.shot);
        b.dataset.view = v.view;
        b.onclick = () => { view = v.view; renderViews(); void send(); };
        return b;
    }));
}
setSel.onchange = () => { view = status!.views.find(v => v.set === setSel.value)!.view; renderViews(); void send(); };

const level = (l: Level) => `${l.total} (wood ${l.wood}, leaves ${l.leaves})`;

/** The current tree to Unity, unless its picture is already shown; the latest change wins when several pile up. */
async function send(): Promise<void> {
    if (!status?.receiver || !tree() || busy || dragging || key() === shownKey) return;
    const sending = key(), t0 = performance.now();
    busy = true;
    stage.classList.add('busy');
    state.textContent = 'in Unity...';
    try {
        const r = await ask<Shown>('show', { recipe: recipe(), views: [view], maxPx: 1400, still: true });
        const p = r.pictures[0];
        if (p) { await new Promise<void>(done => { picture.onload = picture.onerror = () => done(); picture.src = p.url; }); }
        const ms = Math.round(performance.now() - t0);
        note.textContent = '';
        numbers.textContent = [
            `slider to picture ${ms} ms: generator ${r.ms.generator}, tangents ${r.ms.tangents}, to Unity ${r.ms.pack + r.ms.transfer + r.ms.unityWait + r.ms.unityRead}, meshes ${r.ms.meshes + r.ms.objects}, picture ${r.ms.picture}`
                + (r.ms.materialsBuilt ? ` (the species' materials built first: ${(r.ms.materialsBuilt / 1000).toFixed(0)} s)` : ''),
            `triangles ${Object.entries(r.triangles).map(([k, l]) => `${k} ${level(l)}`).join(' · ')}`,
            `height ${r.heightM} m · drawn LOD${p?.lod ?? '?'} · ${(r.bytes / 1e6).toFixed(1)} MB of mesh`,
        ].join('\n');
        lab.dataset.shown = JSON.stringify({ view, ms: { ...r.ms, page: ms }, triangles: r.triangles });
        shownKey = sending;
        state.textContent = '';
    } catch (e) {
        note.textContent = (e as Error).message;
        state.textContent = 'failed';
        shownKey = sending;   // not again until something changes
    } finally {
        busy = false;
        stage.classList.remove('busy');
    }
    if (key() !== shownKey) void send();
}

saveBtn.onclick = async () => {
    if (!status?.receiver || !tree()) return;
    saveBtn.disabled = true;
    savedOut.className = '';
    savedOut.textContent = 'building in Unity (FBX import, materials, prefab)...';
    try {
        const s = await ask<Saved>('save', { recipe: recipe(), name: nameIn.value.trim(), views: [view] });
        savedOut.className = s.differences.length ? 'bad' : '';
        savedOut.textContent = `saved ${s.prefab} in ${s.project}\nrecipe, run.json and pictures: ${s.folder}\n`
            + (s.differences.length ? `the built tree differs from the shown one:\n  ${s.differences.join('\n  ')}` : 'the built tree has the shown tree\'s triangles, bounds, LOD group and material values');
        const p = s.pictures[0];
        if (p?.builtUrl) picture.src = p.builtUrl;
        lab.dataset.saved = JSON.stringify(s);
    } catch (e) {
        savedOut.className = 'bad';
        savedOut.textContent = (e as Error).message;
    } finally {
        saveBtn.disabled = false;
    }
};

async function connect(): Promise<void> {
    try {
        status = await ask<Status>('status');
        if (!view) view = status.views.some(v => v.view === status!.defaultView) ? status.defaultView : status.views[0]?.view ?? '';
        renderViews();
        saveBtn.disabled = !status.receiver;
        if (status.receiver) { if (state.textContent?.startsWith('no ')) state.textContent = ''; void send(); }
        else { state.textContent = 'no lab open in Unity'; note.textContent = `Open ${status.project} in Unity (bun scripts/lab-link/start.ts does it); the page works without it.`; }
    } catch {
        status = null;
        state.textContent = 'no lab link';
        saveBtn.disabled = true;
    }
}

// A slider being dragged sends nothing; letting it go does. Everything else that changes the tree (species, preset,
// seed, Another, Reset, a shared model) is caught by looking at the recipe after any change or click in the panel.
const panel = document.getElementById('panel')!;
panel.addEventListener('pointerdown', e => { if ((e.target as HTMLElement).matches?.('input[type=range]')) dragging = true; }, true);
for (const type of ['pointerup', 'pointercancel', 'change'] as const) window.addEventListener(type, () => { dragging = false; setTimeout(() => void send(), 30); }, true);
for (const type of ['click', 'input', 'keyup'] as const) panel.addEventListener(type, () => setTimeout(() => void send(), 60), true);
setInterval(() => { if (!status?.receiver) void connect(); else void send(); }, 1500);
void connect();
