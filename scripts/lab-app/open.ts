// Starts the built tree lab app with its window: <project>/Builds/TreeLab/TreeLab.exe, or TreeLab.app on a Mac.
//
//   bun scripts/lab-app/open.ts [--project <lab project>] [--out <player folder>]
//
// It returns once the app is started; the app keeps running. To start it without a window, or to send it commands,
// use the treegen program beside it (scripts/lab-app/README.md).
import path from 'node:path';
import { defaultProject, isMac, playerIn, playerProgram } from './platform';

const args = process.argv.slice(2);
const flag = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
const project = path.resolve(flag('project') ?? process.env.TREE_LAB_LINK_PROJECT ?? defaultProject);
const dir = flag('out') ? path.resolve(flag('out')!) : path.join(project, 'Builds', 'TreeLab');
const player = playerIn(dir);
if (!player) { console.error(`No tree lab app in ${dir}: build it with bun run lab:build.`); process.exit(1); }
const cmd = isMac && player.endsWith('.app') ? ['open', player] : [playerProgram(player), '-logFile', path.join(dir, 'TreeLab.log')];
Bun.spawn(cmd, { stdio: ['ignore', 'ignore', 'ignore'], cwd: dir }).unref();
console.log(`[lab-app] started ${player}`);
