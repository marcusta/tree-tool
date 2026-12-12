// Builds the tree lab app's parts and puts them where they run.
//
//   bun scripts/lab-app/build.ts [--project <lab project>] [--player] [--out <folder>] [--compare <Assets/.../tree.prefab>] [--models <folder>]
//
// Always:
//   1. the generator program: scripts/lab-app/treegen.ts as one file, out/lab-app/treegen.exe (bun build --compile)
//   2. the app's Unity scripts (scripts/unity-lab-app) into <project>/Assets/TreeToolLabApp
//   3. treegen.exe and the species' pictures into <project>/TreeLabApp, where the app finds them in the editor's play mode
// With --player (the project must not be open in Unity): the Windows player, <project>/Builds/TreeLab/TreeLab.exe,
// through TreeLabAppBuild.BuildFromCommandLine; --compare puts a built tree into it to compare a shown tree with.
// Whenever <project>/Builds/TreeLab/TreeLab.exe exists, treegen.exe and the pictures are put beside it.
// --out: another folder for the player than <project>/Builds/TreeLab (a running app holds its own files: build the
// next one beside it).
//
// The lab project is a Unity 6 HDRP project with the tree lab in it (Assets/TreeToolLab/TreeLab.unity, the Tree Tool
// shader graphs in Assets/TreeTool/Shaders): default C:/gspro_courses/TreeLabLink or TREE_LAB_LINK_PROJECT.
// --models: the folder of species folders (default ../tree-tool-models/models). Only pictures whose licence allows
// passing them on may go into an app that is shared.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const flag = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
const repo = path.resolve(import.meta.dir, '..', '..');
const project = path.resolve(flag('project') ?? process.env.TREE_LAB_LINK_PROJECT ?? 'C:/gspro_courses/TreeLabLink');
const models = path.resolve(flag('models') ?? path.join(repo, '..', 'tree-tool-models', 'models'));
const say = (text: string) => console.log(`[lab-app] ${text}`);
if (!existsSync(path.join(project, 'Assets', 'TreeToolLab', 'TreeLab.unity'))) { console.error(`${project} is not a tree lab project (no Assets/TreeToolLab/TreeLab.unity).`); process.exit(1); }

// 1. the generator program
const exe = path.join(repo, 'out', 'lab-app', 'treegen.exe');
mkdirSync(path.dirname(exe), { recursive: true });
const built = Bun.spawnSync(['bun', 'build', '--compile', 'scripts/lab-app/treegen.ts', '--outfile', exe], { cwd: repo, stdout: 'pipe', stderr: 'pipe' });
if (built.exitCode !== 0) { console.error(built.stdout.toString() + built.stderr.toString()); process.exit(1); }
say(`generator program: ${exe} (${(statSync(exe).size / 1048576).toFixed(0)} MB)`);

// 2. the Unity scripts
let changed = 0;
for (const part of ['Runtime', 'Editor']) {
    const from = path.join(repo, 'scripts', 'unity-lab-app', part), to = path.join(project, 'Assets', 'TreeToolLabApp', part);
    mkdirSync(to, { recursive: true });
    for (const f of readdirSync(from)) {
        const text = readFileSync(path.join(from, f));
        if (existsSync(path.join(to, f)) && readFileSync(path.join(to, f)).equals(text)) continue;
        writeFileSync(path.join(to, f), text);
        changed++;
    }
}
say(`${changed} script file(s) changed in ${path.join(project, 'Assets', 'TreeToolLabApp')}`);

// 3. the generator and the pictures where the app looks for them
function beside(dir: string) {
    mkdirSync(dir, { recursive: true });
    cpSync(exe, path.join(dir, 'treegen.exe'));
    let n = 0;
    for (const species of existsSync(models) ? readdirSync(models) : []) {
        if (!statSync(path.join(models, species)).isDirectory()) continue;
        for (const f of readdirSync(path.join(models, species))) {
            if (!f.startsWith(species) || !/\.(png|jpg|json)$/i.test(f)) continue;
            const from = path.join(models, species, f), to = path.join(dir, 'models', species, f);
            if (existsSync(to) && statSync(to).size === statSync(from).size && statSync(to).mtimeMs >= statSync(from).mtimeMs) continue;
            mkdirSync(path.dirname(to), { recursive: true });
            cpSync(from, to);
            n++;
        }
    }
    say(`treegen.exe and ${n} new picture file(s) in ${dir}`);
}
beside(path.join(project, 'TreeLabApp'));
if (flag('compare')) writeFileSync(path.join(project, 'TreeLabApp', 'compare.txt'), flag('compare')! + '\n');

// the player
const playerDir = flag('out') ? path.resolve(flag('out')!) : path.join(project, 'Builds', 'TreeLab');
if (args.includes('--player')) {
    if (existsSync(path.join(project, 'Temp', 'UnityLockfile'))) {
        console.error(`${project} is open in Unity: close it, or build there with Tools > Tree Tool > Lab app > Build Windows player and run this again without --player.`);
        process.exit(1);
    }
    const version = /m_EditorVersion: (\S+)/.exec(readFileSync(path.join(project, 'ProjectSettings', 'ProjectVersion.txt'), 'utf8'))?.[1];
    const unity = process.env.UNITY_EXE ?? `C:/Program Files/Unity/Hub/Editor/${version}/Editor/Unity.exe`;
    if (!existsSync(unity)) { console.error(`No Unity editor at ${unity} (UNITY_EXE names it).`); process.exit(1); }
    const log = path.join(project, 'Logs', 'TreeLabApp-build.log');
    say(`building the player with ${unity} (log: ${log}) ...`);
    const t0 = performance.now();
    const r = Bun.spawnSync([unity, '-batchmode', '-quit', '-projectPath', project, '-logFile', log,
        '-executeMethod', 'TreeTool.LabApp.EditorTools.TreeLabAppBuild.BuildFromCommandLine', ...(flag('out') ? ['-treelab-out', playerDir] : []), ...(flag('compare') ? ['-treelab-compare', flag('compare')!] : [])], { stdout: 'inherit', stderr: 'inherit' });
    say(`Unity ended with ${r.exitCode} after ${((performance.now() - t0) / 1000).toFixed(0)} s`);
    if (r.exitCode !== 0) {
        // a batch run that ends on compile errors leaves its lock behind: the project would look open the next time
        rmSync(path.join(project, 'Temp', 'UnityLockfile'), { force: true });
        const errors = [...new Set(readFileSync(log, 'utf8').split(/\r?\n/).filter(l => /error CS\d+/.test(l)))];
        console.error(`The player build failed: see ${log}${errors.length ? `\n${errors.slice(0, 12).join('\n')}${errors.length > 12 ? `\n... and ${errors.length - 12} more` : ''}` : ''}`);
        process.exit(1);
    }
}
if (existsSync(path.join(playerDir, 'TreeLab.exe'))) {
    beside(playerDir);
    const size = (dir: string): number => readdirSync(dir).reduce((sum, f) => { const p = path.join(dir, f), s = statSync(p); return sum + (s.isDirectory() ? size(p) : s.size); }, 0);
    const of = (p: string) => existsSync(p) ? (statSync(p).isDirectory() ? size(p) : statSync(p).size) : 0;
    const mb = (n: number) => Number((n / 1048576).toFixed(1));
    console.log(JSON.stringify({ player: playerDir.replace(/\\/g, '/'), totalMB: mb(size(playerDir)), treegenMB: mb(of(path.join(playerDir, 'treegen.exe'))), modelsMB: mb(of(path.join(playerDir, 'models'))),
        unityMB: mb(size(playerDir) - of(path.join(playerDir, 'treegen.exe')) - of(path.join(playerDir, 'models'))) }, null, 1));
}
