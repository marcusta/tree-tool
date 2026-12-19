// Rebuild the lab's pine/grown atlas with the courtyard pine's four CC0 needle pairs.
// Run from the repo root with bun scripts/textures/grown-pine.ts.
import { mkdirSync } from 'node:fs';
import { readLeafSet } from './leaf';
import { writePng, type Plane } from './image';
import { TUFTS, tuftAtlas } from './tuft';
import { toLinear, toSrgb } from './colour';

const sets = [1, 2, 3, 4].map(n => {
    const name = 'bundle-' + n, dir = 'out/grown-pine/' + name;
    const run = Bun.spawnSync([process.execPath, 'scripts/textures/intake.ts', 'leaf',
        '../tree-tool-models/textures/pine/' + name + '.jpeg', '--out', dir, '--request', 'pine/bundle']);
    if (run.exitCode !== 0) throw Error(run.stderr.toString() || run.stdout.toString());
    return readLeafSet(dir);
});
const rules = { ...TUFTS.pine!, perM: 540 };
const atlas = tuftAtlas(sets, rules, { size: 2048, seed: 1, colour: [57, 75, 37] });
// The needles, living and dry, 6% darker in linear light than the first calibration.
for (const c of atlas.albedo.ch.slice(0, 3)) c.d = c.d.map(v => toSrgb(toLinear(v) * 0.94));
const dir = 'packages/trees/atlas/pine-grown';
mkdirSync(dir, { recursive: true });
const grey = (p: Plane) => ({ w: p.w, h: p.h, ch: [p] });
writePng(dir + '/pine.png', atlas.albedo);
writePng(dir + '/pine-normal.png', atlas.normal);
writePng(dir + '/pine-rough.png', grey(atlas.roughness));
writePng(dir + '/pine-ao.png', grey(atlas.ao));
const th = atlas.thickness;
writePng(dir + '/pine-trans.png', grey({ ...th, d: th.d.map(v => 1 - v) }));
// Report the inputs to species.json. One pair has two 50 mm by 1.5 mm needles.
const alpha = atlas.albedo.ch[3]!, px = atlas.size;
for (const s of atlas.sprites) {
    if (s.dry) continue;
    const [u0, v0, u1, v1] = s.rect;
    let x = 0, y = 0;
    for (let i = Math.ceil(u0 * px); i < u1 * px; i++) for (let j = Math.ceil(v0 * px); j < v1 * px; j++) {
        const a = alpha.d[(px - j - 1) * px + i]!;
        x += a * (i / px - s.base[0]);
        y += a * (j / px - s.base[1]);
    }
    console.log(s.id, { pairs: s.leaves, sizeM: s.metres[1], leafAreaM2: s.leaves * 15 / 100000, aimRad: +Math.atan2(x, y).toFixed(3) });
}
