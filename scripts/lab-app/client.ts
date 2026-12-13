// The agent's command for the tree lab app: a thin client of the app's own HTTP API (the same commands its panel
// uses). Part of the generator program (treegen.ts), so one file is both.
//
//   treegen show <species>/<preset> [--seed <n>] [--set <path>=<value>]... [--views <view>,...] [--out <folder>]
//           [--max-px <n>] [--still]
//       The tree shown in the app and shot from the lab's views: one JSON object with the pictures' files, the
//       triangles per level and the times.
//   treegen save <species>/<preset> [--seed ..] [--set ..]... --out <folder> [--name <file name>]
//       The tree exported for Unity 6 (FBX, tree.json, pictures, shader graphs; recipe.json beside them).
//   treegen status | controls | views | quit
//   treegen values <species>/<preset> [--seed ..] [--set ..]...
//   treegen fit <species>/<preset> --height <m> [--width <m>] [--branches-from <m>] [--seed ..] [--set ..]...
//       Size first, without the app: the recipe for a tree of those measures, and asked against built (size.ts).
//
//   treegen look [--scale on|off] [--leaves on|off] [--wind on|off] [--lod <n>|auto]
//       How the app shows the tree from now on (its panel's switches): the scale beside it (a staff, a person, the
//       level lines and the numbers), the wood alone, no wind, one detail level forced. Without flags: the look as
//       it is. The views `scale` and `scale-bare` of show are the lab's scale pictures of the tree.
//
//   treegen view [--from <side>] [--turn 45|-45] [--height low|level|high|top] [--distance <m>]
//       Where the window's camera stands round the tree, turned to its middle: the side (front, front-right, right,
//       back-right, back, back-left, left, front-left; front: where the scale's reader stands), or a turn of so
//       many degrees round the tree to the right (to the next whole step), the height (low: a person's eye, 1.7 m up; level: the middle's height; high: 35 degrees
//       above; top: straight over) and the metres to the tree's middle. What is left out stays. Without flags:
//       where it stands now, also in words (name: "front-right, low, 30.0 m").
//
//   treegen seeds <species>/<preset> [--from <seed>] [--count 12] [--seeds 3,9,40] [--max-px 260] [--out <dir>]
//       The recipe at many seeds (the size and --set flags as for show): a small picture of each, seed-<n>.png, and
//       all of them on one sheet, seeds.png, each with its seed in its corner. The last seed stays shown.
//
//   treegen keep [--name <label>] | treegen keep --drop
//       The shown tree kept: a copy stands to its left while other trees are shown (one at a time).
//   treegen compare [--out <file>] [--max-px 1600]
//       The kept tree and the shown one side by side in one picture.
//   treegen press another|gallery|gallery-next|gallery-earlier|gallery-close|keep|swap|drop
//       One of the panel's buttons pressed, for the person at the window (not in a windowless app).
//
//   --height <m> --width <m> --branches-from <m>
//       with show and save: the tree fitted to these measures first (how tall, how wide a crown, how high the
//       lowest branch leaves the stem); any of them may be left out. The reply's `fit` tells asked against built.
//
//   --port <n>        the app's port (default 5194, or TREE_LAB_PORT)
//   --app <player>    start the app when none answers (default: TreeLab.exe, or TreeLab.app on a Mac, beside this program)
//   --headless        when starting it: no window (-batchmode); with --exit it is closed again after the command
//
// Every command that talks to the app first asks it whether its build is behind (GET /build): a generator older than
// the repo's, or pictures that differ from the library's. If so it prints one line saying what and how to bring it up
// to date (build.ts --refresh) to stderr, and the reply carries it as `outOfDate`.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { checkRecipe, type Recipe } from '../lab-link/tree';
import { fitSize, type Size } from './size';
import { playerIn, playerName, playerProgram } from './platform';

export async function client(args: string[]): Promise<number> {
    const flag = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
    const port = Number(flag('port') ?? process.env.TREE_LAB_PORT ?? 5194), base = `http://127.0.0.1:${port}`;
    const command = args[0];
    if (!command || command === '--help' || command === 'help') {
        console.log('treegen show|save|values <species>/<preset> [--seed n] [--set path=value]... [--height m] [--width m] [--branches-from m] [--views a,b] [--out folder] [--max-px n] [--still]\ntreegen fit <species>/<preset> --height m [--width m] [--branches-from m] [--seed n] [--set path=value]...   (no app needed)\ntreegen seeds <species>/<preset> [--from n] [--count 12] [--seeds a,b,c] [--max-px 260] [--out dir]\ntreegen keep [--name label] | keep --drop\ntreegen compare [--out file] [--max-px 1600]\ntreegen view [--from front|front-right|right|...] [--turn 45|-45] [--height low|level|high|top] [--distance m]\ntreegen look [--scale on|off] [--leaves on|off] [--wind on|off] [--lod n|auto]\ntreegen status|controls|views|quit   [--port n] [--app TreeLab.exe|TreeLab.app] [--headless] [--exit]');
        return command ? 0 : 1;
    }
    const call = async (route: string, body?: unknown, timeoutS = 300): Promise<any> => {
        const r = await fetch(`${base}/${route}`, body === undefined ? { signal: AbortSignal.timeout(5000) }
            : { method: 'POST', body: JSON.stringify(body), headers: { 'X-Tree-Lab': '1', 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(timeoutS * 1000) });
        return r.json();
    };
    const recipe = (): Recipe => {
        const target = args.slice(1).find(a => !a.startsWith('--') && a.includes('/'));
        if (!target) throw Error(`${command} takes <species>/<preset>`);
        const [species, preset] = target.split('/') as [string, string];
        const set: Record<string, number | boolean> = {};
        args.forEach((a, i) => {
            if (a !== '--set') return;
            const raw = args[i + 1] ?? '', eq = raw.indexOf('=');
            if (eq <= 0) throw Error(`--set takes <path>=<value>, not '${raw}'`);
            const text = raw.slice(eq + 1).trim();
            set[raw.slice(0, eq).trim()] = text === 'true' ? true : text === 'false' ? false : Number(text);
        });
        return { species, preset, seed: Number(flag('seed') ?? 1), set };
    };
    /** The asked measures: --height, --width, --branches-from; undefined when none is given. */
    const size = (): Size | undefined => {
        const out: Size = {};
        for (const [name, key] of [['height', 'heightM'], ['width', 'crownWidthM'], ['branches-from', 'branchesFromM']] as const) {
            const text = flag(name);
            if (text === undefined) continue;
            if (!Number.isFinite(Number(text))) throw Error(`--${name} takes metres, not '${text}'`);
            out[key] = Number(text);
        }
        return Object.keys(out).length ? out : undefined;
    };

    if (command === 'fit') {
        // no app in this one: the generator in this program builds and measures
        try {
            const fit = fitSize(checkRecipe(recipe()), size());
            if (!fit) throw Error('fit takes at least one of --height, --width, --branches-from');
            console.log(JSON.stringify({ ok: true, recipe: fit.recipe, rows: fit.rows, derived: fit.derived, built: fit.built, normal: fit.normal, rounds: fit.rounds, ms: fit.ms }, null, 1));
            return 0;
        } catch (e) { console.log(JSON.stringify({ ok: false, error: (e as Error).message }, null, 1)); return 1; }
    }

    const up = async () => { try { return (await call('status')).ok === true; } catch { return false; } };

    let started: ReturnType<typeof Bun.spawn> | null = null, startMs = 0;
    if (!(await up())) {
        const player = flag('app') ?? playerIn(path.dirname(process.execPath)) ?? path.join(path.dirname(process.execPath), playerName());
        const exe = playerProgram(player);
        if (command === 'quit') { console.log(JSON.stringify({ ok: true, running: false })); return 0; }
        if (!existsSync(exe)) { console.error(`No tree lab app answers on port ${port}, and there is no ${exe} to start (--app names it).`); return 1; }
        const t0 = performance.now();
        started = Bun.spawn([exe, ...(args.includes('--headless') ? ['-batchmode'] : []), '-treelab-port', String(port), '-logFile', path.join(path.dirname(player), 'TreeLab.log'), ...(args.includes('--headless') ? [] : ['-screen-width', '1600', '-screen-height', '900', '-screen-fullscreen', '0'])], { stdin: 'ignore', stdout: 'ignore', stderr: 'ignore', windowsHide: false, detached: true } as never);
        started.unref();   // the app stays when this command ends
        while (!(await up())) {
            if (started.exitCode !== null) { console.error(`${exe} ended (exit ${started.exitCode}) before it answered: see TreeLab.log beside it.`); return 1; }
            if (performance.now() - t0 > 180_000) { console.error(`${exe} did not answer on port ${port} within 3 minutes.`); return 1; }
            await Bun.sleep(100);
        }
        startMs = Math.round(performance.now() - t0);
    }


    // a picture taken with old parts must not pass unseen
    let outOfDate: string | null = null;
    if (command !== 'quit') {
        try {
            const r = await fetch(`${base}/build`, { signal: AbortSignal.timeout(60_000) });
            const b = await r.json() as { ok?: boolean; stale?: boolean; line?: string; error?: string };
            if (b.ok && b.stale) outOfDate = b.line ?? 'this lab build is out of date';
            else if (!b.ok && /no \/build here/.test(b.error ?? '')) outOfDate = `the tree lab app on port ${port} is older than the check for an out-of-date build: bring it up to date (bun scripts/lab-app/build.ts --refresh --out <its folder>, or a player build)`;
        } catch { /* no answer: the command's own call says so */ }
        if (outOfDate) console.error(`[treegen] ${outOfDate}`);
    }

    let reply: any;
    try {
        if (command === 'status' || command === 'controls') reply = await call(command);
        else if (command === 'views') { const c = await call('controls'); reply = [...c.views, ...(c.scaleViews ?? []).map((view: string) => ({ view, scale: true }))]; }
        else if (command === 'quit') reply = await call('quit', {});
        else if (command === 'values') reply = await call('values', { recipe: recipe() });
        else if (command === 'look') {
            const look: Record<string, boolean | number> = {};
            for (const name of ['scale', 'leaves', 'wind']) {
                const v = flag(name);
                if (v === undefined) continue;
                if (v !== 'on' && v !== 'off') throw Error(`--${name} takes on or off, not '${v}'`);
                look[name] = v === 'on';
            }
            const lod = flag('lod');
            if (lod !== undefined) {
                if (lod !== 'auto' && !Number.isInteger(Number(lod))) throw Error(`--lod takes a level's number or auto, not '${lod}'`);
                look.lod = lod === 'auto' ? -1 : Number(lod);
            }
            reply = await call('look', look);
        }
        else if (command === 'view') {
            const view: Record<string, string | number> = {};
            if (flag('from') !== undefined) view.from = flag('from')!;
            if (flag('height') !== undefined) view.height = flag('height')!;
            const turn = flag('turn');
            if (turn !== undefined) {
                if (!Number(turn)) throw Error(`--turn takes degrees (45, -45), not '${turn}'`);
                view.turn = Number(turn);
            }
            const far = flag('distance');
            if (far !== undefined) {
                if (!(Number(far) > 0)) throw Error(`--distance takes metres, not '${far}'`);
                view.distance = Number(far);
            }
            reply = await call('view', view);
        }
        else if (command === 'seeds') {
            const list = flag('seeds')?.split(',').filter(Boolean).map(Number);
            if (list?.some(n => !Number.isInteger(n) || n < 0)) throw Error(`--seeds takes whole numbers with commas between, not '${flag('seeds')}'`);
            reply = await call('gallery', {
                recipe: recipe(), size: size(), ...(list ? { seeds: list } : { from: Number(flag('from') ?? recipe().seed), count: Number(flag('count') ?? 12) }),
                px: Number(flag('max-px') ?? 260), dir: path.resolve(flag('out') ?? 'treelab-seeds').replace(/\\/g, '/'),
            });
        }
        else if (command === 'press') reply = await call('panel', { name: args[1] ?? '' });
        else if (command === 'keep') reply = await call('keep', args.includes('--drop') ? { drop: true } : { name: flag('name') ?? '' });
        else if (command === 'compare') reply = await call('compare', { file: path.resolve(flag('out') ?? 'treelab-compare.png').replace(/\\/g, '/'), maxPx: Number(flag('max-px') ?? 1600) });
        else if (command === 'show') reply = await call('show', {
            recipe: recipe(), size: size(), views: (flag('views') ?? 'form-front').split(',').filter(Boolean), maxPx: flag('max-px') ? Number(flag('max-px')) : 0, still: args.includes('--still'),
            outDir: path.resolve(flag('out') ?? 'treelab-pictures').replace(/\\/g, '/'),
        });
        else if (command === 'save') {
            if (!flag('out')) throw Error('save needs --out <folder>');
            reply = await call('save', { recipe: recipe(), size: size(), out: path.resolve(flag('out')!).replace(/\\/g, '/'), name: flag('name') ?? '' });
        } else throw Error(`No command '${command}' (show, save, values, fit, look, seeds, keep, compare, press, status, controls, views, quit)`);
    } catch (e) {
        reply = { ok: false, error: (e as Error).message };
    }
    if (started) {
        reply = { ...reply, app: { started: true, headless: args.includes('--headless'), startMs } };
        if (args.includes('--exit')) {
            try { await call('quit', {}); } catch { /* it is gone */ }
            for (let i = 0; i < 100 && await up(); i++) await Bun.sleep(100);   // until it no longer answers
        }
    }
    if (outOfDate && reply && typeof reply === 'object' && !Array.isArray(reply)) reply = { ...reply, outOfDate };
    console.log(JSON.stringify(reply, null, 1));
    return reply?.ok === false ? 1 : 0;
}
