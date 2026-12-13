// The request template: a species sheet in, the words to give an image generator out, with the checks to hold the
// answer against and the intake command for each picture. REQUESTS.md explains the template; sheets.ts holds the species.

import type { BarkColour } from './colour';
import { type BarkPiece, type FoliagePiece, SHEETS, type Sheet, sheet, UNITS, type Unit } from './sheets';

/** The conditions every picture is asked under. They are what lets the intake treat a picture as a measurement. */
export const FIXED = {
    bark: 'Even, soft, shadowless light from the front: no cast shadows, no highlights, no gloss, no perspective, no curve of the trunk, no darkening toward the edges. Bark fills the whole picture: no moss, no lichen, no leaves, no branches, no background, no text. Square, at least 2048 px.',
    normal: 'Now the tangent-space normal map of exactly this picture: every ridge and crack in the same place, OpenGL convention (red = right, green = up), flat areas the colour (128, 128, 255). Same size, nothing else changed.',
    foliage: 'Nothing overlaps it and nothing else is in the picture. Even, soft, shadowless light: no cast shadow, no highlights, no gloss, no water drops. Square, at least 2048 px.',
    white: 'pure white (#FFFFFF)',
    /** For a piece that is itself white, silver or pale grey: a colour no leaf has. */
    blue: 'medium blue (#3060C0)',
    variants: ['an ordinary one', 'another ordinary one', 'a small one', 'a large one', 'a slightly worn one with a small tear or an insect hole', 'a paler one that grew in shade'],
};

const cm = (m: number): string => `${Number((m * 100).toFixed(1))} cm`;
const pale = (text: string): boolean => /white|silver/.test(text);

export function barkPrompt(s: Sheet, p: BarkPiece): string {
    return `Seamless tileable texture of the bark of a ${s.common} (${s.latin}), ${p.where}, unrolled flat and seen straight on: ${p.look}. The picture shows an area about ${cm(p.pictureWidthM)} wide; up in the picture is up the tree. ${FIXED.bark}`;
}

export function foliagePrompt(_s: Sheet, p: FoliagePiece, back = false): string {
    const side = p.unit === 'leaf' || p.unit === 'leaflet' || p.unit === 'frond-leaflet' ? (back ? 'under side up' : 'upper side up') : back ? 'seen from below' : 'seen from above';
    // a look is "shape; colour": the under side keeps the shape and brings its own colour and surface
    const shape = p.look.includes(';') ? p.look.slice(0, p.look.lastIndexOf(';')) : p.look;
    const look = back && p.back ? `${shape}; the under side is ${p.back}` : p.look;
    const ground = back && p.back && pale(p.back) ? FIXED.blue : pale(p.look) ? FIXED.blue : FIXED.white;
    return `One single ${p.subject}, ${side}, lying completely flat on a plain ${ground} background, photographed straight from above with no perspective: ${look}. ${UNITS[p.unit].pose} ${FIXED.foliage}`;
}

export function referencePrompt(s: Sheet): string | undefined {
    return s.reference ? `${s.reference}, lying flat on a plain ${FIXED.white} background, photographed straight from above. Even, soft, shadowless light. Square, at least 2048 px.` : undefined;
}

/** What `--request <species>/<piece>` stands for: `oak/bark-trunk`, `oak/leaf`, `oak/leaf-back`. */
export interface Asked {
    species: { id: string; latin: string; common: string };
    kind: 'bark' | 'foliage';
    piece: string;
    prompt: string;
    unit?: Unit;
    back?: boolean;
    lengthM?: number;
    pictureWidthM?: number;
    radiusM?: number;
    albedoRange?: [number, number];
    reliefM?: number;
    /** The species' bark colour, when this bark piece is one it holds (sheets.ts `barkColour`). */
    barkColour?: BarkColour;
    rules?: string;
}

export function asked(ref: string): Asked {
    const [id, piece] = ref.split('/');
    if (!id || !piece) throw new Error('--request takes <species>/<piece>, as `request <species>` lists them (oak/bark-trunk, oak/leaf, oak/leaf-back)');
    const s = sheet(id);
    const species = { id: s.id, latin: s.latin, common: s.common };
    const all = pieces(s);
    const hit = all.find((a) => a.piece === piece);
    if (!hit) throw new Error(`the ${s.id} sheet has no piece "${piece}" (there are: ${all.map((a) => a.piece).join(', ')})`);
    return { ...hit, species };
}

function pieces(s: Sheet): Omit<Asked, 'species'>[] {
    const out: Omit<Asked, 'species'>[] = [];
    for (const b of s.bark) out.push({ kind: 'bark', piece: `bark-${b.id}`, prompt: barkPrompt(s, b), pictureWidthM: b.pictureWidthM, radiusM: b.radiusM, albedoRange: b.albedoRange, reliefM: b.reliefM, ...(s.barkColour?.pieces.includes(b.id) ? { barkColour: s.barkColour } : {}) });
    for (const f of s.foliage) {
        const rules = s.rules.split(' ')[0];
        out.push({ kind: 'foliage', piece: f.id, prompt: foliagePrompt(s, f), unit: f.unit, lengthM: f.lengthM, rules });
        if (f.backs > 0) out.push({ kind: 'foliage', piece: `${f.id}-back`, prompt: foliagePrompt(s, f, true), unit: f.unit, back: true, lengthM: f.lengthM, rules });
    }
    return out;
}

/** The species' whole request as Markdown: what to generate, the words, the checks, the commands. */
export function requestMarkdown(s: Sheet, pictures = `textures/${s.id}`, out = `intake/${s.id}`): string {
    const L: string[] = [];
    const block = (text: string): void => {
        L.push('', '```text', text, '```', '');
    };
    const run = (text: string): void => {
        L.push('', '```', text, '```', '');
    };
    L.push(`# ${s.common} (${s.latin}${s.swedish ? `, ${s.swedish}` : ''})`, '');
    const nBark = s.bark.length;
    const nFol = s.foliage.reduce((n, f) => n + f.count + f.backs, 0);
    L.push(`Pictures to make: ${nBark} bark with a normal map each (${nBark * 2} pictures), ${nFol} foliage${s.reference ? ', 1 reference' : ''}. Save them in \`${pictures}/\` under the names given.`);
    if (s.notes) L.push('', s.notes);
    L.push('', `Leaves on the twig: ${s.arrangement}. Spray rules: ${s.rules}.`);

    L.push('', '## Bark', '');
    L.push('Check every bark picture against these before converting it; one that misses them goes back:', '');
    for (const c of s.checks.bark) L.push(`- ${c}`);
    for (const b of s.bark) {
        L.push('', `### ${b.id}: ${b.where}`, '', `Save as \`bark-${b.id}.png\`. Shows about ${cm(b.pictureWidthM)} across.`);
        block(barkPrompt(s, b));
        L.push(`Then, in the same conversation, save as \`bark-${b.id}-normal.png\`:`);
        block(FIXED.normal);
        run(`bun scripts/textures/intake.ts bark ${pictures}/bark-${b.id}.png --normal ${pictures}/bark-${b.id}-normal.png --request ${s.id}/bark-${b.id} --picture-width ${b.pictureWidthM}${b.albedoRange ? ` --albedo-range ${b.albedoRange.join(',')}` : ''} --synth 2048 --proof --out ${out}/bark-${b.id}`);
    }

    L.push('## Foliage', '');
    L.push('Check every foliage picture against these before converting it:', '');
    for (const c of s.checks.foliage) L.push(`- ${c}`);
    for (const f of s.foliage) {
        const kind = UNITS[f.unit];
        L.push('', `### ${f.id}: ${kind.shows}`, '', `The unit is a ${f.unit}: ${kind.becomes}. Today: ${kind.today}.`, '');
        L.push(`${f.count} pictures, \`${f.id}-1.png\` to \`${f.id}-${f.count}.png\`, about ${cm(f.lengthM)} long in life. Ask in the same words each time and add one of: ${FIXED.variants.slice(0, f.count).join('; ')}.`);
        block(foliagePrompt(s, f));
        const unitFlag = f.unit === 'leaf' ? '' : ` --unit ${f.unit === 'frond-leaflet' ? 'leaflet' : f.unit}`;
        run(`bun scripts/textures/intake.ts leaf ${pictures}/${f.id}-1.png --request ${s.id}/${f.id}${unitFlag} --length ${f.lengthM} --out ${out}/${f.id}-1`);
        if (f.backs > 0) {
            L.push(`${f.backs} of the under side, \`${f.id}-back-1.png\`${f.backs > 1 ? ` to \`${f.id}-back-${f.backs}.png\`` : ''}${f.backDiffers ? ': the under side of this species cannot be derived from the upper side' : ''}.`);
            block(foliagePrompt(s, f, true));
        }
    }
    const ref = referencePrompt(s);
    if (ref) {
        L.push('', '### reference (not converted)', '', 'Save as `reference.png`. For judging the species and the proportions by eye.');
        block(ref);
    }
    const rules = s.rules.split(' ')[0]!;
    if (rules !== 'none') {
        const first = s.foliage[0]!;
        L.push('## Sprays', '');
        run(`bun scripts/textures/intake.ts spray ${Array.from({ length: Math.min(3, first.count) }, (_, i) => `${out}/${first.id}-${i + 1}`).join(' ')} --rules ${rules} --request ${s.id}/${first.id} --out ${out}/atlas`);
    }
    return L.join('\n').replace(/\n{3,}/g, '\n\n') + '\n';
}

/** One line per species: what it needs and whether the intake takes it today. */
export function listing(): string {
    return SHEETS.map((s) => {
        const units = [...new Set(s.foliage.map((f) => f.unit))].join(', ');
        return `${s.id.padEnd(18)} ${s.latin.padEnd(28)} ${s.region.padEnd(13)} bark: ${s.bark.map((b) => b.id).join(', ').padEnd(24)} foliage: ${units}`;
    }).join('\n');
}
