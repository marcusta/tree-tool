// The leaf pictures each way out takes (species.json leafPictures): scripts/engine.ts copies the atlas' needles for
// the Scots pine even when the textures folder holds older ones, and the tree-tool-models check refuses a species
// folder that holds leaf pictures for a species with leafPictures. Run: bun test scripts/leaves.test.ts
import { describe, expect, test } from 'bun:test';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const repo = path.resolve(import.meta.dir, '..');
const atlas = path.join(repo, 'packages/trees/atlas');
const run = (args: string[]) => Bun.spawnSync([process.execPath, ...args], { cwd: repo, stdout: 'pipe', stderr: 'pipe' });
const text = (r: ReturnType<typeof run>) => r.stdout.toString() + r.stderr.toString();

/** A pine species folder with bark from atlas/pine-grown under the plain names, and, with `oldLeaves`, a stale
 *  needle picture of its own under pine.png. */
function pineFolder(oldLeaves: boolean): string {
    const dir = mkdtempSync(path.join(tmpdir(), 'leaves-')), pine = path.join(dir, 'pine');
    mkdirSync(pine);
    for (const [from, to] of [['pine-bark-lower.jpg', 'pine-bark.jpg'], ['pine-bark-lower-normal.jpg', 'pine-bark-normal.jpg'], ['pine-bark-lower-rough.png', 'pine-bark-rough.png']] as const)
        copyFileSync(path.join(atlas, 'pine-grown', from), path.join(pine, to));
    writeFileSync(path.join(pine, 'pine.json'), JSON.stringify({ name: 'pine', license: 'CC0-1.0' }));
    if (oldLeaves) for (const f of ['pine.png', 'pine-normal.png', 'pine-rough.png']) copyFileSync(path.join(atlas, 'pine-grown', 'pine-bark-lower-rough.png'), path.join(pine, f));
    return dir;
}

describe('leaf pictures on the way out', () => {
    test('engine.ts gives the pine the atlas needles, not the textures folder\'s', () => {
        const models = pineFolder(true), out = mkdtempSync(path.join(tmpdir(), 'leaves-out-'));
        const r = run(['scripts/engine.ts', 'pine/full', '--textures', path.join(models, 'pine'), '--out', out]);
        expect(r.exitCode, text(r)).toBe(0);
        for (const f of ['pine.png', 'pine-normal.png', 'pine-rough.png'])
            expect(Buffer.compare(readFileSync(path.join(out, 'textures', f)), readFileSync(path.join(atlas, 'pine-grown', f)))).toBe(0);
    }, 120000);

    test('the models check refuses needle pictures in models/pine and accepts the folder without them', () => {
        const bad = run(['scripts/models.ts', 'check', pineFolder(true)]);
        expect(bad.exitCode).toBe(1);
        expect(text(bad)).toContain('pine.png: pine\'s leaves are tree-tool\'s packages/trees/atlas/pine-grown/pine*');
        const good = run(['scripts/models.ts', 'check', pineFolder(false)]);
        expect(good.exitCode, text(good)).toBe(0);
    });
});
