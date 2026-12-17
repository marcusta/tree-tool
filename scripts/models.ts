// The tree-tool-models repo's check and index, run by its workflow with this repo checked out beside it:
//
//   bun scripts/models.ts check <models dir>                 every models/<id>/ checked; exit 1 on any error
//   bun scripts/models.ts index <models dir> --out <file>    the same check, then index.json for the app
//
// A model is a folder of files (packages/trees/models.ts says which and what they must be).
// A folder with <id>.json and no model.json is a species' pictures instead: the leaf atlas, bark and their maps that
// the generator, the tree lab app and the exports draw that species with (scripts/textures/intake.ts install writes
// them; the lab build copies them). It is checked here (checkSpecies) and is not a model in the index.
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { checkModel, imageSize, indexEntry, MODEL_LICENSES, MODEL_LIMITS, type ModelIndex } from '../packages/trees/models';
import { leafPictureFiles } from '../packages/trees/species';

const [command, dir, ...rest] = process.argv.slice(2);
if ((command !== 'check' && command !== 'index') || !dir) {
    console.error('bun scripts/models.ts check <models dir> | index <models dir> --out <file>');
    process.exit(2);
}
const out = rest.indexOf('--out') >= 0 ? rest[rest.indexOf('--out') + 1] : undefined;
if (command === 'index' && !out) { console.error('index needs --out <file>'); process.exit(2); }

/** The leaf pictures of a species folder. */
const SPECIES_LEAVES = (id: string) => [`${id}.png`, `${id}-normal.png`, `${id}-rough.png`, `${id}-ao.png`, `${id}-trans.png`];
/** The pictures a species must have to be drawn (as scripts/lab-app/treegen.ts asks for them). A species whose
 *  species.json gives leafPictures takes its leaves from tree-tool's packages/trees/atlas: its folder has bark only. */
const SPECIES_REQUIRED = (id: string) => [...(leafPictureFiles(id) ? [] : SPECIES_LEAVES(id).slice(0, 3)), `${id}-bark.jpg`, `${id}-bark-normal.jpg`, `${id}-bark-rough.png`];
const SPECIES_PX = 4096;
/** A licence as written ('CC0 1.0', 'CC0-1.0') as the id MODEL_LICENSES uses. */
const licenceId = (l: unknown) => typeof l === 'string' ? l.trim().replace(/\s+/g, '-') : '';

/** A species' pictures: its own <id>* files only, a licence that allows passing them on (its own, and each bark set's
 *  in barkSets), the six pictures a species is drawn with, PNG or JPEG up to 4096 px and 10 MB. */
function checkSpecies(id: string, files: Record<string, Uint8Array>): string[] {
    const errors: string[] = [];
    let meta: { license?: unknown; barkSets?: Record<string, { license?: unknown }> } = {};
    try { meta = JSON.parse(new TextDecoder().decode(files[`${id}.json`]!)); } catch { return [`${id}.json is not JSON`]; }
    const allowed = Object.keys(MODEL_LICENSES).join(', ');
    if (!(licenceId(meta.license) in MODEL_LICENSES)) errors.push(`${id}.json: license is ${JSON.stringify(meta.license ?? null)}, not one of ${allowed}`);
    for (const [set, s] of Object.entries(meta.barkSets ?? {})) if (!(licenceId(s?.license) in MODEL_LICENSES)) errors.push(`${id}.json: bark set ${set}'s license is ${JSON.stringify(s?.license ?? null)}, not one of ${allowed}`);
    for (const f of SPECIES_REQUIRED(id)) if (!files[f]) errors.push(`${f} is missing`);
    const atlas = leafPictureFiles(id);
    if (atlas) for (const f of SPECIES_LEAVES(id)) if (files[f]) errors.push(`${f}: ${id}'s leaves are tree-tool's packages/trees/atlas/${atlas.leaf.replace(/\.png$/, '')}* (species.json leafPictures); remove it`);
    for (const [name, bytes] of Object.entries(files)) {
        if (!name.startsWith(id)) { errors.push(`${name}: a species folder holds only its own ${id}* files`); continue; }
        if (bytes.length > MODEL_LIMITS.fileBytes) errors.push(`${name}: ${(bytes.length / 1048576).toFixed(1)} MB, at most ${MODEL_LIMITS.fileBytes / 1048576}`);
        if (name.endsWith('.json')) continue;
        const size = imageSize(bytes);
        if (!size) errors.push(`${name}: not a PNG or JPEG`);
        else if (size.width > SPECIES_PX || size.height > SPECIES_PX) errors.push(`${name}: ${size.width} x ${size.height}, at most ${SPECIES_PX} px`);
    }
    return errors;
}

const index: ModelIndex = { version: 1, models: [] };
let failed = 0;
const ids = readdirSync(dir).filter(name => !name.startsWith('.') && statSync(path.join(dir, name)).isDirectory()).sort();
for (const id of ids) {
    const folder = path.join(dir, id);
    const files: Record<string, Uint8Array> = {};
    const nested: string[] = [];
    for (const name of readdirSync(folder)) {
        if (statSync(path.join(folder, name)).isDirectory()) nested.push(name);
        else files[name] = new Uint8Array(readFileSync(path.join(folder, name)));
    }
    if (!files['model.json'] && files[`${id}.json`]) {
        const errors = checkSpecies(id, files);
        if (nested.length) errors.push(`no folders inside a species folder: ${nested.join(', ')}`);
        if (errors.length) {
            failed++;
            console.log(`✗ ${id} (species pictures)`);
            for (const e of errors) console.log(`    ${e}`);
            if (process.env.GITHUB_ACTIONS) for (const e of errors) console.log(`::error file=${path.join(dir, id, `${id}.json`).replace(/\\/g, '/')}::${e}`);
        } else console.log(`✓ ${id}: species pictures (${Object.keys(files).length} files)`);
        continue;
    }
    const { model, errors } = checkModel(id, files);
    if (nested.length) errors.push(`no folders inside a model: ${nested.join(', ')}`);
    if (errors.length || !model) {
        failed++;
        console.log(`✗ ${id}`);
        for (const e of errors) console.log(`    ${e}`);
        // GitHub shows these on the pull request's files
        if (process.env.GITHUB_ACTIONS) for (const e of errors) console.log(`::error file=${path.join(dir, id, 'model.json').replace(/\\/g, '/')}::${e}`);
        continue;
    }
    console.log(`✓ ${id}: ${model.name} (${model.license})`);
    index.models.push(indexEntry(id, model, files));
}
console.log(`${ids.length - failed} of ${ids.length} folders pass`);
if (failed) process.exit(1);
if (command === 'index') {
    mkdirSync(path.dirname(out!), { recursive: true });
    writeFileSync(out!, JSON.stringify(index, null, 1) + '\n');
    console.log(`wrote ${out}`);
}
