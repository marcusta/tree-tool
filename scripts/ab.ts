// An A/B comparison in the web lab as a link: tree A is the reference, tree B the one to edit.
//
//   bun scripts/ab.ts pine/young --seed 7 --b whorled.whorlMin=2 --label-b "Two per whorl" --shot bark
//   bun scripts/ab.ts pine/young --a heightM=8 --b-tree pine/full --b-seed 3
//
// Both trees start from the first argument (species/preset) and --seed. --a and --b add slider changes to one tree
// (path=value, repeatable); --a-tree, --a-seed, --b-tree and --b-seed replace its species/preset or seed. --shot picks
// the camera (full, bark, inside, 5, 15, 30), --layout split|scene, --base the lab's address (default the dev server).
// The settings are checked as the lab checks them, so a printed link always opens.
import { exportSettings, type TreeExportSettings } from '../packages/trees/export-settings';
import { compareHash } from '../app/src/link';

const SHOTS = ['full', 'bark', 'inside', '5', '15', '30'];

export interface AbArgs {
    a: TreeExportSettings;
    b: TreeExportSettings;
    shot?: string;
    layout: 'split' | 'scene';
    labelA?: string;
    labelB?: string;
    base: string;
}

export function parseAbArgs(argv: string[]): AbArgs {
    const opts = new Map<string, string[]>();
    const positional: string[] = [];
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i]!;
        if (!arg.startsWith('--')) { positional.push(arg); continue; }
        const value = argv[++i];
        if (value === undefined) throw Error(`${arg} needs a value`);
        opts.set(arg.slice(2), [...(opts.get(arg.slice(2)) ?? []), value]);
    }
    const one = (k: string): string | undefined => opts.get(k)?.at(-1);
    const known = new Set(['seed', 'a', 'b', 'a-tree', 'b-tree', 'a-seed', 'b-seed', 'shot', 'layout', 'label-a', 'label-b', 'base']);
    for (const k of opts.keys()) if (!known.has(k)) throw Error(`Unknown option --${k}`);
    if (positional.length !== 1) throw Error('Give one tree as species/preset, e.g. pine/young');
    const tree = (s: string): [string, string] => {
        const [sp, preset] = s.split('/');
        if (!sp || !preset) throw Error(`Expected species/preset, got ${s}`);
        return [sp, preset];
    };
    const seed = Number(one('seed') ?? 1);
    const side = (key: 'a' | 'b'): TreeExportSettings => {
        const [sp, preset] = tree(one(`${key}-tree`) ?? positional[0]!);
        const changes: Record<string, number> = {};
        for (const kv of opts.get(key) ?? []) {
            const at = kv.indexOf('=');
            if (at < 1) throw Error(`Expected path=value, got ${kv}`);
            changes[kv.slice(0, at)] = Number(kv.slice(at + 1));
        }
        try {
            return exportSettings({ species: sp, preset, seed: Number(one(`${key}-seed`) ?? seed), changes });
        } catch (e) {
            throw Error(`Tree ${key.toUpperCase()}: ${(e as Error).message}`);
        }
    };
    const shot = one('shot');
    if (shot !== undefined && !SHOTS.includes(shot)) throw Error(`--shot is one of ${SHOTS.join(', ')}`);
    const layout = one('layout') ?? 'split';
    if (layout !== 'split' && layout !== 'scene') throw Error('--layout is split or scene');
    return {
        a: side('a'), b: side('b'), shot, layout, labelA: one('label-a'), labelB: one('label-b'),
        base: one('base') ?? 'http://localhost:5190/',
    };
}

export function abUrl(o: AbArgs): string {
    return o.base.replace(/#.*$/, '') + compareHash(o.a, o.b, { layout: o.layout, shot: o.shot, labelA: o.labelA, labelB: o.labelB });
}

if (import.meta.main) {
    try {
        console.log(abUrl(parseAbArgs(process.argv.slice(2))));
    } catch (e) {
        console.error((e as Error).message);
        process.exit(1);
    }
}
