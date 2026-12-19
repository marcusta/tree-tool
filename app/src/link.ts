// A tree in the page's address: `#species=pine&preset=windswept&seed=7&limbs.windBias=0.6[&model=<id>]`. The same
// settings build the same tree everywhere, so the link is all there is to share when no picture of one's own is in it.
// `model` names a shared model whose pictures and shader profile come along.
//
// An A/B comparison adds the frozen tree A under `a.`: `a.species=pine&a.preset=young&a.seed=7&a.whorled.whorlMin=2`,
// with `ab=split` (two views side by side) or `ab=scene` (both trees in one view), the camera shot `ab.shot=bark`
// and the names `ab.la=Original&ab.lb=Thicker`. The keys without a prefix are tree B, the one being edited.
import { exportSettings, type TreeExportSettings } from '@tree-tool/trees/export-settings';

const FIXED = new Set(['species', 'preset', 'seed', 'model']);
const A = 'a.';

export type AbLayout = 'split' | 'scene';

export interface AbLink {
    a: TreeExportSettings;
    layout: AbLayout;
    shot?: string;
    labelA?: string;
    labelB?: string;
}

function putTree(q: URLSearchParams, s: TreeExportSettings, prefix: string): void {
    q.set(`${prefix}species`, s.species);
    q.set(`${prefix}preset`, s.preset);
    q.set(`${prefix}seed`, String(s.seed));
    for (const key of Object.keys(s.changes).sort()) q.set(prefix + key, String(s.changes[key]));
}

export function toHash(s: TreeExportSettings, model?: string, ab?: AbLink): string {
    const q = new URLSearchParams();
    putTree(q, s, '');
    if (model) q.set('model', model);
    if (ab) {
        q.set('ab', ab.layout);
        if (ab.shot) q.set('ab.shot', ab.shot);
        if (ab.labelA) q.set('ab.la', ab.labelA);
        if (ab.labelB) q.set('ab.lb', ab.labelB);
        putTree(q, ab.a, A);
    }
    return '#' + q.toString();
}

/** A comparison's address: tree B, the one to edit, held against the reference tree A. */
export function compareHash(a: TreeExportSettings, b: TreeExportSettings, o: Partial<Omit<AbLink, 'a'>> = {}): string {
    return toHash(b, undefined, { layout: 'split', ...o, a });
}

const isAbKey = (key: string): boolean => key === 'ab' || key.startsWith('ab.') || key.startsWith(A);

function readTree(q: URLSearchParams, prefix: string): TreeExportSettings {
    const changes: Record<string, number> = {};
    for (const [key, value] of q) {
        if (prefix ? !key.startsWith(prefix) : isAbKey(key)) continue;
        const name = key.slice(prefix.length);
        if (!FIXED.has(name)) changes[name] = Number(value);
    }
    return exportSettings({ species: q.get(`${prefix}species`), preset: q.get(`${prefix}preset`), seed: Number(q.get(`${prefix}seed`) ?? 1), changes });
}

/** The settings in a hash, checked; undefined when there are none or they do not make a tree. */
export function fromHash(hash: string): { settings?: TreeExportSettings; model?: string; ab?: AbLink; error?: string } {
    const q = new URLSearchParams(hash.replace(/^#/, ''));
    const model = q.get('model') ?? undefined;
    if (!q.has('species')) return { model };
    let settings: TreeExportSettings;
    try {
        settings = readTree(q, '');
    } catch (e) {
        return { model, error: (e as Error).message };
    }
    if (!q.has(`${A}species`)) return { model, settings };
    try {
        const ab: AbLink = { a: readTree(q, A), layout: q.get('ab') === 'scene' ? 'scene' : 'split' };
        const shot = q.get('ab.shot'), la = q.get('ab.la'), lb = q.get('ab.lb');
        if (shot) ab.shot = shot;
        if (la) ab.labelA = la;
        if (lb) ab.labelB = lb;
        return { model, settings, ab };
    } catch (e) {
        return { model, settings, error: `Tree A: ${(e as Error).message}` };
    }
}
