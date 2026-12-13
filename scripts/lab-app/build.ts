// Builds the tree lab app's parts and puts them where they run.
//
//   bun scripts/lab-app/build.ts [--project <lab project>] [--player] [--out <folder>] [--compare <Assets/.../tree.prefab>] [--models <folder>]
//   bun scripts/lab-app/build.ts --refresh [--out <folder>] [--models <folder>]
//
// --refresh: an existing player brought up to date without Unity, after a change in packages/trees (or anything else
// the generator is built from) or an install into the picture library: the generator program built again and put
// beside it, its pictures made the library's (changed files copied, files the library no longer has taken away).
// A running app from that folder is told to load them (POST /reload: the generator started again, the shown tree
// built again); its panel keeps the sliders it started with, so new controls show after a restart. A second or two.
//
// Always:
//   1. the generator program: scripts/lab-app/treegen.ts as one file, out/lab-app/treegen.exe (bun build --compile)
//   2. the app's Unity scripts (scripts/unity-lab-app) into <project>/Assets/TreeToolLabApp, and the Tree Tool shader
//      graphs (scripts/engine-unity.ts) into <project>/Assets/TreeTool/Shaders (a shader change needs --player)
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
// Beside every treegen.exe it places it writes treegen.json: the commit, the generator's input files with their
// hashes, the repo and the library, which the program compares against at run time (`about`; the app's /status
// `build`, its panel, and treegen's own command say when a build is behind).
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const flag = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
const repo = path.resolve(import.meta.dir, '..', '..');
const project = path.resolve(flag('project') ?? process.env.TREE_LAB_LINK_PROJECT ?? 'C:/gspro_courses/TreeLabLink');
const models = path.resolve(flag('models') ?? path.join(repo, '..', 'tree-tool-models', 'models'));
const say = (text: string) => console.log(`[lab-app] ${text}`);
const refresh = args.includes('--refresh');
const t00 = performance.now();
if (!existsSync(path.join(project, 'Assets', 'TreeToolLab', 'TreeLab.unity'))) { console.error(`${project} is not a tree lab project (no Assets/TreeToolLab/TreeLab.unity).`); process.exit(1); }
const playerDir = flag('out') ? path.resolve(flag('out')!) : path.join(project, 'Builds', 'TreeLab');
if (refresh && !existsSync(path.join(playerDir, 'TreeLab.exe'))) { console.error(`No player in ${playerDir} to refresh (--out names it; a first build needs --player).`); process.exit(1); }

// 1. the generator program, and what it is built from
const exe = path.join(repo, 'out', 'lab-app', 'treegen.exe');
mkdirSync(path.dirname(exe), { recursive: true });
const built = Bun.spawnSync(['bun', 'build', '--compile', 'scripts/lab-app/treegen.ts', '--outfile', exe], { cwd: repo, stdout: 'pipe', stderr: 'pipe' });
if (built.exitCode !== 0) { console.error(built.stdout.toString() + built.stderr.toString()); process.exit(1); }
say(`generator program: ${exe} (${(statSync(exe).size / 1048576).toFixed(0)} MB)`);
const git = (...a: string[]) => Bun.spawnSync(['git', ...a], { cwd: repo, stdout: 'pipe', stderr: 'pipe' }).stdout.toString().trim();
const meta = (await Bun.build({ entrypoints: [path.join(repo, 'scripts', 'lab-app', 'treegen.ts')], target: 'bun', metafile: true } as Parameters<typeof Bun.build>[0] & { metafile: boolean }) as unknown as { metafile: { inputs: Record<string, unknown> } }).metafile;
const inputs = Object.keys(meta.inputs).filter(f => !f.includes('node_modules')).map(f => path.relative(repo, path.resolve(f)).replace(/\\/g, '/')).sort();
const dirtyNow = new Set(git('status', '--porcelain', '--', ...inputs).split(/\r?\n/).filter(Boolean).map(l => l.slice(3).trim()));
const stampText = JSON.stringify({
    commit: git('rev-parse', '--short=7', 'HEAD'), uncommitted: inputs.filter(f => dirtyNow.has(f)), builtAt: new Date().toISOString(),
    repo: repo.replace(/\\/g, '/'), library: models.replace(/\\/g, '/'),
    inputs: Object.fromEntries(inputs.map(f => [f, Bun.hash(readFileSync(path.join(repo, f))).toString(16)])),
}, null, 1) + '\n';

// 2. the Unity scripts
let changed = 0;
for (const part of refresh ? [] : ['Runtime', 'Editor']) {
    const from = path.join(repo, 'scripts', 'unity-lab-app', part), to = path.join(project, 'Assets', 'TreeToolLabApp', part);
    mkdirSync(to, { recursive: true });
    for (const f of readdirSync(from)) {
        const text = readFileSync(path.join(from, f));
        if (existsSync(path.join(to, f)) && readFileSync(path.join(to, f)).equals(text)) continue;
        writeFileSync(path.join(to, f), text);
        changed++;
    }
}
if (!refresh) say(`${changed} script file(s) changed in ${path.join(project, 'Assets', 'TreeToolLabApp')}`);
// and the Tree Tool shader graphs as this repo writes them (scripts/engine-unity.ts), so the player draws with the
// shaders an export carries; the Tree Height default stays the one the project's graph holds (scripts/lab.ts writes
// the graphs with the height of the tree it last built, and every material sets its own)
if (!refresh) {
    const { leavesGraph, barkGraph } = await import('../engine-unity');
    let graphs = 0;
    for (const [file, make] of [['TreeToolLeaves.shadergraph', leavesGraph], ['TreeToolBark.shadergraph', barkGraph]] as const) {
        const to = path.join(project, 'Assets', 'TreeTool', 'Shaders', file);
        const held = existsSync(to) ? readFileSync(to, 'utf8') : '';
        const height = Number(held.match(/"m_Name": "Tree Height"[\s\S]*?"m_Value": ([\d.]+)/)?.[1] ?? 10);
        const text = make(height);
        if (held === text) continue;
        mkdirSync(path.dirname(to), { recursive: true });
        writeFileSync(to, text);
        graphs++;
    }
    say(`${graphs} shader graph(s) changed in ${path.join(project, 'Assets', 'TreeTool', 'Shaders')}`);
}

// 3. the generator and the pictures where the app looks for them
const same = (a: string, b: string) => existsSync(a) && existsSync(b) && statSync(a).size === statSync(b).size && readFileSync(a).equals(readFileSync(b));
function pictureFiles(dir: string): Map<string, string[]> {
    const out = new Map<string, string[]>();
    for (const sp of existsSync(dir) ? readdirSync(dir) : []) {
        if (!statSync(path.join(dir, sp)).isDirectory()) continue;
        const files = readdirSync(path.join(dir, sp)).filter(f => f.startsWith(sp) && /\.(png|jpg|json)$/i.test(f));
        if (files.length) out.set(sp, files);
    }
    return out;
}
function beside(dir: string) {
    mkdirSync(dir, { recursive: true });
    const to = path.join(dir, 'treegen.exe');
    // a running app holds its treegen.exe: it can be renamed, not written; the old one goes at the next refresh
    for (const f of readdirSync(dir)) if (/^treegen\.old-\d+\.exe$/.test(f)) try { unlinkSync(path.join(dir, f)); } catch { /* still running */ }
    if (!same(exe, to)) {
        try { cpSync(exe, to); }
        catch { renameSync(to, path.join(dir, `treegen.old-${Date.now()}.exe`)); cpSync(exe, to); }
    }
    writeFileSync(path.join(dir, 'treegen.json'), stampText);
    let n = 0, gone = 0;
    const lib = pictureFiles(models), here = pictureFiles(path.join(dir, 'models'));
    for (const [species, files] of lib) for (const f of files) {
        const from = path.join(models, species, f), into = path.join(dir, 'models', species, f);
        if (same(from, into)) continue;
        mkdirSync(path.dirname(into), { recursive: true });
        cpSync(from, into);
        n++;
    }
    for (const [species, files] of here) for (const f of files) {
        if (lib.get(species)?.includes(f)) continue;
        rmSync(path.join(dir, 'models', species, f), { force: true });
        gone++;
    }
    say(`treegen.exe and ${n} new picture file(s) in ${dir}${gone ? `, ${gone} the library no longer has taken away` : ''}`);
}
beside(path.join(project, 'TreeLabApp'));
if (flag('compare')) writeFileSync(path.join(project, 'TreeLabApp', 'compare.txt'), flag('compare')! + '\n');

// the player
if (args.includes('--player') && !refresh) {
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

// a running app from that folder loads the new generator and pictures
if (existsSync(path.join(playerDir, 'TreeLab.exe'))) {
    const ports = [...new Set([5194, 5195, 5196, Number(process.env.TREE_LAB_PORT ?? 5194)])];
    for (const port of ports) {
        try {
            const st = await (await fetch(`http://127.0.0.1:${port}/status`, { signal: AbortSignal.timeout(1500) })).json() as { generator?: string };
            if (!st.generator || path.resolve(path.dirname(st.generator)) !== path.resolve(playerDir)) continue;
            const r = await (await fetch(`http://127.0.0.1:${port}/reload`, { method: 'POST', body: '{}', headers: { 'X-Tree-Lab': '1' }, signal: AbortSignal.timeout(120_000) })).json() as { ok?: boolean; error?: string };
            say(r.ok ? `the app running on port ${port} loaded them` : `the app running on port ${port} could not load them (${r.error}): restart it`);
        } catch { /* nothing there, or an app from before /reload */ }
    }
}
if (refresh) say(`refreshed in ${((performance.now() - t00) / 1000).toFixed(1)} s`);
