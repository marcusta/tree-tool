// VSP-style (Vegetation Studio Pro) alpha-tested 2D grass/flower card scatter system.
// Preserved as a modular layer for taller wild grass, fescue tufts, meadow herbs, and flower cards
// that can complement the core geometric 3D rough grass in grass.ts.
// Coordinate space: Z-up (matching packages/trees generator).
import {
    BufferAttribute, BufferGeometry, CanvasTexture, ClampToEdgeWrapping, DoubleSide,
    InstancedBufferAttribute, InstancedMesh, MeshStandardMaterial, Object3D, ShaderChunk,
    SRGBColorSpace, Vector3, type Texture,
} from 'three';

const srgbToLin = (v: number) => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);

export interface CardSprigAtlas {
    albedo: Texture;
    meanLinear: Vector3;
}

export interface CardSprigLayerSpec {
    tileM: number;
    count: number;
    sprigsPerPatch: number;
    patchRadiusM: number;
    sprigWidthM: number;
    sprigHeightM: number;
    curved: boolean;
    fadeStartM: number;
    fadeEndM: number;
    fadeSpanM: number;
    scaleMin: number;
    scaleMax: number;
    seed: number;
}

/** Generate a 1024x1024 (2x2) alpha-tested wild-grass card atlas (4 distinct multi-blade variants). */
export function makeCardSprigAtlas(): CardSprigAtlas {
    const SIZE = 1024;
    const CELL = 512;
    const c = document.createElement('canvas');
    c.width = c.height = SIZE;
    const g = c.getContext('2d')!;

    let seed = 812833;
    const rnd = () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822507) + 0x9e3779b9 | 0) >>> 0) / 4294967296;

    interface SprigStyle {
        count: number;
        hMin: number;
        hMax: number;
        wMin: number;
        wMax: number;
        fanSpread: number;
        leanBias: number;
        dryShare: number;
    }

    const variants: SprigStyle[] = [
        { count: 9,  hMin: 0.58, hMax: 0.92, wMin: 30, wMax: 46, fanSpread: 0.64, leanBias: 0.00, dryShare: 0.14 },
        { count: 8,  hMin: 0.56, hMax: 0.94, wMin: 30, wMax: 44, fanSpread: 0.68, leanBias: 0.16, dryShare: 0.10 },
        { count: 8,  hMin: 0.55, hMax: 0.95, wMin: 28, wMax: 44, fanSpread: 0.70, leanBias: -0.14, dryShare: 0.24 },
        { count: 10, hMin: 0.48, hMax: 0.84, wMin: 28, wMax: 42, fanSpread: 0.74, leanBias: 0.05, dryShare: 0.12 },
    ];

    const drawSprigBlade = (
        ox: number, oy: number,
        x0: number, y0: number,
        hPx: number, wPx: number, leanPx: number,
        depthLayer: number, toneIdx: number,
    ) => {
        const cx = ox + x0;
        const cy = oy + y0;
        const kinked = rnd() < 0.45;
        const midX = cx + leanPx * (kinked ? 0.26 : 0.40);
        const midY = cy - hPx * (kinked ? 0.60 : 0.55);
        const tipX = cx + leanPx * (kinked ? 1.10 : 1.02);
        const tipY = cy - hPx * (kinked ? 0.84 : 1.0);

        const midW = wPx * 0.74;
        const tipW = Math.max(4, wPx * 0.16);
        const p0L = [cx - wPx * 0.5, cy] as const;
        const p0R = [cx + wPx * 0.5, cy] as const;
        const cL = [midX - midW * 0.5, midY] as const;
        const cR = [midX + midW * 0.5, midY] as const;
        const tL = [tipX - tipW * 0.5, tipY] as const;
        const tR = [tipX + tipW * 0.5, tipY] as const;

        let hRoot: number, sRoot: number, lRoot: number;
        let hMid: number, sMid: number, lMid: number;
        let hTip: number, sTip: number, lTip: number;
        const shade = 0.82 + 0.22 * depthLayer;
        if (toneIdx === 0) {
            hRoot = 68 + rnd() * 8; sRoot = 30; lRoot = 18 * shade;
            hMid  = 72 + rnd() * 8; sMid  = 32; lMid  = 27 * shade;
            hTip  = 70 + rnd() * 8; sTip  = 30; lTip  = 35 * shade;
        } else if (toneIdx === 1) {
            hRoot = 90 + rnd() * 10; sRoot = 36; lRoot = 15 * shade;
            hMid  = 88 + rnd() * 10; sMid  = 36; lMid  = 23 * shade;
            hTip  = 84 + rnd() * 10; sTip  = 34; lTip  = 31 * shade;
        } else if (toneIdx === 2) {
            hRoot = 82 + rnd() * 8; sRoot = 38; lRoot = 17 * shade;
            hMid  = 80 + rnd() * 8; sMid  = 38; lMid  = 27 * shade;
            hTip  = 76 + rnd() * 8; sTip  = 36; lTip  = 35 * shade;
        } else {
            hRoot = 86 + rnd() * 8; sRoot = 36; lRoot = 16 * shade;
            hMid  = 85 + rnd() * 8; sMid  = 36; lMid  = 25 * shade;
            hTip  = 82 + rnd() * 8; sTip  = 34; lTip  = 33 * shade;
        }

        const grad = g.createLinearGradient(cx, cy, tipX, tipY);
        grad.addColorStop(0.00, `hsl(${hRoot}, ${sRoot}%, ${lRoot}%)`);
        grad.addColorStop(0.40, `hsl(${hMid}, ${sMid}%, ${lMid}%)`);
        grad.addColorStop(1.00, `hsl(${hTip}, ${sTip}%, ${lTip}%)`);

        g.fillStyle = grad;
        g.beginPath();
        g.moveTo(p0L[0], p0L[1]);
        if (kinked) {
            g.lineTo(cL[0], cL[1]);
            g.lineTo(tL[0], tL[1]);
            g.lineTo(tR[0], tR[1]);
            g.lineTo(cR[0], cR[1]);
        } else {
            g.quadraticCurveTo(cL[0], cL[1], tL[0], tL[1]);
            g.lineTo(tR[0], tR[1]);
            g.quadraticCurveTo(cR[0], cR[1], p0R[0], p0R[1]);
        }
        g.closePath();
        g.fill();
    };

    for (let vIdx = 0; vIdx < 4; vIdx++) {
        const st = variants[vIdx]!;
        const ox = (vIdx % 2) * CELL;
        const oy = Math.floor(vIdx / 2) * CELL;
        g.save();
        g.beginPath();
        g.rect(ox + 4, oy + 4, CELL - 8, CELL - 8);
        g.clip();
        for (let i = 0; i < st.count; i++) {
            const depthLayer = i / st.count;
            const slot = (i + 0.15 + rnd() * 0.7) / st.count;
            const xNorm = 0.16 + 0.68 * slot;
            const x0 = xNorm * CELL;
            const y0 = CELL - 2 - rnd() * 14;
            const hPx = CELL * (st.hMin + rnd() * (st.hMax - st.hMin));
            const wPx = st.wMin + rnd() * (st.wMax - st.wMin);
            const fan = (slot - 0.5) * 2.0 * st.fanSpread;
            const leanPx = hPx * (st.leanBias + fan + (rnd() - 0.5) * 0.28);
            const toneRoll = rnd();
            const toneIdx = toneRoll < st.dryShare ? 0 : toneRoll < st.dryShare + 0.28 ? 1 : toneRoll < st.dryShare + 0.56 ? 2 : 3;
            drawSprigBlade(ox, oy, x0, y0, hPx, wPx, leanPx, depthLayer, toneIdx);
        }
        g.restore();
    }

    const img = g.getImageData(0, 0, SIZE, SIZE);
    const px = img.data;
    let sumR = 0, sumG = 0, sumB = 0, wSum = 0;
    for (let y = 0; y < SIZE; y++) {
        const vT = 1.0 - (y % CELL) / CELL;
        const st = Math.max(0, Math.min(1, vT / 0.84));
        const rootGradW = 0.60 + (1.15 - 0.60) * (st * st * (3 - 2 * st));
        const visW = 0.45 + 0.55 * vT;
        for (let x = 0; x < SIZE; x++) {
            const i = (y * SIZE + x) * 4;
            if (px[i + 3]! > 128) {
                sumR += srgbToLin(px[i]! / 255) * rootGradW * visW;
                sumG += srgbToLin(px[i + 1]! / 255) * rootGradW * visW;
                sumB += srgbToLin(px[i + 2]! / 255) * rootGradW * visW;
                wSum += visW;
            }
        }
    }
    const meanLinear = new Vector3(
        sumR / Math.max(1, wSum),
        sumG / Math.max(1, wSum),
        sumB / Math.max(1, wSum),
    );
    const br = Math.round(Math.pow(Math.min(1, meanLinear.x), 1 / 2.2) * 255);
    const bg = Math.round(Math.pow(Math.min(1, meanLinear.y), 1 / 2.2) * 255);
    const bb = Math.round(Math.pow(Math.min(1, meanLinear.z), 1 / 2.2) * 255);
    for (let i = 0; i < px.length; i += 4) {
        if (px[i + 3]! < 32) { px[i] = br; px[i + 1] = bg; px[i + 2] = bb; }
    }
    g.putImageData(img, 0, 0);

    const albedo = new CanvasTexture(c);
    albedo.colorSpace = SRGBColorSpace;
    albedo.wrapS = albedo.wrapT = ClampToEdgeWrapping;
    albedo.anisotropy = 8;
    return { albedo, meanLinear };
}

function makeScatteredCardPatchGeometry(
    sprigCount: number,
    patchRadiusM: number,
    sprigWidthM: number,
    sprigHeightM: number,
    curved: boolean,
): BufferGeometry {
    const pos: number[] = [];
    const norm: number[] = [];
    const uv: number[] = [];
    const cardData: number[] = [];
    const idx: number[] = [];

    let seed = 447711 + sprigCount * 31 + (curved ? 0 : 97);
    const rnd = () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822507) + 0x9e3779b9 | 0) >>> 0) / 4294967296;

    for (let s = 0; s < sprigCount; s++) {
        const angPos = s * 2.3999632 + (rnd() - 0.5) * 0.65;
        const rad = Math.sqrt((s + 0.35 + rnd() * 0.5) / sprigCount) * patchRadiusM;
        const ox = Math.cos(angPos) * rad;
        const oy = Math.sin(angPos) * rad;

        const yaw = rnd() * Math.PI * 2;
        const dx = Math.cos(yaw), dy = Math.sin(yaw);
        const nx = -dy, ny = dx;

        const hw = sprigWidthM * (0.44 + rnd() * 0.18);
        const h = sprigHeightM * (0.78 + rnd() * 0.42);
        const leanMid = h * (0.24 + rnd() * 0.18);
        const leanTop = h * (0.62 + rnd() * 0.34);
        const vOff = s % 4;

        const base = pos.length / 3;
        const rows: [number, number, number, number][] = curved
            ? [[0.0, 0.0, 0.004, 1.0], [0.48, leanMid, 0.250, 0.96], [0.84, leanTop, 0.496, 0.88]]
            : [[0.0, 0.0, 0.004, 1.0], [0.86, leanTop * 0.72, 0.496, 0.92]];

        for (const [zFrac, arch, vCoord, wFrac] of rows) {
            const z = h * zFrac;
            const w = hw * wFrac;
            for (const side of [-1, 1]) {
                pos.push(ox + dx * w * side + nx * arch, oy + dy * w * side + ny * arch, z);
                norm.push(nx * 0.10 * zFrac, ny * 0.10 * zFrac, 1.0);
                uv.push(side < 0 ? 0.004 : 0.496, vCoord);
                cardData.push(zFrac, vOff);
            }
        }
        if (curved) {
            idx.push(
                base, base + 1, base + 3, base, base + 3, base + 2,
                base + 2, base + 3, base + 5, base + 2, base + 5, base + 4,
            );
        } else {
            idx.push(base, base + 1, base + 3, base, base + 3, base + 2);
        }
    }

    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    geo.setAttribute('normal', new BufferAttribute(new Float32Array(norm), 3));
    geo.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
    geo.setAttribute('aCard', new BufferAttribute(new Float32Array(cardData), 2));
    geo.setIndex(idx);
    return geo;
}

/** Build one world-locked, camera-centered VSP-style alpha-tested card scatter layer (1 draw call). */
export function makeCardSprigLayer(
    spec: CardSprigLayerSpec,
    atlas: CardSprigAtlas,
    turfMeanLinear: Vector3,
    sharedGlsl: string,
    timeUniform: { value: number },
    windOn: { value: number },
    sunDir: Vector3,
): InstancedMesh {
    const geo = makeScatteredCardPatchGeometry(
        spec.sprigsPerPatch, spec.patchRadiusM, spec.sprigWidthM, spec.sprigHeightM, spec.curved,
    );
    const dummy = new Object3D();
    const matrices = new Float32Array(spec.count * 16);
    const baseXY = new Float32Array(spec.count * 2);

    let seed = spec.seed;
    const rnd = () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822507) + 0x9e3779b9 | 0) >>> 0) / 4294967296;

    const gridN = Math.ceil(Math.sqrt(spec.count));
    const cell = spec.tileM / gridN;
    let placed = 0;
    for (let gy = 0; gy < gridN && placed < spec.count; gy++) {
        for (let gx = 0; gx < gridN && placed < spec.count; gx++) {
            baseXY[placed * 2] = (gx + rnd()) * cell;
            baseXY[placed * 2 + 1] = (gy + rnd()) * cell;

            const sXY = spec.scaleMin + rnd() * (spec.scaleMax - spec.scaleMin);
            const sZ = 0.80 + rnd() * 0.42;
            dummy.position.set(0, 0, -0.008);
            dummy.rotation.set(0, 0, rnd() * Math.PI * 2);
            dummy.scale.set(sXY, sXY, sZ);
            dummy.updateMatrix();
            dummy.matrix.toArray(matrices, placed * 16);
            placed++;
        }
    }

    geo.setAttribute('aBaseXY', new InstancedBufferAttribute(baseXY.subarray(0, placed * 2), 2));

    const matchScale = new Vector3(
        turfMeanLinear.x / Math.max(0.005, atlas.meanLinear.x),
        turfMeanLinear.y / Math.max(0.005, atlas.meanLinear.y),
        turfMeanLinear.z / Math.max(0.005, atlas.meanLinear.z),
    );

    const mat = new MeshStandardMaterial({
        map: atlas.albedo,
        color: 0xffffff,
        roughness: 0.94,
        metalness: 0,
        side: DoubleSide,
        alphaTest: 0.34,
        alphaToCoverage: true,
        envMapIntensity: 0.56,
    });

    const oneNormalChunk = ShaderChunk.normal_fragment_begin.replace(
        'float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;',
        'float faceDirection = 1.0;',
    );

    mat.onBeforeCompile = shader => {
        shader.uniforms.uTime = timeUniform;
        shader.uniforms.uWind = windOn;
        shader.uniforms.uSunDir = { value: sunDir.clone().normalize() };
        shader.uniforms.uTurfMean = { value: turfMeanLinear.clone() };
        shader.uniforms.uMatchScale = { value: matchScale };
        shader.uniforms.uTileM = { value: spec.tileM };
        shader.uniforms.uFadeRange = { value: new Vector3(spec.fadeStartM, spec.fadeEndM, spec.fadeSpanM) };

        shader.vertexShader = /* glsl */ `
            uniform float uTime;
            uniform float uWind;
            uniform float uTileM;
            uniform vec3 uFadeRange;
            attribute vec2 aCard;
            attribute vec2 aBaseXY;
            varying float vCardT;
            varying float vFade;
            varying float vClumpTone;
            varying vec2 vAtlasUv;
            varying vec3 vGrassWorldPos;
            ${sharedGlsl}
        ` + shader.vertexShader
            .replace('#include <beginnormal_vertex>', /* glsl */ `
                #include <beginnormal_vertex>
                vec2 halfT = vec2(uTileM * 0.5);
                vec2 wrappedRel = mod(aBaseXY - cameraPosition.xy + halfT, uTileM) - halfT;
                vec2 tuftWorldXY = cameraPosition.xy + wrappedRel;

                vec2 snapKey = floor(tuftWorldXY * 50.0 + 0.5);
                float tuftDropRank = grHash2(snapKey + vec2(3.7, 11.3));
                float tuftVariantRaw = grHash2(snapKey + vec2(17.1, 5.9));
                float tuftTone = grHash2(snapKey + vec2(29.3, 7.1));
                float tuftClumpH = 0.80 + 0.40 * grFbm2(tuftWorldXY * 0.58 + vec2(2.3, 8.1));

                float varIdx = mod(floor(tuftVariantRaw * 4.0) + aCard.y, 4.0);
                vec2 cellOff = vec2(mod(varIdx, 2.0) * 0.5, floor(varIdx * 0.5) * 0.5);
                vAtlasUv = uv + cellOff;
                vClumpTone = tuftTone;

                float distToCam = length(wrappedRel);
                float edgeMargin = max(abs(wrappedRel.x), abs(wrappedRel.y));
                float fadeSpan = max(uFadeRange.z, 1.5);
                float bandWidth = max(uFadeRange.y - uFadeRange.x - fadeSpan, 0.5);
                float tuftStart = uFadeRange.x + tuftDropRank * bandWidth;
                float radialFade = smoothstep(tuftStart, tuftStart + fadeSpan, distToCam);
                float boxFade = smoothstep(uTileM * 0.44, uTileM * 0.495, edgeMargin);
                vFade = clamp(max(radialFade, boxFade), 0.0, 1.0);

                float rootDist = length(tuftWorldXY);
                float rootKeep = smoothstep(0.36, 0.84, rootDist + ((tuftDropRank - 0.5) * 0.20));
                objectNormal = normalize(mix(objectNormal, vec3(0.0, 0.0, 1.0), clamp(0.65 + vFade * 0.35, 0.0, 1.0)));
            `)
            .replace('#include <begin_vertex>', /* glsl */ `
                #include <begin_vertex>
                vCardT = aCard.x;
                float keepH = (1.0 - smoothstep(0.0, 0.96, vFade)) * rootKeep;
                if (keepH < 0.02) {
                    transformed = vec3(0.0, 0.0, -0.5);
                } else {
                    transformed.z *= keepH * tuftClumpH;
                    if (uWind > 0.01) {
                        float sway = sin(uTime * 1.1 + tuftWorldXY.x * 0.25 + tuftWorldXY.y * 0.19) * 0.014 * vCardT * uWind * keepH;
                        transformed.x += sway;
                        transformed.y += sway * 0.4;
                    }
                }
            `)
            .replace('#include <project_vertex>', /* glsl */ `
                vec4 mvPosition = vec4( transformed, 1.0 );
                #ifdef USE_INSTANCING
                    mvPosition = instanceMatrix * mvPosition;
                #endif
                mvPosition.xy += tuftWorldXY;
                vGrassWorldPos = (modelMatrix * mvPosition).xyz;
                mvPosition = modelViewMatrix * mvPosition;
                gl_Position = projectionMatrix * mvPosition;
            `)
            .replace('#include <worldpos_vertex>', /* glsl */ `
                #if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
                    vec4 worldPosition = vec4( transformed, 1.0 );
                    #ifdef USE_INSTANCING
                        worldPosition = instanceMatrix * worldPosition;
                    #endif
                    worldPosition.xy += tuftWorldXY;
                    worldPosition = modelMatrix * worldPosition;
                #endif
            `);

        shader.fragmentShader = /* glsl */ `
            uniform vec3 uSunDir;
            uniform vec3 uTurfMean;
            uniform vec3 uMatchScale;
            varying float vCardT;
            varying float vFade;
            varying float vClumpTone;
            varying vec2 vAtlasUv;
            varying vec3 vGrassWorldPos;
            ${sharedGlsl}
        ` + shader.fragmentShader
            .replace('#include <normal_fragment_begin>', oneNormalChunk)
            .replace('#include <map_fragment>', /* glsl */ `
                vec4 clumpTex = texture2D(map, vAtlasUv);
                diffuseColor *= clumpTex;

                vec3 toneShift = mix(vec3(0.90, 0.96, 0.92), vec3(1.08, 1.04, 0.92), vClumpTone);
                vec3 macro = grassMacroTint(vGrassWorldPos.xy);
                float rootGrad = mix(0.60, 1.15, smoothstep(0.0, 0.85, vCardT));
                vec3 grassCol = diffuseColor.rgb * uMatchScale * toneShift * macro * rootGrad;
                diffuseColor.rgb = mix(grassCol, uTurfMean * macro, smoothstep(0.20, 0.88, vFade));
            `)
            .replace('#include <aomap_fragment>', /* glsl */ `
                #include <aomap_fragment>
                reflectedLight.indirectSpecular *= 0.04;
                reflectedLight.directSpecular *= 0.10;
            `)
            .replace('#include <lights_fragment_end>', /* glsl */ `
                #include <lights_fragment_end>
                float gSunLit = clamp(dot(reflectedLight.directDiffuse, vec3(0.3, 0.6, 0.1)) * 3.5, 0.0, 1.0);
                vec3 gViewW = normalize(cameraPosition - vGrassWorldPos);
                float gForward = pow(max(0.0, dot(-gViewW, uSunDir)), 3.0);
                float gTrans = (0.04 + 0.16 * gForward) * vCardT * vCardT * (1.0 - vFade) * gSunLit;
                reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.06, 1.10, 0.78) * gTrans;
            `);
    };

    const mesh = new InstancedMesh(geo, mat, placed);
    mesh.instanceMatrix.array.set(matrices.subarray(0, placed * 16));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.frustumCulled = false;
    return mesh;
}
