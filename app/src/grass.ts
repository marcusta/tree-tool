// Procedural golf-rough ground paired with Stix-style geometric 3D curved grass blades.
//   - Ground material: multi-scale muted rough-green turf (interwoven curved blades + dark under-thatch crevices
//     + decimeter-scale tuft relief) that already reads as thick golf rough on its own without 3D geometry.
//   - 3D grass: pure opaque tapered, curved geometric blades (zero alphaTest / alphaToCoverage / card cutouts)
//     across 3 seamlessly overlapping distance LODs, driven by a shared decimeter flow field and anchored 1:1
//     to the ground texture's root/mid/tip linear RGB values so toggling 3D grass adds/removes pure depth.
//   - VSP-style alpha-tested card scatter is preserved separately in grass-cards.ts for taller wild grass/flowers.
// Coordinate space: Z-up (matching packages/trees generator).
import {
    BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, DataTexture,
    DoubleSide, Group, InstancedBufferAttribute, InstancedMesh, Mesh, MeshStandardMaterial,
    Object3D, RepeatWrapping, RGBAFormat, ShaderChunk, SRGBColorSpace, UnsignedByteType,
    Vector2, Vector3, type Texture,
} from 'three';

export { makeCardSprigAtlas, makeCardSprigLayer, type CardSprigAtlas, type CardSprigLayerSpec } from './grass-cards';

export type GrassViewMode = 'both' | 'ground' | 'grass';

export interface ParkGround {
    group: Group;
    setMode(mode: GrassViewMode): void;
}

export const SHARED_GRASS_GLSL = /* glsl */ `
float grHash2(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
}
float grNoise2(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
        mix(grHash2(i), grHash2(i + vec2(1.0, 0.0)), f.x),
        mix(grHash2(i + vec2(0.0, 1.0)), grHash2(i + vec2(1.0, 1.0)), f.x),
        f.y
    );
}
float grFbm2(vec2 p) {
    float v = 0.0, a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
        v += a * grNoise2(p);
        p = rot * p * 2.04 + vec2(11.7, 5.3);
        a *= 0.5;
    }
    return v;
}
// Shared meter-scale golf-rough color variation (soft muted parkland green, matching Unity rough reference).
vec3 grassMacroTint(vec2 xy) {
    float m1 = grFbm2(xy * 0.042 + vec2(3.1, 7.4));
    float m2 = grFbm2(xy * 0.135 + vec2(19.2, 2.8));
    float patchMid = grFbm2(xy * 0.36 + vec2(12.4, 5.9));
    float lush = smoothstep(0.48, 0.84, grFbm2(xy * 0.085 + vec2(47.1, 9.2)));
    float warm = smoothstep(0.56, 0.88, grFbm2(xy * 0.068 + vec2(31.4, 14.9)));

    vec3 deepRough = vec3(0.82, 0.90, 0.82);
    vec3 midRough  = vec3(0.99, 1.01, 0.94);
    vec3 sunRough  = vec3(1.10, 1.08, 0.88);
    vec3 lushGreen = vec3(0.89, 1.02, 0.86);
    vec3 warmRough = vec3(1.13, 1.06, 0.84);

    vec3 col = mix(deepRough, midRough, smoothstep(0.20, 0.74, m1));
    col = mix(col, sunRough, smoothstep(0.40, 0.84, m2) * 0.54);
    col = mix(col, lushGreen, lush * 0.32);
    col = mix(col, warmRough, warm * 0.28);
    col *= mix(vec3(0.90, 0.93, 0.90), vec3(1.10, 1.07, 0.94), smoothstep(0.22, 0.78, patchMid));
    return col;
}
// Shared decimeter-scale clump depth/luminance shading (0.80..1.18).
float grassClumpShade(vec2 xy) {
    float c1 = grFbm2(xy * 0.78 + vec2(7.7, 23.1));
    float c2 = grNoise2(xy * 2.05 + vec2(15.3, 4.8));
    return 0.79 + 0.29 * c1 + 0.10 * c2;
}
// Shared decimeter-scale directional flow field for coherent grass swirls/patches.
vec2 grassFlowDir(vec2 xy) {
    float a = grFbm2(xy * 0.42 + vec2(4.3, 11.7)) * 6.2831853
            + grFbm2(xy * 1.18 + vec2(17.1, 2.9)) * 1.85;
    return vec2(cos(a), sin(a));
}
// Shared decimeter-scale height variation (0.66..1.38).
float grassClumpHeight(vec2 xy) {
    float h1 = grFbm2(xy * 0.54 + vec2(2.3, 8.1));
    float h2 = grNoise2(xy * 1.45 + vec2(11.4, 3.7));
    return 0.66 + 0.52 * h1 + 0.20 * h2;
}
`;

const srgbToLin = (v: number) => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);

interface TurfTextures {
    albedo: Texture;
    normal: Texture;
    roughness: Texture;
    meanLinear: Vector3;
    darkLinear: Vector3;
    tipLinear: Vector3;
}

/**
 * Generate a rich, dense, muted parkland-green 1024x1024 seamless golf-rough turf PBR set.
 * Built in four depth passes following a tileable flow field so it reads as thick rough grass
 * with dark crevices and overlapping blades both close up and far away — even without 3D blades.
 */
function makeTurfTextures(): TurfTextures {
    const N = 1024;
    const c = document.createElement('canvas');
    c.width = c.height = N;
    const g = c.getContext('2d')!;

    const H = new Float32Array(N * N);

    // Tileable decimeter-scale base undulation so distant terrain retains tactile rough-clump relief
    const TAU = Math.PI * 2;
    for (let y = 0; y < N; y++) {
        const ny = (y / N) * TAU;
        const row = y * N;
        for (let x = 0; x < N; x++) {
            const nx = (x / N) * TAU;
            const u =
                0.24 * Math.sin(nx * 2 + 0.7) * Math.cos(ny * 2 - 0.4) +
                0.20 * Math.sin(nx * 3 - ny * 2 + 1.3) +
                0.16 * Math.cos(nx * 5 + ny * 4 + 2.1) +
                0.14 * Math.sin(nx * 7 - ny * 6 - 0.8);
            H[row + x] = 0.28 + 0.15 * u;
        }
    }

    // Deep shaded rough under-thatch base (muted dark grass green, natural crevices)
    g.fillStyle = '#253118';
    g.fillRect(0, 0, N, N);

    let seed = 517293;
    const rnd = () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822507) + 0x9e3779b9 | 0) >>> 0) / 4294967296;

    // Decimeter-scale shaded crevices & lush grass clump mottling (survives mipmapping out to 40+ m!)
    for (let i = 0; i < 1150; i++) {
        const x = rnd() * N, y = rnd() * N;
        const r = 14 + rnd() * 54;
        const kind = rnd();
        let hue: number, sat: number, lit: number;
        if (kind < 0.34) {
            // Deep shaded under-canopy crevices between rough tufts
            hue = 82 + rnd() * 14; sat = 24 + rnd() * 10; lit = 13 + rnd() * 5;
        } else if (kind < 0.74) {
            // Core muted parkland golf-rough green clumps
            hue = 76 + rnd() * 12; sat = 26 + rnd() * 10; lit = 24 + rnd() * 7;
        } else {
            // Soft sunlit warm-green tuft crests
            hue = 70 + rnd() * 10; sat = 28 + rnd() * 10; lit = 31 + rnd() * 6;
        }
        g.fillStyle = `hsla(${hue}, ${sat}%, ${lit}%, 0.24)`;
        for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
            const px = x + ox * N, py = y + oy * N;
            if (px + r < 0 || px - r > N || py + r < 0 || py - r > N) continue;
            g.beginPath();
            g.arc(px, py, r, 0, TAU);
            g.fill();
        }
    }

    // Seamless periodic 2D flow field so ground blades lay in natural decimeter swirls
    const flowAngleAt = (x: number, y: number) => {
        const u = (x / N) * TAU;
        const v = (y / N) * TAU;
        return (
            1.45 * Math.sin(u * 2 + Math.cos(v * 2) * 1.1 + 0.5) +
            1.15 * Math.cos(v * 3 - Math.sin(u * 2) * 0.9 - 0.8) +
            0.75 * Math.sin(u * 4 + v * 3 + 1.9)
        );
    };

    const stampHeightLine = (x0: number, y0: number, x1: number, y1: number, hVal: number, thick: boolean) => {
        const dx = x1 - x0, dy = y1 - y0;
        const steps = Math.max(3, Math.ceil(Math.hypot(dx, dy) * 0.75));
        for (let s = 0; s <= steps; s++) {
            const t = s / steps;
            const cx = Math.round(x0 + dx * t);
            const cy = Math.round(y0 + dy * t);
            const tipH = hVal * (0.62 + 0.38 * t);
            const yy = ((cy % N) + N) % N;
            const xx = ((cx % N) + N) % N;
            const idx = yy * N + xx;
            if (tipH > H[idx]!) H[idx] = H[idx]! * 0.35 + tipH * 0.65;
            if (thick) {
                const idxR = yy * N + ((xx + 1) % N);
                const idxD = ((yy + 1) % N) * N + xx;
                const sh = tipH * 0.85;
                if (sh > H[idxR]!) H[idxR] = H[idxR]! * 0.5 + sh * 0.5;
                if (sh > H[idxD]!) H[idxD] = H[idxD]! * 0.5 + sh * 0.5;
            }
        }
    };

    // 4 depth passes of interwoven curved rough blades (deep dark roots -> mid canopy -> sunlit warm-green tips)
    const totalBlades = 54000;
    g.lineCap = 'round';
    for (let i = 0; i < totalBlades; i++) {
        const layer = i / totalBlades;
        const x = rnd() * N, y = rnd() * N;
        const flow = flowAngleAt(x, y);
        const ang = rnd() < 0.64 ? flow + (rnd() - 0.5) * 1.40 : rnd() * TAU;

        let len: number, lw: number, hue: number, sat: number, lit: number, alpha: number, hVal: number;
        if (layer < 0.24) {
            // Pass 1: deep shadowed under-thatch & dark inter-blade pockets (gives real depth!)
            len = 13 + rnd() * 17;
            lw = 2.0 + rnd() * 1.6;
            hue = 82 + rnd() * 13;
            sat = 25 + rnd() * 9;
            lit = 13 + rnd() * 5;
            alpha = 0.86;
            hVal = 0.22 + rnd() * 0.14;
        } else if (layer < 0.54) {
            // Pass 2: lower tangled shaded green rough blades
            len = 14 + rnd() * 20;
            lw = 1.6 + rnd() * 1.2;
            hue = 78 + rnd() * 12;
            sat = 27 + rnd() * 9;
            lit = 21 + rnd() * 6;
            alpha = 0.86;
            hVal = 0.42 + rnd() * 0.18;
        } else if (layer < 0.82) {
            // Pass 3: main golf-rough muted green blade body
            len = 13 + rnd() * 19;
            lw = 1.3 + rnd() * 1.0;
            hue = 75 + rnd() * 11;
            sat = 28 + rnd() * 10;
            lit = 27 + rnd() * 6;
            alpha = 0.88;
            hVal = 0.64 + rnd() * 0.18;
        } else {
            // Pass 4: upper sunlit fresh-green blade tips (warm-green, never white/silver!)
            len = 11 + rnd() * 17;
            lw = 1.0 + rnd() * 0.9;
            const subtleWarm = rnd() < 0.14;
            hue = subtleWarm ? 64 + rnd() * 8 : 71 + rnd() * 11;
            sat = subtleWarm ? 26 + rnd() * 8 : 30 + rnd() * 10;
            lit = subtleWarm ? 32 + rnd() * 6 : 33 + rnd() * 7;
            alpha = 0.86;
            hVal = 0.82 + rnd() * 0.18;
        }

        const curve = (rnd() - 0.5) * 0.78;
        const x1 = x + Math.cos(ang) * len;
        const y1 = y + Math.sin(ang) * len;
        const mx = (x + x1) * 0.5 - Math.sin(ang) * len * curve * 0.44;
        const my = (y + y1) * 0.5 + Math.cos(ang) * len * curve * 0.44;

        g.strokeStyle = `hsla(${hue}, ${sat}%, ${lit}%, ${alpha})`;
        g.lineWidth = lw;

        for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
            const bx = x + ox * N, by = y + oy * N;
            const ex = x1 + ox * N, ey = y1 + oy * N;
            if (Math.max(bx, ex) < -4 || Math.min(bx, ex) > N + 4 || Math.max(by, ey) < -4 || Math.min(by, ey) > N + 4) continue;
            g.beginPath();
            g.moveTo(bx, by);
            g.quadraticCurveTo(mx + ox * N, my + oy * N, ex, ey);
            g.stroke();
        }
        if (i % 2 === 0) stampHeightLine(x, y, x1, y1, hVal, lw > 1.7);
    }

    const albedo = new CanvasTexture(c);
    albedo.colorSpace = SRGBColorSpace;
    albedo.wrapS = albedo.wrapT = RepeatWrapping;
    albedo.anisotropy = 8;

    // Measure exact mean, dark-crevice, and sunlit-tip linear RGB so 3D blades lock 1:1 to ground!
    const imgData = g.getImageData(0, 0, N, N).data;
    const samples: { r: number; g: number; b: number; lum: number }[] = [];
    let sumR = 0, sumG = 0, sumB = 0;
    for (let i = 0; i < imgData.length; i += 16) {
        const r = srgbToLin(imgData[i]! / 255);
        const gv = srgbToLin(imgData[i + 1]! / 255);
        const b = srgbToLin(imgData[i + 2]! / 255);
        sumR += r; sumG += gv; sumB += b;
        samples.push({ r, g: gv, b, lum: 0.2126 * r + 0.7152 * gv + 0.0722 * b });
    }
    const meanLinear = new Vector3(sumR / samples.length, sumG / samples.length, sumB / samples.length);

    samples.sort((a, b) => a.lum - b.lum);
    const band = Math.max(1, Math.floor(samples.length * 0.20));
    let dR = 0, dG = 0, dB = 0, tR = 0, tG = 0, tB = 0;
    for (let i = 0; i < band; i++) {
        const lo = samples[i]!;
        const hi = samples[samples.length - 1 - i]!;
        dR += lo.r; dG += lo.g; dB += lo.b;
        tR += hi.r; tG += hi.g; tB += hi.b;
    }
    const darkLinear = new Vector3(dR / band, dG / band, dB / band);
    const tipLinear = new Vector3(tR / band, tG / band, tB / band);

    // Smooth height field slightly for clean, non-sparkly normal relief
    const Hs = new Float32Array(N * N);
    for (let y = 0; y < N; y++) {
        const ym = ((y - 1 + N) % N) * N, y0 = y * N, yp = ((y + 1) % N) * N;
        for (let x = 0; x < N; x++) {
            const xm = (x - 1 + N) % N, xp = (x + 1) % N;
            Hs[y0 + x] = (
                H[ym + xm]! + 2 * H[ym + x]! + H[ym + xp]! +
                2 * H[y0 + xm]! + 4 * H[y0 + x]! + 2 * H[y0 + xp]! +
                H[yp + xm]! + 2 * H[yp + x]! + H[yp + xp]!
            ) / 16;
        }
    }

    const normData = new Uint8Array(N * N * 4);
    const roughData = new Uint8Array(N * N * 4);
    const strength = 1.55;
    for (let y = 0; y < N; y++) {
        const ym = ((y - 1 + N) % N) * N, y0 = y * N, yp = ((y + 1) % N) * N;
        for (let x = 0; x < N; x++) {
            const xm = (x - 1 + N) % N, xp = (x + 1) % N;
            const tl = Hs[ym + xm]!, tc = Hs[ym + x]!, tr = Hs[ym + xp]!;
            const ml = Hs[y0 + xm]!, mc = Hs[y0 + x]!, mr = Hs[y0 + xp]!;
            const bl = Hs[yp + xm]!, bc = Hs[yp + x]!, br = Hs[yp + xp]!;
            const dx = (tr + 2 * mr + br) - (tl + 2 * ml + bl);
            const dy = (bl + 2 * bc + br) - (tl + 2 * tc + tr);
            let nx = -dx * strength, ny = dy * strength, nz = 1.0;
            const inv = 1 / Math.hypot(nx, ny, nz);
            nx *= inv; ny *= inv; nz *= inv;
            const idx = (y0 + x) * 4;
            normData[idx] = Math.round((nx * 0.5 + 0.5) * 255);
            normData[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
            normData[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
            normData[idx + 3] = 255;

            const rv = Math.round((0.96 - mc * 0.11) * 255);
            roughData[idx] = roughData[idx + 1] = roughData[idx + 2] = rv;
            roughData[idx + 3] = 255;
        }
    }

    const normal = new DataTexture(normData, N, N, RGBAFormat, UnsignedByteType);
    normal.wrapS = normal.wrapT = RepeatWrapping;
    normal.generateMipmaps = true;
    normal.anisotropy = 8;
    normal.needsUpdate = true;

    const roughness = new DataTexture(roughData, N, N, RGBAFormat, UnsignedByteType);
    roughness.wrapS = roughness.wrapT = RepeatWrapping;
    roughness.generateMipmaps = true;
    roughness.anisotropy = 8;
    roughness.needsUpdate = true;

    return { albedo, normal, roughness, meanLinear, darkLinear, tipLinear };
}

/** Multi-scale PBR golf-rough ground plane that carries crisp grass grain from 0 m to the horizon. */
function makeTurfGround(tex: TurfTextures): Mesh {
    const geo = new CircleGeometry(480, 96);
    const mat = new MeshStandardMaterial({
        map: tex.albedo,
        normalMap: tex.normal,
        normalScale: new Vector2(0.68, 0.68),
        roughnessMap: tex.roughness,
        roughness: 1.0,
        metalness: 0,
        envMapIntensity: 0.72,
    });

    mat.onBeforeCompile = shader => {
        shader.uniforms.uTurfMean = { value: tex.meanLinear.clone() };
        shader.vertexShader = /* glsl */ `varying vec3 vGrWorldPos;\n` + shader.vertexShader
            .replace('#include <begin_vertex>', /* glsl */ `
                #include <begin_vertex>
                vGrWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
            `);
        shader.fragmentShader = /* glsl */ `
            uniform vec3 uTurfMean;
            varying vec3 vGrWorldPos;
            ${SHARED_GRASS_GLSL}
        ` + shader.fragmentShader
            .replace('#include <map_fragment>', /* glsl */ `
                vec2 gXY = vGrWorldPos.xy;
                mat2 gRot1 = mat2(0.82, 0.57, -0.57, 0.82);
                mat2 gRot2 = mat2(-0.46, 0.89, -0.89, -0.46);
                // 3 scales: close interwoven blades (~1.18 m), mid decimeter tufts (~3.4 m), far rough grain (~10.5 m)
                vec2 gUv1 = gXY * 0.85;
                vec2 gUv2 = (gRot1 * gXY) * 0.29 + vec2(0.37, 0.61);
                vec2 gUv3 = (gRot2 * gXY) * 0.095 + vec2(0.73, 0.19);
                float gCamDist = length(cameraPosition - vGrWorldPos);
                float gPatchMix = smoothstep(0.22, 0.78, grFbm2(gXY * 0.16 + vec2(9.1, 4.3)));

                vec3 turf1 = texture2D(map, gUv1).rgb;
                vec3 turf2 = texture2D(map, gUv2).rgb;
                vec3 turf3 = texture2D(map, gUv3).rgb;

                float midWeight = mix(0.24, 0.62, smoothstep(5.0, 22.0, gCamDist));
                vec3 turfCol = mix(turf1, turf2, clamp(midWeight + 0.14 * gPatchMix, 0.0, 0.85));
                float farWeight = smoothstep(22.0, 75.0, gCamDist) * 0.45;
                turfCol = mix(turfCol, turf3, farWeight);
                turfCol = mix(turfCol, uTurfMean, smoothstep(80.0, 220.0, gCamDist) * 0.35);

                // Shared meter + decimeter variation matching 3D grass 1:1
                vec3 macro = grassMacroTint(gXY);
                float clumpShade = grassClumpShade(gXY);
                turfCol *= macro * clumpShade;

                // Subtle shaded root-collar ground darkening right under the trunk base (0..0.44 m)
                float rootDist = length(gXY);
                float duffNoise = grFbm2(gXY * 2.4 + vec2(5.2, 8.7));
                float duffMask = smoothstep(0.46, 0.14, rootDist + (duffNoise - 0.5) * 0.16) * 0.30;
                vec3 duffCol = vec3(0.055, 0.058, 0.034) * (0.85 + 0.30 * duffNoise);
                turfCol = mix(turfCol, duffCol, duffMask);

                diffuseColor.rgb *= turfCol;
            `)
            .replace('#include <roughnessmap_fragment>', /* glsl */ `
                float roughnessFactor = roughness;
                #ifdef USE_ROUGHNESSMAP
                    float r1 = texture2D(roughnessMap, gUv1).g;
                    float r2 = texture2D(roughnessMap, gUv2).g;
                    roughnessFactor *= mix(r1, r2, midWeight);
                #endif
            `)
            .replace('#include <normal_fragment_maps>', /* glsl */ `
                #ifdef USE_NORMALMAP_TANGENTSPACE
                    vec3 n1 = texture2D(normalMap, gUv1).xyz * 2.0 - 1.0;
                    vec3 n2 = texture2D(normalMap, gUv2).xyz * 2.0 - 1.0;
                    n2.xy = vec2(0.82 * n2.x - 0.57 * n2.y, 0.57 * n2.x + 0.82 * n2.y);
                    float t0 = grFbm2(gXY * 0.62 + vec2(4.1, 13.7));
                    float tx = grFbm2((gXY + vec2(0.28, 0.0)) * 0.62 + vec2(4.1, 13.7)) - t0;
                    float ty = grFbm2((gXY + vec2(0.0, 0.28)) * 0.62 + vec2(4.1, 13.7)) - t0;
                    float nBoost = mix(1.0, 0.55, smoothstep(14.0, 85.0, gCamDist));
                    vec3 mapN = normalize(mix(n1, n2, midWeight));
                    mapN.xy = mapN.xy * normalScale * nBoost + vec2(-tx, -ty) * 0.78;
                    normal = normalize(tbn * normalize(mapN));
                #endif
            `)
            .replace('#include <aomap_fragment>', /* glsl */ `
                #include <aomap_fragment>
                // Keep rich sky-dome diffuse fill (so shadows stay lush dark green!) while killing grazing silver specular
                reflectedLight.indirectSpecular *= 0.03;
                reflectedLight.directSpecular *= 0.14;
            `);
    };

    const ground = new Mesh(geo, mat);
    ground.receiveShadow = true;
    return ground;
}

interface BladeLayerSpec {
    tileM: number;
    count: number;
    bladesPerPatch: number;
    patchRadiusM: number;
    segments: 1 | 2 | 3; // 3 = 5 tris (close), 2 = 3 tris (mid), 1 = 1 tri (far)
    widthMinM: number;
    widthMaxM: number;
    heightMinM: number;
    heightMaxM: number;
    widthGrowFar: number;
    flowCoherence: number;
    fadeStartM: number;
    fadeEndM: number;
    fadeSpanM: number;
    seed: number;
}

/**
 * Build a patch of N individual tapered, strongly arching geometric 3D grass blades (Stix-style, zero alpha cards).
 * Each vertex carries parametric blade attributes so the vertex shader bends every blade smoothly along
 * a world-space decimeter flow field + individual crossing angle + wind sway.
 */
function makeGeometricBladePatchGeometry(spec: BladeLayerSpec): BufferGeometry {
    const pos: number[] = [];
    const norm: number[] = [];
    const bladeBase: number[] = [];  // (ox, oy, bladeToneHash)
    const bladeShape: number[] = []; // (tHeight 0..1, side -1..1, halfWidthM, heightM)
    const bladeDir: number[] = [];   // (localDirX, localDirY, droopFactor)
    const idx: number[] = [];

    let seed = spec.seed ^ 0x5f3759df;
    const rnd = () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822507) + 0x9e3779b9 | 0) >>> 0) / 4294967296;

    const segs = spec.segments;
    for (let b = 0; b < spec.bladesPerPatch; b++) {
        // Organic Vogel spiral + jitter -> continuous interweaving carpet with zero ring artifacts
        const angPos = b * 2.3999632 + (rnd() - 0.5) * 0.85;
        const rad = Math.sqrt((b + 0.2 + rnd() * 0.7) / spec.bladesPerPatch) * spec.patchRadiusM;
        const ox = Math.cos(angPos) * rad;
        const oy = Math.sin(angPos) * rad;

        const localYaw = rnd() * Math.PI * 2;
        const dirX = Math.cos(localYaw);
        const dirY = Math.sin(localYaw);

        const baseW = (spec.widthMinM + rnd() * (spec.widthMaxM - spec.widthMinM)) * 0.5;
        const height = spec.heightMinM + rnd() * (spec.heightMaxM - spec.heightMinM);
        // Stronger, varied Stix-style arching: upright (~0.42), graceful arch (~0.75..1.15), low sweeping (~1.42)
        const droop = 0.40 + Math.pow(rnd(), 0.85) * 1.05;
        const toneHash = rnd();

        const baseVert = pos.length / 3;

        // Lower rows: pairs of left/right vertices tapering gracefully toward a crisp pointed tip
        for (let r = 0; r < segs; r++) {
            const t = r / segs;
            const taper = Math.pow(1.0 - t, 0.76);
            const hw = baseW * taper;
            for (const side of [-1, 1]) {
                pos.push(ox, oy, 0);
                norm.push(0, 0, 1);
                bladeBase.push(ox, oy, toneHash);
                bladeShape.push(t, side, hw, height);
                bladeDir.push(dirX, dirY, droop);
            }
        }
        // Pointed blade tip vertex (t = 1, side = 0, hw = 0)
        const tipVert = pos.length / 3;
        pos.push(ox, oy, 0);
        norm.push(0, 0, 1);
        bladeBase.push(ox, oy, toneHash);
        bladeShape.push(1.0, 0.0, 0.0, height);
        bladeDir.push(dirX, dirY, droop);

        for (let r = 0; r < segs - 1; r++) {
            const r0 = baseVert + r * 2;
            const r1 = r0 + 2;
            idx.push(r0, r0 + 1, r1 + 1, r0, r1 + 1, r1);
        }
        const lastPair = baseVert + (segs - 1) * 2;
        idx.push(lastPair, lastPair + 1, tipVert);
    }

    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    geo.setAttribute('normal', new BufferAttribute(new Float32Array(norm), 3));
    geo.setAttribute('aBladeBase', new BufferAttribute(new Float32Array(bladeBase), 3));
    geo.setAttribute('aBladeShape', new BufferAttribute(new Float32Array(bladeShape), 4));
    geo.setAttribute('aBladeDir', new BufferAttribute(new Float32Array(bladeDir), 3));
    geo.setIndex(idx);
    return geo;
}

/** One world-locked, camera-centered opaque geometric 3D grass blade layer (1 draw call). */
function makeGeometricBladeLayer(
    spec: BladeLayerSpec,
    turf: TurfTextures,
    timeUniform: { value: number },
    windOn: { value: number },
    sunDir: Vector3,
): InstancedMesh {
    const geo = makeGeometricBladePatchGeometry(spec);
    const dummy = new Object3D();
    const matrices = new Float32Array(spec.count * 16);
    const baseXY = new Float32Array(spec.count * 2);
    const patchYaw = new Float32Array(spec.count);

    let seed = spec.seed;
    const rnd = () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822507) + 0x9e3779b9 | 0) >>> 0) / 4294967296;

    const gridN = Math.ceil(Math.sqrt(spec.count));
    const cell = spec.tileM / gridN;
    let placed = 0;
    for (let gy = 0; gy < gridN && placed < spec.count; gy++) {
        for (let gx = 0; gx < gridN && placed < spec.count; gx++) {
            baseXY[placed * 2] = (gx + rnd()) * cell;
            baseXY[placed * 2 + 1] = (gy + rnd()) * cell;
            patchYaw[placed] = rnd() * Math.PI * 2;

            dummy.position.set(0, 0, 0);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            dummy.matrix.toArray(matrices, placed * 16);
            placed++;
        }
    }

    geo.setAttribute('aBaseXY', new InstancedBufferAttribute(baseXY.subarray(0, placed * 2), 2));
    geo.setAttribute('aPatchYaw', new InstancedBufferAttribute(patchYaw.subarray(0, placed), 1));

    // Pure opaque geometry: NO alphaTest, NO alphaToCoverage, NO mipmap grey edges!
    const mat = new MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.89,
        metalness: 0,
        side: DoubleSide,
        envMapIntensity: 0.72,
    });

    const oneNormalChunk = ShaderChunk.normal_fragment_begin.replace(
        'float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;',
        'float faceDirection = 1.0;',
    );

    mat.onBeforeCompile = shader => {
        shader.uniforms.uTime = timeUniform;
        shader.uniforms.uWind = windOn;
        shader.uniforms.uSunDir = { value: sunDir.clone().normalize() };
        shader.uniforms.uTurfMean = { value: turf.meanLinear.clone() };
        shader.uniforms.uTurfDark = { value: turf.darkLinear.clone() };
        shader.uniforms.uTurfTip = { value: turf.tipLinear.clone() };
        shader.uniforms.uTileM = { value: spec.tileM };
        shader.uniforms.uFadeRange = { value: new Vector3(spec.fadeStartM, spec.fadeEndM, spec.fadeSpanM) };
        shader.uniforms.uFlowMix = { value: spec.flowCoherence };
        shader.uniforms.uWidthGrow = { value: spec.widthGrowFar };

        shader.vertexShader = /* glsl */ `
            uniform float uTime;
            uniform float uWind;
            uniform float uTileM;
            uniform vec3 uFadeRange;
            uniform float uFlowMix;
            uniform float uWidthGrow;
            attribute vec3 aBladeBase;
            attribute vec4 aBladeShape;
            attribute vec3 aBladeDir;
            attribute vec2 aBaseXY;
            attribute float aPatchYaw;
            varying float vBladeT;
            varying float vBladeSide;
            varying float vBladeTone;
            varying float vFade;
            varying vec3 vGrassWorldPos;
            ${SHARED_GRASS_GLSL}
        ` + shader.vertexShader
            .replace('#include <beginnormal_vertex>', /* glsl */ `
                #include <beginnormal_vertex>
                vec2 halfT = vec2(uTileM * 0.5);
                vec2 wrappedRel = mod(aBaseXY - cameraPosition.xy + halfT, uTileM) - halfT;
                vec2 patchWorldXY = cameraPosition.xy + wrappedRel;

                float cy = cos(aPatchYaw), sy = sin(aPatchYaw);
                vec2 localOff = vec2(
                    aBladeBase.x * cy - aBladeBase.y * sy,
                    aBladeBase.x * sy + aBladeBase.y * cy
                );
                vec2 bladeWorldXY = patchWorldXY + localOff;

                vec2 snapKey = floor(patchWorldXY * 20.0 + 0.5);
                float patchDropRank = grHash2(snapKey + vec2(3.7, 11.3));
                float patchTone = grHash2(snapKey + vec2(29.3, 7.1));

                float distToCam = length(wrappedRel);
                float edgeMargin = max(abs(wrappedRel.x), abs(wrappedRel.y));
                float fadeSpan = max(uFadeRange.z, 1.5);
                float bandWidth = max(uFadeRange.y - uFadeRange.x - fadeSpan, 0.5);
                float dropStart = uFadeRange.x + patchDropRank * bandWidth;
                float radialFade = smoothstep(dropStart, dropStart + fadeSpan, distToCam);
                float boxFade = smoothstep(uTileM * 0.45, uTileM * 0.495, edgeMargin);
                vFade = clamp(max(radialFade, boxFade), 0.0, 1.0);

                // Tight trunk-core clearing so grass grows naturally right up to the bark
                float rootDist = length(bladeWorldXY);
                float rootKeep = smoothstep(0.10, 0.28, rootDist + (aBladeBase.z - 0.5) * 0.08);

                // Shared decimeter flow field blended with individual crossing blade angle
                vec2 localDir = vec2(
                    aBladeDir.x * cy - aBladeDir.y * sy,
                    aBladeDir.x * sy + aBladeDir.y * cy
                );
                vec2 flowDir = grassFlowDir(bladeWorldXY);
                vec2 bendDir = normalize(mix(localDir, flowDir, uFlowMix) + vec2(1e-5, 0.0));
                vec2 rightDir = vec2(-bendDir.y, bendDir.x);

                float bT = aBladeShape.x;
                float bSide = aBladeShape.y;
                vBladeT = bT;
                vBladeSide = bSide;
                vBladeTone = fract(aBladeBase.z * 0.72 + patchTone * 0.28);

                // Gentle curved-arch normal so blades catch soft directional form across swirls (zero black backfaces)
                vec3 softBladeN = normalize(vec3(
                    bendDir * (0.28 * bT) + rightDir * (bSide * 0.28),
                    1.0
                ));
                objectNormal = normalize(mix(softBladeN, vec3(0.0, 0.0, 1.0), clamp(0.38 + vFade * 0.62, 0.0, 1.0)));
            `)
            .replace('#include <begin_vertex>', /* glsl */ `
                #include <begin_vertex>
                float clumpH = grassClumpHeight(bladeWorldXY);
                float keepH = (1.0 - smoothstep(0.0, 0.97, vFade)) * rootKeep;

                if (keepH < 0.015) {
                    transformed = vec3(0.0, 0.0, -0.5);
                } else {
                    float bladeLen = aBladeShape.w * clumpH * keepH;
                    float distWBoost = 1.0 + smoothstep(3.0, 22.0, distToCam) * uWidthGrow;
                    float halfW = aBladeShape.z * distWBoost * mix(1.0, 0.65, vFade);

                    // Graceful Stix-style gravity arc: rises cleanly, curves strongly outward & drapes at tip
                    float droop = aBladeDir.z;
                    float t2 = bT * bT;
                    float t3 = t2 * bT;
                    float fwd = bladeLen * droop * (0.18 * bT + 0.82 * t2);
                    float z = bladeLen * (bT * (1.0 - 0.14 * droop) - 0.34 * droop * t3) - 0.004;

                    // Gentle rolling wind waves anchored at root (t = 0)
                    vec2 windOff = vec2(0.0);
                    if (uWind > 0.01) {
                        float w1 = sin(uTime * 1.45 + bladeWorldXY.x * 0.34 + bladeWorldXY.y * 0.22);
                        float w2 = sin(uTime * 2.55 + bladeWorldXY.x * 0.78 - bladeWorldXY.y * 0.61 + aBladeBase.z * 6.28);
                        float gust = (w1 * 0.72 + w2 * 0.28) * 0.020 * t2 * uWind * keepH;
                        windOff = vec2(gust, gust * 0.45);
                    }

                    vec2 xy = localOff + bendDir * fwd + rightDir * (bSide * halfW) + windOff;
                    transformed = vec3(xy.x, xy.y, z);
                }
            `)
            .replace('#include <project_vertex>', /* glsl */ `
                vec4 mvPosition = vec4( transformed, 1.0 );
                mvPosition.xy += patchWorldXY;
                vGrassWorldPos = (modelMatrix * mvPosition).xyz;
                mvPosition = modelViewMatrix * mvPosition;
                gl_Position = projectionMatrix * mvPosition;
            `)
            .replace('#include <worldpos_vertex>', /* glsl */ `
                #if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
                    vec4 worldPosition = vec4( transformed, 1.0 );
                    worldPosition.xy += patchWorldXY;
                    worldPosition = modelMatrix * worldPosition;
                #endif
            `);

        shader.fragmentShader = /* glsl */ `
            uniform vec3 uSunDir;
            uniform vec3 uTurfMean;
            uniform vec3 uTurfDark;
            uniform vec3 uTurfTip;
            varying float vBladeT;
            varying float vBladeSide;
            varying float vBladeTone;
            varying float vFade;
            varying vec3 vGrassWorldPos;
            ${SHARED_GRASS_GLSL}
        ` + shader.fragmentShader
            .replace('#include <normal_fragment_begin>', oneNormalChunk)
            .replace('#include <map_fragment>', /* glsl */ `
                // Anchor blade root -> mid -> tip directly to the ground texture's own dark/mean/tip linear RGB,
                // with richer base-to-tip gradient so individual curving blades read clearly against deep roots!
                vec3 rootCol = uTurfDark * vec3(0.76, 0.80, 0.76);
                vec3 midCol  = uTurfMean * vec3(0.99, 1.01, 0.96);
                vec3 tipCol  = uTurfTip  * vec3(1.18, 1.19, 0.96);

                float lowerMix = smoothstep(0.0, 0.48, vBladeT);
                float upperMix = smoothstep(0.40, 1.0, vBladeT);
                vec3 baseGrad = mix(rootCol, midCol, lowerMix);
                baseGrad = mix(baseGrad, tipCol, upperMix);

                // Natural per-blade green diversity (deeper cool rough <-> fresher warm sunlit shoots)
                vec3 bladeShift = mix(vec3(0.86, 0.95, 0.88), vec3(1.14, 1.08, 0.84), vBladeTone);
                float ribShade = 0.94 + 0.09 * (1.0 - abs(vBladeSide));

                vec3 macro = grassMacroTint(vGrassWorldPos.xy);
                float clumpShade = grassClumpShade(vGrassWorldPos.xy);

                vec3 bladeCol = baseGrad * bladeShift * ribShade * macro * clumpShade;
                vec3 groundMatchCol = uTurfMean * macro * clumpShade;

                // Blend smoothly into exact ground pixel albedo as blades subside at distance
                diffuseColor.rgb *= mix(bladeCol, groundMatchCol, smoothstep(0.24, 0.88, vFade));
            `)
            .replace('#include <aomap_fragment>', /* glsl */ `
                #include <aomap_fragment>
                // Match ground matte response identically (zero cool sky glare / silver sheen)
                reflectedLight.indirectSpecular *= 0.03;
                reflectedLight.directSpecular *= 0.12;
            `)
            .replace('#include <lights_fragment_end>', /* glsl */ `
                #include <lights_fragment_end>
                // Shadow-respecting subtle warm translucency: strictly zero inside tree shadows!
                float gSunLit = clamp(dot(reflectedLight.directDiffuse, vec3(0.28, 0.62, 0.10)) * 3.5, 0.0, 1.0);
                vec3 gViewW = normalize(cameraPosition - vGrassWorldPos);
                float gForward = pow(max(0.0, dot(-gViewW, uSunDir)), 2.5);
                float gTrans = (0.04 + 0.18 * gForward) * vBladeT * vBladeT * (1.0 - vFade) * gSunLit;
                reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.06, 1.12, 0.72) * gTrans;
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

/** Build the complete park ground (multi-scale golf-rough PBR turf + 3-LOD Stix-style geometric 3D blades). */
export function createParkGround(
    timeUniform: { value: number },
    windOn: { value: number },
    sunDir: Vector3,
): ParkGround {
    const group = new Group();
    const turfTex = makeTurfTextures();

    const groundMesh = makeTurfGround(turfTex);
    const bladesGroup = new Group();
    bladesGroup.add(
        // Layer 1: Dense close-up slender arching 3-segment blades (18x18 m: 10,000 patches x 18 blades = 180,000 blades)
        makeGeometricBladeLayer({
            tileM: 18,
            count: 10000,
            bladesPerPatch: 18,
            patchRadiusM: 0.14,
            segments: 3,
            widthMinM: 0.0065,
            widthMaxM: 0.0110,
            heightMinM: 0.115,
            heightMaxM: 0.205,
            widthGrowFar: 0.32,
            flowCoherence: 0.50,
            fadeStartM: 5.5,
            fadeEndM: 8.6,
            fadeSpanM: 2.4,
            seed: 771133,
        }, turfTex, timeUniform, windOn, sunDir),
        // Layer 2: Mid-range lush curved 2-segment blades (40x40 m: 16,500 patches x 14 blades = 231,000 blades)
        makeGeometricBladeLayer({
            tileM: 40,
            count: 16500,
            bladesPerPatch: 14,
            patchRadiusM: 0.24,
            segments: 2,
            widthMinM: 0.0115,
            widthMaxM: 0.0185,
            heightMinM: 0.120,
            heightMaxM: 0.205,
            widthGrowFar: 0.55,
            flowCoherence: 0.54,
            fadeStartM: 13.0,
            fadeEndM: 19.2,
            fadeSpanM: 5.0,
            seed: 882244,
        }, turfTex, timeUniform, windOn, sunDir),
        // Layer 3: Far seamless tapered 1-tri grass carpet (84x84 m: 22,000 patches x 10 blades = 220,000 blades)
        makeGeometricBladeLayer({
            tileM: 84,
            count: 22000,
            bladesPerPatch: 10,
            patchRadiusM: 0.46,
            segments: 1,
            widthMinM: 0.022,
            widthMaxM: 0.034,
            heightMinM: 0.120,
            heightMaxM: 0.195,
            widthGrowFar: 0.65,
            flowCoherence: 0.56,
            fadeStartM: 24.0,
            fadeEndM: 40.0,
            fadeSpanM: 10.5,
            seed: 993311,
        }, turfTex, timeUniform, windOn, sunDir),
    );

    group.add(groundMesh, bladesGroup);

    const setMode = (mode: GrassViewMode) => {
        groundMesh.visible = mode !== 'grass';
        bladesGroup.visible = mode !== 'ground';
    };

    return { group, setMode };
}
