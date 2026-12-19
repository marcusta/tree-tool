// 3D scale overlay beside the tree (mirrors scripts/unity-lab-app/Runtime/TreeLabScale.cs in Z-up):
// 1 m red/white staff, 1.80 m human figure, horizontal lines with labels (top, first branch, lowest leaves),
// 1.3 m DBH trunk band, crown width bar, and a readable 3D numbers board.
import {
    BoxGeometry, CanvasTexture, CapsuleGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial,
    MeshStandardMaterial, PlaneGeometry, SphereGeometry, SRGBColorSpace, TorusGeometry,
    type Object3D,
} from 'three';
import type { TreeBuild } from '@tree-tool/trees/generator';
import type { BuiltMeasures } from './worker';

function makeMat(hex: number): MeshStandardMaterial {
    return new MeshStandardMaterial({ color: hex, roughness: 0.85, metalness: 0 });
}

/** Crisp 3D billboard/plane label rendered onto a transparent high-DPI canvas. */
export function makeTextPlane(
    lines: string[],
    heightM: number,
    opts: { bg?: string; fg?: string; align?: 'left' | 'center' | 'right'; boldFirst?: boolean; border?: string } = {},
): Mesh {
    const pxLine = 44;
    const padX = 24, padY = 18;
    const probe = document.createElement('canvas').getContext('2d')!;
    let maxW = 60;
    lines.forEach((line, i) => {
        probe.font = `${opts.boldFirst && i === 0 ? '700' : '500'} ${pxLine}px ui-monospace, SFMono-Regular, Menlo, sans-serif`;
        maxW = Math.max(maxW, Math.ceil(probe.measureText(line).width));
    });
    const w = maxW + padX * 2;
    const h = lines.length * (pxLine * 1.28) + padY * 2;
    const c = document.createElement('canvas');
    c.width = Math.max(64, w);
    c.height = Math.max(32, Math.ceil(h));
    const g = c.getContext('2d')!;
    if (opts.bg) {
        g.fillStyle = opts.bg;
        g.beginPath();
        g.roundRect(2, 2, c.width - 4, c.height - 4, 12);
        g.fill();
        if (opts.border) {
            g.strokeStyle = opts.border;
            g.lineWidth = 3;
            g.stroke();
        }
    }
    g.fillStyle = opts.fg ?? '#11161c';
    g.textBaseline = 'top';
    const align = opts.align ?? 'left';
    g.textAlign = align;
    const x = align === 'center' ? c.width / 2 : align === 'right' ? c.width - padX : padX;
    lines.forEach((line, i) => {
        g.font = `${opts.boldFirst && i === 0 ? '700' : '500'} ${pxLine}px ui-monospace, SFMono-Regular, Menlo, sans-serif`;
        g.fillText(line, x, padY + i * pxLine * 1.28);
    });
    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    const worldH = heightM * lines.length;
    const worldW = worldH * (c.width / c.height);
    const geo = new PlaneGeometry(worldW, worldH);
    // PlaneGeometry lies in XY facing +Z; rotate +90° around X so it stands vertically facing -Y (front camera)
    geo.rotateX(Math.PI / 2);
    const mat = new MeshBasicMaterial({ map: tex, transparent: true, side: DoubleSide, depthWrite: false });
    const mesh = new Mesh(geo, mat);
    mesh.renderOrder = 5;
    return mesh;
}

export function disposeGroup(group: Object3D): void {
    group.traverse(obj => {
        if (obj instanceof Mesh) {
            obj.geometry.dispose();
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of mats) {
                if ('map' in m && m.map) (m.map as CanvasTexture).dispose();
                m.dispose();
            }
        }
    });
}

/** Builds the TreeLab scale overlay in Z-up space facing the front camera (-Y). */
export function buildScaleOverlay(built: BuiltMeasures, build: TreeBuild, title: string): Group {
    const root = new Group();
    root.name = 'TreeLabScale';

    const H = Math.max(1, built.heightM);
    const crownR = Math.max(1.2, (built.crownWidthM || H * 0.45) * 0.5);
    const staffX = -(crownR + 1.35);
    const personX = staffX + 0.72;
    const labelX = crownR + 0.85;
    const bandW = Math.max(0.08, Math.min(0.18, H * 0.011));
    const lineH = Math.max(0.025, Math.min(0.06, H * 0.0032));
    const textH = Math.max(0.28, Math.min(0.68, H * 0.036));

    const red = makeMat(0xb8120d);
    const white = makeMat(0xe3e3dc);
    const yellow = makeMat(0xf2b80a);
    const figure = makeMat(0x33456b);
    const dark = makeMat(0x141920);

    // 1. Vertical 1 m striped staff
    const meters = Math.max(2, Math.ceil(H));
    const segGeo = new BoxGeometry(bandW, bandW * 0.35, 1);
    for (let m = 0; m < meters; m++) {
        const bar = new Mesh(segGeo.clone(), m % 2 === 0 ? red : white);
        bar.position.set(staffX, 0, m + 0.5);
        root.add(bar);
    }
    segGeo.dispose();

    const step = meters <= 10 ? 1 : meters <= 24 ? 2 : 5;
    for (let m = 0; m <= meters; m += step) {
        const lbl = makeTextPlane([`${m} m`], textH * 0.78, { bg: 'rgba(245,247,250,0.9)', fg: '#141920', align: 'right' });
        lbl.position.set(staffX - bandW * 0.8 - (lbl.geometry as PlaneGeometry).parameters.width * 0.5, 0, m);
        root.add(lbl);
    }

    // 2. 1.80 m human figure standing beside the staff (z-up)
    const person = new Group();
    person.position.set(personX, 0, 0);
    const addCapsule = (x: number, z: number, r: number, len: number) => {
        const g = new CapsuleGeometry(r, Math.max(0.01, len - 2 * r), 4, 8);
        g.rotateX(Math.PI / 2); // align capsule along Z
        const m = new Mesh(g, figure);
        m.position.set(x, 0, z);
        person.add(m);
    };
    addCapsule(-0.10, 0.44, 0.075, 0.88);
    addCapsule(0.10, 0.44, 0.075, 0.88);
    addCapsule(0, 1.16, 0.16, 0.66);
    addCapsule(-0.24, 1.08, 0.05, 0.68);
    addCapsule(0.24, 1.08, 0.05, 0.68);
    const head = new Mesh(new SphereGeometry(0.115, 12, 10), figure);
    head.position.set(0, 0, 1.68);
    person.add(head);
    const pLbl = makeTextPlane(['1.80 m'], textH * 0.68, { bg: 'rgba(245,247,250,0.88)', fg: '#23314d', align: 'center' });
    pLbl.position.set(0, 0, 2.02);
    person.add(pLbl);
    root.add(person);

    // 3. Horizontal reference bars & labels (top, lowest leaves, first branch)
    const addMarkerLine = (z: number, text: string, mat: MeshStandardMaterial) => {
        const len = labelX - staffX;
        const bar = new Mesh(new BoxGeometry(len, lineH * 0.4, lineH), mat);
        bar.position.set((staffX + labelX) * 0.5, 0, z);
        root.add(bar);
        const lbl = makeTextPlane([text], textH * 0.82, { bg: 'rgba(18,22,27,0.86)', fg: '#f2f5f8', border: 'rgba(242,184,10,0.75)' });
        lbl.position.set(labelX + (lbl.geometry as PlaneGeometry).parameters.width * 0.5 + 0.15, 0, z);
        root.add(lbl);
    };

    addMarkerLine(built.heightM, `Top ${built.heightM.toFixed(1)} m`, yellow);
    if (built.branchesFromM > 0.2 && built.branchesFromM < built.heightM - 0.5) {
        addMarkerLine(built.branchesFromM, `First branch ${built.branchesFromM.toFixed(1)} m`, dark);
    }
    if (built.lowestLeavesM > 0.2 && Math.abs(built.lowestLeavesM - built.branchesFromM) > 0.6) {
        addMarkerLine(built.lowestLeavesM, `Lowest leaves ${built.lowestLeavesM.toFixed(1)} m`, yellow);
    }

    // 4. Crown width bar above the tree
    if (built.crownWidthM > 0.2) {
        const barZ = built.heightM + Math.max(0.55, H * 0.055);
        const bar = new Mesh(new BoxGeometry(built.crownWidthM, lineH * 0.5, lineH * 1.4), yellow);
        bar.position.set(0, 0, barZ);
        root.add(bar);
        const tickGeo = new BoxGeometry(lineH * 1.4, lineH * 0.5, Math.max(0.28, H * 0.03));
        for (const sx of [-0.5, 0.5]) {
            const tick = new Mesh(tickGeo.clone(), yellow);
            tick.position.set(sx * built.crownWidthM, 0, barZ);
            root.add(tick);
        }
        tickGeo.dispose();
        const wLbl = makeTextPlane([`Crown ${built.crownWidthM.toFixed(1)} m`], textH * 0.85, {
            bg: 'rgba(18,22,27,0.88)', fg: '#ffe07a', align: 'center', border: 'rgba(242,184,10,0.8)',
        });
        wLbl.position.set(0, 0, barZ + textH * 0.9);
        root.add(wLbl);
    }

    // 5. Yellow 1.3 m DBH tape ring around the stem
    if (built.stemDiameterM > 0.02 && built.heightM > 1.5) {
        const r = built.stemDiameterM * 0.5 + 0.025;
        const ring = new Mesh(new TorusGeometry(r, Math.max(0.014, r * 0.09), 8, 32), yellow);
        const cx = built.measures.trunk[0]?.centre[0] ?? 0;
        const cy = built.measures.trunk[0]?.centre[1] ?? 0;
        ring.position.set(cx, cy, 1.3);
        root.add(ring);
    }

    // 6. 3D numbers board to the right of the tree
    const lodTris = build.lods.map((m, i) => `LOD${i}  ${Math.round((m.bark.length + m.leaves.length) / 3).toLocaleString('en-US')} tris`);
    const lines = [
        title,
        `Height         ${built.heightM.toFixed(2)} m`,
        `Crown width    ${built.crownWidthM.toFixed(2)} m`,
        `First branch   ${built.branchesFromM.toFixed(2)} m`,
        `Lowest leaves  ${built.lowestLeavesM.toFixed(2)} m`,
        `DBH (1.3 m)    ${(built.stemDiameterM * 100).toFixed(1)} cm`,
        `Limbs / sides  ${build.counts.limbs} / ${build.counts.sides}`,
        `Twigs / cards  ${build.counts.twigs} / ${build.counts.cards}`,
        ...lodTris,
    ];
    const board = makeTextPlane(lines, textH * 0.62, {
        bg: 'rgba(18,20,23,0.90)',
        fg: '#e7e9ec',
        boldFirst: true,
        border: 'rgba(76,155,255,0.65)',
    });
    const bw = (board.geometry as PlaneGeometry).parameters.width;
    const bh = (board.geometry as PlaneGeometry).parameters.height;
    board.position.set(labelX + bw * 0.5 + 0.35, 0, Math.max(bh * 0.5 + 0.3, H * 0.52));
    root.add(board);

    return root;
}
