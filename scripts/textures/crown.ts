// The crown's colour in the tree lab: a species' installed pictures drawn by the lab app (scripts/lab-app) and held
// against the species' colour target (sheets.ts `colour`). The atlas check holds the atlas to a colour; this holds what
// comes out of the lab to the crown Marcus pointed at, which is what a person sees.
//
// It runs a tree lab app of its own, without a window, on its own port and on a copy of the species' pictures, so a
// lab somebody has open is left alone. Two renders of each view: with the installed atlas, and with the atlas painted
// black, which shows what the lab's leaf material adds whatever the atlas' colour.

import { cpSync, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { leafPictureFiles } from '../../packages/trees/species';
import { playerIn, playerProgram } from '../lab-app/platform';
import { type CheckReport, crownChecks } from './check';
import { type CrownColours, crownColours, type FoliageColour, minus, type RGB } from './colour';
import { type Picture, readPicture, resizePicture, writePng } from './image';
import { strip } from './render';

/**
 * Where the lab's sun stands from the tree, on the ground (x, z): `TreeLab sun` is turned Euler(55, -40, 0) in
 * scripts/unity-lab/Editor/TreeLab.cs, so it shines from 55 degrees up on this bearing.
 */
const SUN: [number, number] = [0.643, -0.766];

export interface CrownRun {
    species: string;
    target: FoliageColour;
    /** A lab build that is up to date (scripts/lab-app/build.ts --refresh): its folder, TreeLab.exe, or TreeLab.app on a Mac. */
    app: string;
    /** The picture library: `<models>/<species>/` holds the installed pictures. */
    models: string;
    out: string;
    port?: number;
    /** The species' `leafTint` in the generator's species.json; unset when it states none. The lab's leaf material must have this tint and no other. */
    tint?: RGB;
    /** A picture of the crown the target was measured in, for the sheet; `box` is where the crown is in it. */
    reference?: { file: string; box?: [number, number, number, number] };
}

export interface CrownResult {
    report: CheckReport;
    crown: CrownColours;
    bough: CrownColours;
    black: CrownColours;
    /** The crown with the black render taken away: what the atlas' own colour reflects. */
    own: CrownColours;
    reference?: CrownColours;
    files: string[];
}

/** The two views, from the tree's height: the crown from the ground with the sun over the left shoulder, a bough from 4 m. */
export function crownViews(heightM: number): Record<'crown' | 'bough', { eye: number[]; at: number[]; fov: number; widthPx: number; heightPx: number }> {
    const turn = Math.atan2(SUN[1], SUN[0]) + Math.PI / 4;
    const at = (d: number): [number, number] => [Math.cos(turn) * d, Math.sin(turn) * d];
    const far = at(Math.max(10, heightM));
    const near = at(5.2);
    const on = at(1.4);
    return {
        crown: { eye: [far[0], 1.7, far[1]], at: [0, heightM * 0.8, 0], fov: 32, widthPx: 1150, heightPx: 1000 },
        bough: { eye: [near[0], heightM * 0.86, near[1]], at: [on[0], heightM * 0.9, on[1]], fov: 45, widthPx: 1280, heightPx: 960 },
    };
}

/**
 * The file to start for `--app`: a build's folder (the player in it), TreeLab.exe, or TreeLab.app, whose program
 * lies inside it. build.ts writes the player to `treelab/Builds/TreeLab/` in the repo, or to its `--out`.
 */
export function labProgram(app: string): string {
    const none = `no tree lab app at ${app}: --app names a build's folder, TreeLab.exe or TreeLab.app (bun scripts/lab-app/build.ts builds treelab/Builds/TreeLab/; scripts/lab-app/README.md)`;
    if (!existsSync(app)) throw new Error(none);
    const player = statSync(app).isDirectory() && !app.endsWith('.app') ? playerIn(app) : app;
    if (!player) throw new Error(none);
    const program = playerProgram(player);
    if (!existsSync(program)) throw new Error(`${player} holds no program at ${program}`);
    return program;
}

export async function crownInLab(run: CrownRun): Promise<CrownResult> {
    const port = run.port ?? 5199;
    const base = `http://127.0.0.1:${port}`;
    // a species with leafPictures (species.json) is drawn with the atlas beside the player, which this check does not
    // paint black: its second render would show the same crown
    const own = leafPictureFiles(run.species);
    if (own) throw new Error(`${run.species}'s leaves are packages/trees/atlas/${own.leaf} (species.json leafPictures), not the models folder's: the crown check cannot paint them black yet`);
    const from = join(run.models, run.species);
    const atlasFile = join(from, `${run.species}.png`);
    if (!existsSync(atlasFile)) throw new Error(`no installed atlas ${atlasFile}`);
    const program = labProgram(run.app);
    try {
        if ((await fetch(`${base}/status`, { signal: AbortSignal.timeout(800) })).ok) throw new Error(`port ${port} is taken`);
    } catch (e) {
        if ((e as Error).message.includes('is taken')) throw new Error(`a tree lab app already answers on port ${port}: give another --port (the check starts and stops its own)`);
    }
    // the check's own copy of the pictures: the atlas is painted black in it for the second render
    const lib = join(run.out, 'pictures');
    const mine = join(lib, run.species);
    mkdirSync(mine, { recursive: true });
    cpSync(from, mine, { recursive: true });
    const shots = join(run.out, 'shots').replace(/\\/g, '/');
    const post = async (route: string, body: unknown): Promise<any> => {
        const r = await fetch(`${base}/${route}`, { method: 'POST', body: JSON.stringify(body), headers: { 'X-Tree-Lab': '1', 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(300_000) });
        const j = (await r.json()) as { ok?: boolean; error?: string };
        if (!j.ok) throw new Error(`the tree lab app refused ${route}: ${j.error ?? JSON.stringify(j).slice(0, 300)}`);
        return j;
    };
    const app = Bun.spawn([program, '-batchmode', '-treelab-port', String(port), '-treelab-textures', lib.replace(/\\/g, '/'), '-logFile', join(run.out, 'TreeLab.log')], { stdin: 'ignore', stdout: 'ignore', stderr: 'ignore' });
    const files: string[] = [];
    try {
        const t0 = performance.now();
        for (;;) {
            try {
                if ((await fetch(`${base}/status`, { signal: AbortSignal.timeout(1000) })).ok) break;
            } catch { /* not up yet */ }
            if (app.exitCode !== null) throw new Error(`${run.app} ended (exit ${app.exitCode}) before it answered: see ${join(run.out, 'TreeLab.log')}`);
            if (performance.now() - t0 > 180_000) throw new Error(`${run.app} did not answer on port ${port} within 3 minutes`);
            await Bun.sleep(200);
        }
        await post('look', { wind: false, scale: false, leaves: true, lod: -1 });
        const recipe = { species: run.species, preset: run.target.lab.preset, seed: run.target.lab.seed, set: {} };
        const shoot = async (tag: string): Promise<Record<'crown' | 'bough', Picture>> => {
            const shown = await post('show', { recipe });
            const views = crownViews(shown.result?.heightM ?? shown.heightM ?? 12);
            const out = {} as Record<'crown' | 'bough', Picture>;
            for (const name of ['crown', 'bough'] as const) {
                await post('shoot', { ...views[name], name: `${name}${tag}`, outDir: shots });
                const file = join(shots, `camera-${name}${tag}.png`);
                out[name] = readPicture(file);
                files.push(file);
            }
            return out;
        };
        const lit = await shoot('');
        // what the leaf material really multiplies the atlas by, as the player reports its materials
        let labTint: RGB | undefined;
        try {
            const printed = await (await fetch(`${base}/print`, { signal: AbortSignal.timeout(20_000) })).text();
            const m = /material leaves[^"]*?_Tint=([\d.]+),([\d.]+),([\d.]+)/.exec(printed);
            if (m) labTint = [Number(m[1]), Number(m[2]), Number(m[3])];
        } catch { /* a player without /print: the check says so */ }
        const atlas = readPicture(atlasFile);
        for (let k = 0; k < 3; k++) atlas.ch[k]!.d.fill(0);
        writePng(join(mine, `${run.species}.png`), atlas);
        const dark = await shoot('-black');
        const hueOf = run.target.crown.lit;
        const crown = crownColours(lit.crown, undefined, hueOf);
        const bough = crownColours(lit.bough, undefined, hueOf);
        const black = crownColours(dark.crown);
        const ownPic = minus(lit.crown, dark.crown);
        const own = crownColours(ownPic, undefined, hueOf);
        let reference: CrownColours | undefined;
        const cells: Picture[] = [];
        if (run.reference) {
            const ref = readPicture(run.reference.file);
            reference = crownColours(ref, run.reference.box, hueOf);
            cells.push(ref);
        }
        cells.push(lit.crown, ownPic, dark.crown, lit.bough, minus(lit.bough, dark.bough));
        const sheet = join(run.out, 'crown.png');
        writePng(sheet, strip(cells.map((p) => fit(p, 720))));
        files.push(sheet);
        const report = crownChecks(`${run.species}/${run.target.lab.preset}`, run.target, crown, bough, black, { lab: labTint, species: run.tint });
        report.sheet = {
            file: 'crown.png',
            cells: [...(run.reference ? ['the reference picture'] : []), 'the lab\'s crown', 'the same with the black render taken away: the atlas\' own colour in the lab\'s light', 'the atlas painted black: what the lab\'s leaf material adds', 'a bough from 4 m', 'the bough with the black render taken away'],
        };
        writeFileSync(join(run.out, 'crown-check.json'), JSON.stringify({ ...report, target: run.target, measured: { crown, bough, black, own, ...(reference ? { reference } : {}) }, leafTint: { lab: labTint ?? null, species: run.tint ?? null }, app: run.app, recipe }, null, 2) + '\n');
        files.push(join(run.out, 'crown-check.json'));
        return { report, crown, bough, black, own, reference, files };
    } finally {
        try {
            await post('quit', {});
        } catch { /* gone already */ }
        await Promise.race([app.exited, Bun.sleep(5000)]);
        if (app.exitCode === null) app.kill();
    }
}

/** A picture scaled to a height, its proportions kept, without its alpha. */
const fit = (p: Picture, h: number): Picture => resizePicture({ w: p.w, h: p.h, ch: p.ch.slice(0, 3) }, Math.round((p.w / p.h) * h), h);
