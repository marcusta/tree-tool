// Local TreeLab preview. Keep the experimental atlas out of the shared model library.
import { copyFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { readPicture, writePng } from './image';

const root = 'out/courtyard', library = '../tree-tool-models';
const dir = join(root, 'models/pine'), atlas = join(root, 'atlas');
mkdirSync(dir, { recursive: true });

function intake(...args: string[]) {
    const run = Bun.spawnSync([process.execPath, 'scripts/textures/intake.ts', ...args, '--request', 'pine/bundle'],
        { stdout: 'inherit', stderr: 'inherit' });
    if (run.exitCode !== 0) throw new Error('Pine texture intake failed');
}

const bundles = [1, 2, 3, 4].map(n => {
    const name = 'bundle-' + n, out = join(root, name);
    intake('leaf', join(library, 'textures/pine', name + '.jpeg'), '--out', out);
    return out;
});
intake('spray', ...bundles, '--rules', 'pine', '--out', atlas);

const pine = join(library, 'models/pine');
for (const file of readdirSync(pine)) {
    if (file.startsWith('pine-bark')) copyFileSync(join(pine, file), join(dir, file));
}
for (const [source, target] of Object.entries({ albedo: 'pine', normal: 'pine-normal', roughness: 'pine-rough', ao: 'pine-ao' })) {
    copyFileSync(join(atlas, source + '.png'), join(dir, target + '.png'));
}
// As in install.ts, white in the transmission map means a thin layer.
const th = readPicture(join(atlas, 'thickness.png')).ch[0]!;
writePng(join(dir, 'pine-trans.png'), { w: th.w, h: th.h, ch: [{ ...th, d: th.d.map(v => 1 - v) }] });
