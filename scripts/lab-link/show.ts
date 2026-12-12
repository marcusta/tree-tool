// A recipe in, the tree shown in the Unity 6 tree lab, pictures and numbers out as JSON: the lab link from a shell.
//
//   bun scripts/lab-link/show.ts <species>/<preset> [--seed <n>] [--set <path>=<value>]... [--views <view>[,<view>...]]
//       [--out <folder>] [--max-px <n>] [--still] [--save <name>] [--project <path>] [--port <n>] [--textures <folder>]
//   bun scripts/lab-link/show.ts --controls [<species>/<preset> [--seed <n>] [--set ...]]
//   bun scripts/lab-link/show.ts --views
//
// The lab project (default C:/gspro_courses/TreeLabLink, or TREE_LAB_LINK_PROJECT) must be open in Unity with the
// receiver in it: bun scripts/lab-link/start.ts does both. A view is `<set>-<shot>` of scripts/lab-sets.json, or
// `<set>` for all of a set's shots (default form-front); --views alone lists them. --set is engine.ts' --set: any
// number or boolean of the preset's parameters. --max-px caps a picture's longer side (the lab's own sizes without
// it). --still draws the tree without wind. --save <name> also writes the tree through the lab's own run (the FBX,
// materials and prefab scripts/lab.ts builds, as Assets/TreeTool/Trees/lab_<name>_s<seed> in the lab project) with
// recipe.json beside it, and says how the shown tree differs from the built one (`differences`: empty = the same).
// --controls prints the species, their presets and the sliders of packages/trees/controls.ts; with a recipe also
// every value --set can name.
//
// Prints one JSON object: { recipe, heightM, triangles (per level: total, wood, leaves), ms (generator, pack, transfer,
// meshes, tangents, objects, picture, total), pictures: [{ name, file, width, height, lod }] } and with --save `saved`.
import path from 'node:path';
import { checkRecipe, controlList, recipeValues } from './tree';
import { DEFAULTS, save, setsFor, show, viewList, type LinkOptions } from './link';

const args = process.argv.slice(2);
const value = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
const withValue = ['seed', 'set', 'views', 'out', 'max-px', 'save', 'project', 'port', 'textures'];
const target = args.find((a, i) => !a.startsWith('--') && !withValue.includes(args[i - 1]?.slice(2) ?? ''));
const print = (o: unknown) => console.log(JSON.stringify(o, null, 1));

function recipeFromArgs() {
    const [speciesId, preset] = (target ?? '').split('/');
    const set: Record<string, number | boolean> = {};
    args.forEach((a, i) => {
        if (a !== '--set') return;
        const raw = args[i + 1] ?? '', eq = raw.indexOf('=');
        if (eq <= 0) throw Error(`--set takes <path>=<value>, not '${raw}'`);
        const text = raw.slice(eq + 1).trim();
        set[raw.slice(0, eq).trim()] = text === 'true' ? true : text === 'false' ? false : Number(text);
    });
    return checkRecipe({ species: speciesId, preset, seed: Number(value('seed') ?? 1), set });
}

try {
    if (args.includes('--views') && value('views') === undefined) print(viewList());
    else if (args.includes('--controls')) print(target ? { ...controlList(), recipe: recipeFromArgs(), values: recipeValues(recipeFromArgs()) } : controlList());
    else if (!target) {
        console.error('Usage: bun scripts/lab-link/show.ts <species>/<preset> [--seed <n>] [--set <path>=<value>]... [--views <view>,...] [--out <folder>] [--max-px <n>] [--still] [--save <name>]\n       bun scripts/lab-link/show.ts --controls [<species>/<preset>] | --views');
        process.exit(1);
    } else {
        const o: LinkOptions = { ...DEFAULTS, ...(value('project') ? { project: value('project')! } : {}), ...(value('port') ? { unityPort: Number(value('port')) } : {}), ...(value('textures') ? { textures: value('textures') } : {}) };
        const recipe = recipeFromArgs();
        const views = (value('views') ?? 'form-front').split(',').filter(Boolean);
        const log = (line: string) => console.error(line);
        const name = value('save');
        if (args.includes('--save') && !name) throw Error('--save takes a name');
        const out = path.resolve(value('out') ?? path.join(o.outDir, 'shown'));
        const shown = await show(recipe, setsFor(views, { maxPx: value('max-px') ? Number(value('max-px')) : undefined, still: args.includes('--still') ? true : undefined }), out, o, log);
        const { print: _print, ...rest } = shown;
        print({ ...rest, ...(name ? { saved: await save(recipe, name, views, o, log) } : {}) });
    }
} catch (e) {
    console.error((e as Error).message);
    process.exit(1);
}
