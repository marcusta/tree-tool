// What differs between Windows and macOS for the tree lab app: the program names, where Unity is, and where a built
// player's own program is. build.ts, client.ts, treegen.ts and lab-link/start.ts take them from here.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

export const isWindows = process.platform === 'win32';
export const isMac = process.platform === 'darwin';
/** The tree-tool repo. */
export const repo = path.resolve(import.meta.dir, '..', '..');
/** The lab's Unity project in this repo (TREE_LAB_LINK_PROJECT or --project names another, such as a private copy). */
export const defaultProject = path.join(repo, 'treelab');

/** A program's file name here: treegen.exe on Windows, treegen elsewhere. */
export const programName = (base: string) => isWindows ? `${base}.exe` : base;
export const TREEGEN = programName('treegen');
/** Is this the compiled generator program (and not `bun scripts/lab-app/treegen.ts`)? */
export const isTreegen = (file: string) => /^treegen(\.exe)?$/i.test(path.basename(file));

/** The player's build target and what the build writes in its folder: TreeLab.exe, or TreeLab.app on a Mac. */
export type Target = 'windows' | 'mac';
export const hostTarget: Target = isMac ? 'mac' : 'windows';
export const playerName = (target: Target = hostTarget) => target === 'mac' ? 'TreeLab.app' : 'TreeLab.exe';
/** Unity's -buildTarget for a target. */
export const unityBuildTarget = (target: Target) => target === 'mac' ? 'OSXUniversal' : 'Win64';

/** The player in a folder, if there is one (of this computer's kind first). */
export function playerIn(dir: string): string | null {
    for (const t of [hostTarget, hostTarget === 'mac' ? 'windows' : 'mac'] as Target[]) if (existsSync(path.join(dir, playerName(t)))) return path.join(dir, playerName(t));
    return null;
}

/** The file to start for a player: TreeLab.exe itself, or the program inside TreeLab.app (its Info.plist names it). */
export function playerProgram(player: string): string {
    if (!player.endsWith('.app')) return player;
    const plist = path.join(player, 'Contents', 'Info.plist');
    const name = existsSync(plist) ? /<key>CFBundleExecutable<\/key>\s*<string>([^<]+)<\/string>/.exec(readFileSync(plist, 'utf8'))?.[1] : undefined;
    return path.join(player, 'Contents', 'MacOS', name ?? path.basename(player, '.app'));
}

/** The Unity version a project wants, and its revision (for Unity Hub's install command). */
export function projectUnity(project: string): { version: string; revision: string } {
    const text = readFileSync(path.join(project, 'ProjectSettings', 'ProjectVersion.txt'), 'utf8');
    return { version: /m_EditorVersion: (\S+)/.exec(text)?.[1] ?? '', revision: /m_EditorVersionWithRevision: \S+ \((\w+)\)/.exec(text)?.[1] ?? '' };
}

/** The folders Unity Hub installs editors in here: its default and the one set in the Hub (secondaryInstallPath.json). */
function hubFolders(): string[] {
    const own = isWindows ? 'C:/Program Files/Unity/Hub/Editor' : isMac ? '/Applications/Unity/Hub/Editor' : path.join(homedir(), 'Unity', 'Hub', 'Editor');
    const settings = isWindows ? path.join(process.env.APPDATA ?? '', 'UnityHub', 'secondaryInstallPath.json')
        : isMac ? path.join(homedir(), 'Library', 'Application Support', 'UnityHub', 'secondaryInstallPath.json')
        : path.join(homedir(), '.config', 'UnityHub', 'secondaryInstallPath.json');
    let chosen = '';
    try { chosen = existsSync(settings) ? String(JSON.parse(readFileSync(settings, 'utf8')) ?? '') : ''; } catch { /* none */ }
    return [...new Set([chosen, own].filter(Boolean))];
}

/** The editor program of a Unity version in a Hub folder. */
const editorIn = (folder: string, version: string) => isMac ? path.join(folder, version, 'Unity.app', 'Contents', 'MacOS', 'Unity')
    : path.join(folder, version, 'Editor', isWindows ? 'Unity.exe' : 'Unity');

/** The Unity editor to run: UNITY_EXE, else the project's version from Unity Hub, else (anyVersion) the newest 6000.*. */
export function unityEditor(version: string, anyVersion = false): string | null {
    if (process.env.UNITY_EXE) return existsSync(process.env.UNITY_EXE) ? process.env.UNITY_EXE : null;
    for (const f of hubFolders()) if (existsSync(editorIn(f, version))) return editorIn(f, version);
    if (!anyVersion) return null;
    const found = hubFolders().flatMap(f => existsSync(f) ? readdirSync(f).filter(v => v.startsWith('6000.')).map(v => editorIn(f, v)) : []).filter(e => existsSync(e)).sort();
    return found.pop() ?? null;
}

const hubProgram = isWindows ? '"C:\\Program Files\\Unity Hub\\Unity Hub.exe"' : isMac ? '"/Applications/Unity Hub.app/Contents/MacOS/Unity Hub"' : 'unityhub';
/** The command that installs a Unity version through Unity Hub here (the Hub must be installed and signed in). The
 *  editor builds a player for its own platform as it comes. */
export function hubInstallCommand(version: string, revision: string): string {
    return `${hubProgram} -- --headless install --version ${version}${revision ? ` --changeset ${revision}` : ''}`;
}
/** The command that adds the module for building the other platform's player (Mac Build Support or Windows Build Support, Mono). */
export function hubModuleCommand(version: string, target: Target): string {
    return `${hubProgram} -- --headless install-modules --version ${version} --module ${target === 'mac' ? 'mac-mono' : 'windows-mono'}`;
}

/** Can Unity build a player for this target here? Its playback engine must be installed beside the editor. */
export function canBuild(editor: string, target: Target): boolean {
    if (target === hostTarget) return true;   // the editor's own platform comes with it (Mono)
    const engines = isMac ? path.join(path.dirname(editor), '..', '..', '..', 'PlaybackEngines') : path.join(path.dirname(editor), 'Data', 'PlaybackEngines');
    const want = target === 'mac' ? 'macstandalonesupport' : 'windowsstandalonesupport';
    return existsSync(engines) && readdirSync(engines).some(d => d.toLowerCase() === want);
}
