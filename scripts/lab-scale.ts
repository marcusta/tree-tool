// What stands beside a tree in the lab for scale, and its numbers: a staff in bands, a person 1.80 m tall (a golf
// ball beside a small part), a line and a label at each level (height, first branch, lowest leaves, the stem's
// width), the crown's width, and a panel of numbers. Laid out here as bars, labels, props and a panel in Unity
// coordinates; drawn by scripts/unity-lab/Editor/TreeLab.cs (BuildScale) in the lab project and by
// scripts/unity-lab-app/Runtime/TreeLabScale.cs in the tree lab app. Used by scripts/lab.ts and scripts/lab-app.

type V = [number, number, number];
const vcross = (a: number[], b: number[]): V => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];

export type Joint = { name: string; at: number[]; along: number[]; out: number[]; radiusM: number; parentRadiusM: number; gapM: number; meshGapM?: Record<string, number | null>; face?: number[] };
export type Counted = Record<string, { joints: number; open: number; worstM: number; worst: string | null }>;
export type CardGaps = Record<string, { drawn: number; medianGapM: number | null; worstGapM: number | null }>;
export type Measures = { heightM: number; crown: { baseM: number; widestM: number; acrossM: number; meanM: number; hullUnity: number[][] } | null; firstBranchM: number | null; firstBranch: string | null;
    trunk: { atM: number; diameterM: number; centreUnity: number[] }[]; branches: Record<string, number>; cards: number; triangles: Record<string, { wood: number; leaves: number }>;
    /** Left out by the tree lab app, which does not look for open feet while a slider is being moved. */
    joints?: Counted; cardGaps?: CardGaps };
export type Part = { only: string; spec: string; kind: string; id: string; on: string; parent: string | null; lengthM: number; branches: number; leafTwigs: number; cards: number; move: number[]; anchor: number[];
    lock?: { offM: number; nearest: { id: string; offM: number } }; footRadiusM: number; parentRadiusM: number; joints: Counted; cardGaps: CardGaps; triangles: Record<string, { wood: number; leaves: number }>; unity: { min: number[]; max: number[]; own: { min: number[]; max: number[]; points: number[][] }; foot: number[]; joints: Joint[]; frame?: Record<string, number[]> } };

// ---- what stands beside the tree for scale, and the numbers ----
export type Bar = { from: number[]; to: number[]; width: number; color: string };
export type Label = { at: number[]; text: string; size: number; anchor: string };
export type Overlay = { forward: number[]; bars: Bar[]; labels: Label[]; props: { kind: string; at: number[]; size: number }[];
    panel: { at: number[]; size: number; title: string; keys: string[]; values: string[]; valueOffset: number } };
/** The front camera's azimuth: the side the staff and the numbers are read from. */
export const SCALE_AZ = -18.5;
/** A letter's mean width, in text sizes. */
const CHAR = 0.5;
const count = (n: number) => Math.round(n).toLocaleString('en').replace(/,/g, ' ');
const mmText = (m: number | null | undefined) => m === null || m === undefined ? '-' : `${(m * 1000).toFixed(m < 0.0095 ? 1 : 0)} mm`;
const levelNames = (o: Record<string, unknown>) => Object.keys(o).filter(n => n.startsWith('LOD'));
/** The staff, the person, the lines and the panel for what stands in the lab (a tree by its measures, or one part
 *  of it), read from azimuth `azDeg` under the panel's `title`, and the room they take: s along the picture's width, y up, and how far towards the camera the tree or part reaches. */
export function sceneScale(azDeg: number, measures: Measures | undefined, part: Part | undefined, title: string): { overlay: Overlay; s: [number, number]; y: [number, number]; depth: number; middle: number; at: (s: number, y: number, d?: number) => number[] } | undefined {
    if (!measures) return undefined;
    const az = azDeg * Math.PI / 180, dir: V = [Math.cos(az), 0, Math.sin(az)], forward: V = [-dir[0], 0, -dir[2]];
    const right = vcross([0, 1, 0], forward);
    const at = (s: number, y: number, d = 0) => [right[0] * s + dir[0] * d, y, right[2] * s + dir[2] * d].map(x => Number(x.toFixed(4)));
    const sOf = (p: number[]) => p[0]! * right[0] + p[2]! * right[2], dOf = (p: number[]) => p[0]! * dir[0] + p[2]! * dir[2];
    const span = (v: number[]): [number, number] => [Math.min(...v), Math.max(...v)];
    // what is measured: the part's own vertices, or the tree's crown outline (its stem where it has no leaves)
    const stem = measures.trunk[0], stemS = stem ? sOf([stem.centreUnity[0]!, 0, stem.centreUnity[1]!]) : 0;
    const flat = part ? part.unity.own.points : (measures.crown?.hullUnity ?? [[-1, -1], [1, 1]]).map(p => [p[0]!, 0, p[1]!]);
    const [sMin, sMax] = span(flat.map(sOf)), [dMin, dMax] = span(flat.map(dOf));
    const [yLo, yHi] = part ? span(flat.map(p => p[1]!)) : [0, measures.heightM];
    const middle = part ? (dMin + dMax) / 2 : 0;
    const size = Math.max(sMax - sMin, yHi - yLo), T = size / 34, line = size / 450, staff = size / 120, gap = Math.max(size * 0.04, 2 * T);
    const bars: Bar[] = [], labels: Label[] = [], props: Overlay['props'] = [];
    const bar = (a: number[], b: number[], color = 'dark', width = line) => bars.push({ from: a, to: b, width: Number(width.toFixed(4)), color });
    const text = (p: number[], t: string, anchor = 'left', k = 1) => labels.push({ at: p, text: t, size: Number((k * T).toFixed(4)), anchor });

    // the staff: bands of a metre for a tree, of 10 cm or 1 cm for a small part
    const unit = !part || size >= 3 ? 1 : size >= 0.3 ? 0.1 : 0.01, unitText = unit === 1 ? '1 m' : unit === 0.1 ? '10 cm' : '1 cm';
    const bands = Math.min(60, Math.max(1, Math.ceil((yHi - yLo) / unit - 1e-6))), s0 = sMax + gap;
    // red and dark: white is lost against the lab's sky
    for (let i = 0; i < bands; i++) bar(at(s0, yLo + i * unit, middle), at(s0, yLo + (i + 1) * unit, middle), i % 2 ? 'dark' : 'red', staff);
    text(at(s0, yLo - 1.2 * T, middle), `${unitText} bands`, 'center', 0.7);
    // a person beside a tree or a bough, a golf ball beside a shoot
    let columnS = s0 + staff + T;
    if (size >= 1.2) {
        props.push({ kind: 'figure', at: at(s0 + staff + 0.55, yLo, middle), size: 1.8 });
        text(at(s0 + staff + 0.55, yLo + 1.8 + 0.6 * T, middle), '1.80 m', 'center', 0.7);
        columnS = s0 + staff + 1.1 + T;
    } else {
        const ball = 0.04267;
        props.push({ kind: 'ball', at: at(s0 + staff + ball, yLo + ball / 2, middle), size: ball });
        text(at(s0 + staff + ball, yLo + ball + 0.6 * T, middle), 'golf ball', 'center', 0.7);
        columnS = s0 + staff + 2 * ball + T;
    }
    // the tree's levels, each a line to the staff and a label beside it
    const levels: { y: number; text: string; from: number }[] = [];
    if (!part) {
        levels.push({ y: measures.heightM, text: `Height ${measures.heightM.toFixed(1)} m`, from: sMin });
        if (measures.firstBranchM !== null) levels.push({ y: measures.firstBranchM, text: `First branch ${measures.firstBranchM.toFixed(1)} m`, from: stemS });
        if (measures.crown) levels.push({ y: measures.crown.baseM, text: `Lowest leaves ${measures.crown.baseM.toFixed(1)} m`, from: stemS });
        if (stem) {
            levels.push({ y: stem.atM, text: `Stem ${(stem.diameterM * 100).toFixed(0)} cm at ${stem.atM} m`, from: stemS + stem.diameterM / 2 });
            // a tape round the stem, in front of it
            bar(at(stemS - stem.diameterM / 2, stem.atM, stem.diameterM / 2 + 2 * line), at(stemS + stem.diameterM / 2, stem.atM, stem.diameterM / 2 + 2 * line), 'yellow', 2 * line);
        }
    }
    // the staff's numbers, but for one a level's line would strike through
    const every = bands <= 8 ? 1 : bands <= 16 ? 2 : 5;
    for (let i = every; i <= bands; i += every) {
        const y = yLo + i * unit;
        if (!levels.some(l => Math.abs(l.y - y) < 0.7 * T)) text(at(s0 - staff, y, middle), unit === 1 ? `${i} m` : `${Math.round(i * unit * 100)} cm`, 'right', 0.8);
    }
    // the ground, which a level camera sees edge on
    if (!part) bar(at(sMin - gap, 0, middle), at(columnS, 0, middle));
    levels.sort((a, b) => a.y - b.y);
    let last = -Infinity;
    for (const l of levels) {
        bar(at(l.from, l.y, middle), at(s0, l.y, middle));
        last = Math.max(l.y, last + 1.3 * T);
        text(at(columnS, last, middle), l.text);
    }
    // how wide it is, seen from here
    const barY = yHi + 1.6 * T;
    bar(at(sMin, barY, middle), at(sMax, barY, middle));
    for (const s of [sMin, sMax]) bar(at(s, barY - 0.6 * T, middle), at(s, barY + 0.6 * T, middle));
    const wide = sMax - sMin;
    text(at((sMin + sMax) / 2, barY + 0.9 * T, middle), `${part ? '' : 'Crown '}${wide >= 1 ? `${wide.toFixed(1)} m` : `${(wide * 100).toFixed(1)} cm`}${part ? ' wide' : ''}`, 'center');

    // the numbers
    const rows: [string, string][] = [];
    const feet = (c: Counted) => levelNames(c).map(n => `${n} ${count(c[n]!.open)} of ${count(c[n]!.joints)}${c[n]!.open ? `, worst ${mmText(c[n]!.worstM)}` : ''}`);
    if (part) {
        const foot = part.unity.joints.find(j => j.name === 'foot' || j.name === 'mount'), leaf = part.unity.joints.find(j => j.name === 'leaf');
        const perLevel = (g?: Record<string, number | null>) => g ? levelNames(g).map(n => `${n} ${mmText(g[n])}`).join(',  ') : '-';
        if (part.kind === 'branch') {
            rows.push(['Length', `${part.lengthM.toFixed(2)} m`], ['Foot', `${(200 * part.footRadiusM).toFixed(1)} cm thick, on ${(200 * part.parentRadiusM).toFixed(1)} cm wood`],
                ['Carries', `${count(part.branches - 1)} branches, ${count(part.leafTwigs)} leaf twigs, ${count(part.cards)} cards`]);
            for (const n of levelNames(part.triangles)) rows.push([`${n} triangles`, `${count(part.triangles[n]!.wood + part.triangles[n]!.leaves)}  (wood ${count(part.triangles[n]!.wood)}, leaves ${count(part.triangles[n]!.leaves)})`]);
            rows.push(['Foot gap in the mesh', perLevel(foot?.meshGapM)]);
            feet(part.joints).forEach((t, i) => rows.push([i ? '' : 'Open feet in it', t]));
        } else {
            rows.push(['Card length', `${(100 * part.lengthM).toFixed(1)} cm`], ['Twig', `${(2000 * part.footRadiusM).toFixed(1)} mm thick, on ${(2000 * part.parentRadiusM).toFixed(1)} mm wood`]);
            if (foot) rows.push(['Twig foot gap in the mesh', perLevel(foot.meshGapM)]);
        }
        rows.push(['Card off its twig', part.kind === 'shoot' ? perLevel(leaf?.meshGapM) : `${mmText(part.cardGaps.LOD0?.medianGapM)} (the middle one)`]);
    } else {
        rows.push(['Height', `${measures.heightM.toFixed(1)} m`]);
        if (measures.crown) rows.push(['Crown width', `${measures.crown.meanM.toFixed(1)} m  (widest ${measures.crown.widestM.toFixed(1)}, across it ${measures.crown.acrossM.toFixed(1)})`], ['Lowest leaves', `${measures.crown.baseM.toFixed(1)} m`]);
        if (measures.firstBranchM !== null) rows.push(['First branch', `${measures.firstBranchM.toFixed(1)} m  (${measures.firstBranch})`]);
        for (const t of measures.trunk) rows.push([`Stem at ${t.atM} m`, `${(t.diameterM * 100).toFixed(0)} cm`]);
        const b = measures.branches;
        rows.push(['Branches', `${count(b.limbs!)} boughs, ${count(b.sides!)} side branches, ${count(b.twigs!)} twigs`], ['Leaf twigs, cards', `${count(b.leafTwigs!)}, ${count(measures.cards)}`]);
        for (const n of levelNames(measures.triangles)) rows.push([`${n} triangles`, `${count(measures.triangles[n]!.wood + measures.triangles[n]!.leaves)}  (wood ${count(measures.triangles[n]!.wood)}, leaves ${count(measures.triangles[n]!.leaves)})`]);
        if (measures.joints) feet(measures.joints).forEach((t, i) => rows.push([i ? '' : 'Open feet', t]));
        if (measures.cardGaps) rows.push(['Card off its twig', `${mmText(measures.cardGaps.LOD0?.medianGapM)} (the middle one)`]);
    }
    const valueOffset = (Math.max(...rows.map(r => r[0].length)) * CHAR + 1.5) * T;
    const panelWide = Math.max(valueOffset + Math.max(...rows.map(r => r[1].length)) * CHAR * T, title.length * CHAR * 1.15 * T);
    const panelS = sMin - gap - panelWide, panelTall = (1.8 + 1.2 * rows.length) * T;
    const columnWide = Math.max(4, ...levels.map(l => l.text.length)) * CHAR * T;
    return {
        overlay: { forward, bars, labels, props, panel: { at: at(panelS, yHi, middle), size: Number(T.toFixed(4)), title, keys: rows.map(r => r[0]), values: rows.map(r => r[1]), valueOffset: Number(valueOffset.toFixed(4)) } },
        s: [panelS - T, columnS + columnWide + T], y: [Math.min(yLo - 2.2 * T, yHi - panelTall - T), barY + 2.2 * T], depth: dMax, middle, at,
    };
}

export type Scene = NonNullable<ReturnType<typeof sceneScale>>;
/** One picture without perspective, square on to the staff and the numbers, with all of them and the tree in it. */
export function scaleShot(scene: Scene, o: { width?: number; height?: number; fill?: number } = {}): { name: string; from: number[]; at: number[]; width: number; height: number; fov: number; ortho: number } {
    const width = o.width ?? 2200, height = o.height ?? 1300, fill = o.fill ?? 0.97;
    const s = (scene.s[0] + scene.s[1]) / 2, y = (scene.y[0] + scene.y[1]) / 2;
    const half = Math.max((scene.y[1] - scene.y[0]) / 2, (scene.s[1] - scene.s[0]) / 2 * height / width) / fill;
    return { name: 'front', from: scene.at(s, y, scene.depth + 60), at: scene.at(s, y, scene.middle), width, height, fov: 30, ortho: Number(half.toFixed(4)) };
}
