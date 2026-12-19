// The tree drawn with three.js in a sunlit park setting (sky + PMREM IBL, procedural lawn with instanced
// 3D grass tufts swaying in wind, custom bark + foliage shaders with crown sky-shading, collar bark blend,
// wind sway, and backlit leaf translucency) plus full Unity TreeLab view features:
//   - Editor-style flight (right-mouse hold + WASD/QE/Shift + wheel for fly speed; also free WASD/QE)
//   - Orbit (left drag), pan/lift (middle drag or shift-left drag), zoom (wheel), F frame, arrows 45 deg/height
//   - View compass state & controls (8 sides, 4 heights, distances, lab shots)
//   - Lab tools: 3D Scale overlay, Leaves on/off, Wind on/off, Detail Auto/LOD0..N
//   - Keep & Compare side-by-side tree with label
//   - Fast off-screen/single-frame Seed Gallery thumbnail rendering
// Space: generator is Z-up, so camera.up is (0, 0, 1).
import {
    ACESFilmicToneMapping, BufferAttribute, BufferGeometry, CanvasTexture, ClampToEdgeWrapping,
    DirectionalLight, DoubleSide, FogExp2, Group, HemisphereLight, MathUtils,
    Mesh, MeshPhysicalMaterial, MeshStandardMaterial, PCFSoftShadowMap, PerspectiveCamera,
    PMREMGenerator, RepeatWrapping, Scene, ShaderChunk, ShaderMaterial, SphereGeometry, SRGBColorSpace,
    TextureLoader, Vector2, Vector3, WebGLRenderer,
    type Texture,
} from 'three';
import type { TreeBuild, TreeMesh } from '@tree-tool/trees/generator';
import type { BuiltMeasures } from './worker';
import { createParkGround, type GrassViewMode } from './grass';
import { buildScaleOverlay, disposeGroup, makeTextPlane } from './scale3d';

export interface View { yawDeg: number; pitchDeg: number; distanceM: number; targetZ: number }

export type HeightMode = 'low' | 'level' | 'high' | 'top';
/** The A/B comparison's camera shots: the whole tree, the bark at chest height, up from inside the crown, and
 *  standing 5, 15 or 30 m away at eye height. */
export const AB_SHOTS = [
    { id: 'full', label: 'Whole tree' },
    { id: 'bark', label: 'Bark' },
    { id: 'inside', label: 'Inside crown' },
    { id: '5', label: '5 m' },
    { id: '15', label: '15 m' },
    { id: '30', label: '30 m' },
] as const;
export type AbShot = typeof AB_SHOTS[number]['id'];

export interface CameraInfo {
    sideDeg: number;
    sideName: string;
    heightMode: HeightMode | '';
    distanceM: number;
    camZ: number;
    aimed: boolean;
    flying: boolean;
    flySpeed: number;
    label: string;
    drawnLod: number;
}

export interface TreePictures {
    bark: string | null;
    barkNormal?: string | null;
    barkRough?: string | null;
    barkAo?: string | null;
    barkHeight?: string | null;
    barkUpper?: string | null;
    barkUpperNormal?: string | null;
    barkUpperRough?: string | null;
    barkUpperHeight?: string | null;
    barkLowerFrom?: number;
    barkLowerTo?: number;
    barkLowerTile?: [number, number];
    barkUpperTile?: [number, number];
    barkTiling?: boolean;
    barkUpperShade?: number;
    barkUpperShadeM?: number;
    barkRelief?: number;
    barkParallax?: number;
    leaves: string | null;
    leavesNormal?: string | null;
    leavesRough?: string | null;
    leavesAo?: string | null;
    leavesTrans?: string | null;
    leafTint?: [number, number, number];
    barkLowerGain?: number;
    barkTint?: [number, number, number];
    needles: boolean;
    oneNormal?: boolean;
    skyReflection?: number;
}

export interface TextureHsl {
    hueDeg: number;
    satPct: number;
    lightPct: number;
}

export interface LabShot {
    id: string;
    label: string;
    apply: (heightM: number, reachM: number) => { eye: [number, number, number]; target: [number, number, number] };
}

export const LAB_SHOTS: LabShot[] = [
    { id: 'front', label: 'Front (form)', apply: (H, R) => ({ eye: [0, -Math.max(12, H * 2.1, R * 3.0), H * 0.48], target: [0, 0, H * 0.48] }) },
    { id: 'three-quarter', label: '3/4 front-right', apply: (H, R) => { const d = Math.max(12, H * 2.0, R * 2.8); return { eye: [d * 0.65, -d * 0.76, H * 0.55], target: [0, 0, H * 0.46] }; } },
    { id: 'under', label: 'Under canopy (eye)', apply: (H, R) => ({ eye: [R * 0.45, -Math.max(3.5, R * 0.85), 1.7], target: [0, 0, H * 0.62] }) },
    { id: 'foot', label: 'Trunk & root foot', apply: () => ({ eye: [1.8, -3.2, 1.0], target: [0, 0, 0.85] }) },
    { id: 'grass-low', label: 'Grass close (low)', apply: () => ({ eye: [1.5, -2.6, 0.85], target: [0.0, 0.8, 0.20] }) },
    { id: 'grass-oblique', label: 'Grass & shadow (oblique)', apply: () => ({ eye: [2.2, -9.8, 6.2], target: [-0.6, 0.6, 0.2] }) },
    { id: 'crown-top', label: 'Crown from above', apply: (H, R) => ({ eye: [0, -Math.max(4, R * 0.8), H + Math.max(10, R * 2.4)], target: [0, 0, H * 0.6] }) },
    { id: 'dist-60', label: 'Distance 60 m', apply: (H) => ({ eye: [0, -60, H * 0.48], target: [0, 0, H * 0.48] }) },
    { id: 'dist-120', label: 'Distance 120 m', apply: (H) => ({ eye: [0, -120, H * 0.48], target: [0, 0, H * 0.48] }) },
];

export const COMPASS_SIDES: { id: string; label: string; deg: number }[] = [
    { id: 'front', label: 'Front', deg: 0 },
    { id: 'front-right', label: 'Front-right', deg: 45 },
    { id: 'right', label: 'Right', deg: 90 },
    { id: 'back-right', label: 'Back-right', deg: 135 },
    { id: 'back', label: 'Back', deg: 180 },
    { id: 'back-left', label: 'Back-left', deg: 225 },
    { id: 'left', label: 'Left', deg: 270 },
    { id: 'front-left', label: 'Front-left', deg: 315 },
];

const HEIGHT_ORDER: HeightMode[] = ['low', 'level', 'high', 'top'];
const FLY_SPEED_KEY = 'treelab.flySpeed';
const BARK_FALLBACK = 0x7a5e4a;
const LEAVES_FALLBACK = 0x4a6b33;

const HSL_GLSL = /* glsl */ `
vec3 ttRgbToHsl(vec3 c) {
    float hi = max(c.r, max(c.g, c.b));
    float lo = min(c.r, min(c.g, c.b));
    float l = 0.5 * (hi + lo);
    float d = hi - lo;
    if (d < 1e-5) return vec3(0.0, 0.0, l);
    float s = l > 0.5 ? d / max(2.0 - hi - lo, 1e-5) : d / max(hi + lo, 1e-5);
    float h = hi == c.r ? ((c.g - c.b) / d + (c.g < c.b ? 6.0 : 0.0))
            : hi == c.g ? ((c.b - c.r) / d + 2.0)
            : ((c.r - c.g) / d + 4.0);
    return vec3(h / 6.0, s, l);
}
float ttHue2Rgb(float p, float q, float t) {
    t = fract(t);
    if (t < 1.0 / 6.0) return p + (q - p) * 6.0 * t;
    if (t < 0.5) return q;
    if (t < 2.0 / 3.0) return p + (q - p) * (2.0 / 3.0 - t) * 6.0;
    return p;
}
vec3 ttHslToRgb(vec3 hsl) {
    float h = hsl.x, s = hsl.y, l = hsl.z;
    if (s < 1e-5) return vec3(l);
    float q = l < 0.5 ? l * (1.0 + s) : l + s - l * s;
    float p = 2.0 * l - q;
    return vec3(ttHue2Rgb(p, q, h + 1.0 / 3.0), ttHue2Rgb(p, q, h), ttHue2Rgb(p, q, h - 1.0 / 3.0));
}
vec3 ttApplyHsl(vec3 linCol, vec3 adj) {
    if (abs(adj.x) + abs(adj.y) + abs(adj.z) < 1e-4) return linCol;
    vec3 srgb = pow(max(linCol, vec3(0.0)), vec3(1.0 / 2.2));
    vec3 hsl = ttRgbToHsl(clamp(srgb, 0.0, 1.0));
    hsl.x = fract(hsl.x + adj.x);
    hsl.y = clamp(adj.y >= 0.0 ? mix(hsl.y, 1.0, adj.y) : hsl.y * (1.0 + adj.y), 0.0, 1.0);
    hsl.z = clamp(adj.z >= 0.0 ? mix(hsl.z, 1.0, adj.z) : hsl.z * (1.0 + adj.z), 0.0, 1.0);
    return pow(max(ttHslToRgb(hsl), vec3(0.0)), vec3(2.2));
}
`;

/** Stand-in foliage for a tree whose leaf picture is not loaded locally. */
function standIn(needles: boolean): Texture {
    const size = 512, c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d')!;
    let s = 12345;
    const rnd = () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
    if (needles) {
        g.lineCap = 'round';
        for (let i = 0; i < 260; i++) {
            const x = rnd() * size, y = rnd() * size, len = 14 + rnd() * 16, dir = rnd() * Math.PI * 2;
            for (let k = 0; k < 14; k++) {
                const a = dir + (rnd() - 0.5) * 2.4, l = len * (0.6 + rnd() * 0.4);
                g.strokeStyle = `hsl(${95 + rnd() * 25}, ${30 + rnd() * 20}%, ${18 + rnd() * 14}%)`;
                g.lineWidth = 1.6 + rnd() * 1.2;
                g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
            }
        }
    } else for (let i = 0; i < 1400; i++) {
        const x = rnd() * size, y = rnd() * size, r = 5 + rnd() * 9;
        g.save(); g.translate(x, y); g.rotate(rnd() * Math.PI * 2);
        g.fillStyle = `hsl(${90 + rnd() * 30}, ${35 + rnd() * 20}%, ${22 + rnd() * 16}%)`;
        g.beginPath(); g.ellipse(0, 0, r, r * 0.42, 0, 0, Math.PI * 2); g.fill();
        g.restore();
    }
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    t.wrapS = t.wrapT = RepeatWrapping;
    return t;
}

/** Procedural partly-cloudy sky dome (z-up) for background and PMREM environment lighting. */
function makeSkyDome(sunDir: Vector3): Mesh {
    const geo = new SphereGeometry(560, 32, 20);
    const mat = new ShaderMaterial({
        side: 1,
        depthWrite: false,
        uniforms: { uSunDir: { value: sunDir.clone().normalize() } },
        vertexShader: /* glsl */ `
            varying vec3 vDir;
            void main() {
                vDir = normalize(position);
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: /* glsl */ `
            uniform vec3 uSunDir;
            varying vec3 vDir;
            float hash(vec2 p) {
                p = fract(p * vec2(123.34, 456.21));
                p += dot(p, p + 45.32);
                return fract(p.x * p.y);
            }
            float noise(vec2 p) {
                vec2 i = floor(p), f = fract(p);
                f = f * f * (3.0 - 2.0 * f);
                return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                           mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
            }
            float fbm(vec2 p) {
                float v = 0.0, a = 0.5;
                mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
                for (int i = 0; i < 4; i++) {
                    v += a * noise(p);
                    p = rot * p * 2.04 + vec2(7.3, 3.1);
                    a *= 0.5;
                }
                return v;
            }
            void main() {
                vec3 d = normalize(vDir);
                float h = clamp(d.z, 0.0, 1.0);
                vec3 zenith = vec3(0.19, 0.42, 0.78);
                vec3 midSky = vec3(0.50, 0.69, 0.90);
                vec3 horizon = vec3(0.792, 0.839, 0.871);
                vec3 groundCol = vec3(0.24, 0.29, 0.20);
                vec3 sky = mix(horizon, midSky, smoothstep(0.0, 0.28, h));
                sky = mix(sky, zenith, smoothstep(0.22, 0.92, h));
                float sunCos = max(dot(d, uSunDir), 0.0);
                sky += vec3(1.0, 0.92, 0.78) * pow(sunCos, 10.0) * 0.28;
                sky += vec3(1.2, 1.08, 0.90) * pow(sunCos, 96.0) * 0.65;
                sky += vec3(3.0, 2.7, 2.2) * smoothstep(0.9992, 0.9998, sunCos);
                if (d.z > 0.03) {
                    vec2 uv = d.xy / (d.z + 0.14) * 1.15;
                    float c = fbm(uv + vec2(1.7, -0.9));
                    float cloud = smoothstep(0.47, 0.76, c) * smoothstep(0.03, 0.22, d.z);
                    float lit = 0.78 + 0.25 * sunCos + 0.12 * smoothstep(0.5, 0.8, fbm(uv + uSunDir.xy * 0.18));
                    vec3 cloudCol = mix(vec3(0.74, 0.79, 0.85), vec3(1.02, 0.99, 0.95), lit);
                    sky = mix(sky, cloudCol, cloud * 0.72);
                }
                vec3 col = d.z >= 0.0 ? sky : mix(horizon, groundCol, smoothstep(-0.02, -0.35, d.z));
                gl_FragColor = vec4(col, 1.0);
            }
        `,
    });
    return new Mesh(geo, mat);
}

interface BarkShaderUniforms {
    uBarkAoMap: { value: Texture };
    uHasBarkAo: { value: number };
    uBarkHeightMap: { value: Texture };
    uHasBarkHeight: { value: number };
    uBarkUpperMap: { value: Texture };
    uBarkUpperNormal: { value: Texture };
    uBarkUpperRough: { value: Texture };
    uBarkUpperHeight: { value: Texture };
    uHasBarkUpper: { value: number };
    uHasBarkUpperNormal: { value: number };
    uHasBarkUpperRough: { value: number };
    uHasBarkUpperHeight: { value: number };
    uBarkTreeH: { value: number };
    uBarkLowerRange: { value: Vector2 };
    uBarkLowerTile: { value: Vector2 };
    uBarkUpperTile: { value: Vector2 };
    uBarkTiling: { value: number };
    uBarkUpperShade: { value: Vector2 };
    uBarkRelief: { value: number };
    uBarkParallax: { value: number };
    uBarkLowerGain: { value: number };
    uBarkTint: { value: Vector3 };
    uBarkHsl: { value: Vector3 };
    uSunDir: { value: Vector3 };
}

function makeBarkMaterial(
    timeUniform: { value: number },
    windOn: { value: number },
    sunDir: Vector3,
): { mat: MeshPhysicalMaterial; uniforms: BarkShaderUniforms } {
    const white = makeWhitePixel();
    const uniforms: BarkShaderUniforms = {
        uBarkAoMap: { value: white },
        uHasBarkAo: { value: 0 },
        uBarkHeightMap: { value: white },
        uHasBarkHeight: { value: 0 },
        uBarkUpperMap: { value: white },
        uBarkUpperNormal: { value: white },
        uBarkUpperRough: { value: white },
        uBarkUpperHeight: { value: white },
        uHasBarkUpper: { value: 0 },
        uHasBarkUpperNormal: { value: 0 },
        uHasBarkUpperRough: { value: 0 },
        uHasBarkUpperHeight: { value: 0 },
        uBarkTreeH: { value: 16 },
        uBarkLowerRange: { value: new Vector2(0, 0) },
        uBarkLowerTile: { value: new Vector2(1, 1) },
        uBarkUpperTile: { value: new Vector2(1, 1) },
        uBarkTiling: { value: 1 },
        uBarkUpperShade: { value: new Vector2(0.5, 3.5) },
        uBarkRelief: { value: 1.7 },
        uBarkParallax: { value: 0.048 },
        uBarkLowerGain: { value: 1 },
        uBarkTint: { value: new Vector3(1, 1, 1) },
        uBarkHsl: { value: new Vector3(0, 0, 0) },
        uSunDir: { value: sunDir.clone().normalize() },
    };
    const mat = new MeshPhysicalMaterial({
        color: BARK_FALLBACK,
        roughness: 0.88,
        metalness: 0,
        specularIntensity: 0.22,
        envMapIntensity: 0.72,
        normalScale: new Vector2(1.0, 1.0),
    });
    mat.onBeforeCompile = shader => {
        shader.uniforms.seconds = timeUniform;
        shader.uniforms.uWind = windOn;
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = /* glsl */ `
            uniform float seconds; uniform float uWind;
            attribute float sky; attribute vec3 wind; attribute vec3 lead;
            varying float vSkyShade; varying vec3 vLead;
            varying vec3 vBarkLocalPos; varying vec3 vBarkWorldPos; varying vec3 vBarkWorldN; varying vec2 vBarkUv;
        ` + shader.vertexShader.replace('#include <begin_vertex>', /* glsl */ `
            #include <begin_vertex>
            vLead = lead;
            vBarkUv = uv;
            vBarkLocalPos = position;
            float footAo = mix(0.62, 1.0, smoothstep(0.0, 0.50, position.z));
            vSkyShade = mix(0.54, 1.0, clamp(sky, 0.0, 1.0)) * footAo;
            float swayAmt = wind.y * 0.06 * uWind;
            float ph = wind.z * 6.28318;
            transformed.x += swayAmt * sin(seconds * 1.45 + ph + position.z * 0.12);
            transformed.y += swayAmt * 0.55 * cos(seconds * 1.15 + ph * 1.3);
            vBarkWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
            vBarkWorldN = normalize(mat3(modelMatrix) * normal);
        `);
        shader.fragmentShader = /* glsl */ `
            uniform sampler2D uBarkAoMap;
            uniform float uHasBarkAo;
            uniform sampler2D uBarkHeightMap;
            uniform float uHasBarkHeight;
            uniform sampler2D uBarkUpperMap;
            uniform sampler2D uBarkUpperNormal;
            uniform sampler2D uBarkUpperRough;
            uniform sampler2D uBarkUpperHeight;
            uniform float uHasBarkUpper;
            uniform float uHasBarkUpperNormal;
            uniform float uHasBarkUpperRough;
            uniform float uHasBarkUpperHeight;
            uniform float uBarkTreeH;
            uniform vec2 uBarkLowerRange;
            uniform vec2 uBarkLowerTile;
            uniform vec2 uBarkUpperTile;
            uniform float uBarkTiling;
            uniform vec2 uBarkUpperShade;
            uniform float uBarkRelief;
            uniform float uBarkParallax;
            uniform float uBarkLowerGain;
            uniform vec3 uBarkTint;
            uniform vec3 uBarkHsl;
            uniform vec3 uSunDir;
            varying float vSkyShade; varying vec3 vLead;
            varying vec3 vBarkLocalPos; varying vec3 vBarkWorldPos; varying vec3 vBarkWorldN; varying vec2 vBarkUv;
            ${HSL_GLSL}

            float bkHash3(vec3 p) {
                p = fract(p * vec3(0.1031, 0.1030, 0.0973));
                p += dot(p, p.yxz + 33.33);
                return fract((p.x + p.y) * p.z);
            }
            float bkNoise3(vec3 p) {
                vec3 i = floor(p), f = fract(p);
                f = f * f * (3.0 - 2.0 * f);
                return mix(
                    mix(mix(bkHash3(i + vec3(0,0,0)), bkHash3(i + vec3(1,0,0)), f.x),
                        mix(bkHash3(i + vec3(0,1,0)), bkHash3(i + vec3(1,1,0)), f.x), f.y),
                    mix(mix(bkHash3(i + vec3(0,0,1)), bkHash3(i + vec3(1,0,1)), f.x),
                        mix(bkHash3(i + vec3(0,1,1)), bkHash3(i + vec3(1,1,1)), f.x), f.y),
                    f.z
                );
            }
            float bkFbm3(vec3 p) {
                float v = 0.0, a = 0.5;
                for (int i = 0; i < 4; i++) {
                    v += a * bkNoise3(p);
                    p = p * 2.07 + vec3(11.3, 5.7, 17.1);
                    a *= 0.5;
                }
                return v;
            }
            float bkSampleHeight(sampler2D hTex, float hasH, vec2 u) {
                if (hasH > 0.5) return texture2D(hTex, u).r;
                return 0.5;
            }
        ` + shader.fragmentShader
            .replace('#include <map_fragment>', /* glsl */ `
                vec3 bkToCam = cameraPosition - vBarkWorldPos;
                float bkCamDist = length(bkToCam);
                vec3 bkViewW = bkToCam / max(bkCamDist, 1e-4);
                vec3 bkNW = normalize(vBarkWorldN);

                // World-space tangent frame for Parallax Occlusion Mapping & fissure self-shadowing
                vec3 bkDp1 = dFdx(vBarkWorldPos);
                vec3 bkDp2 = dFdy(vBarkWorldPos);
                vec2 bkDu1 = dFdx(vBarkUv);
                vec2 bkDu2 = dFdy(vBarkUv);
                float bkDet = bkDu1.x * bkDu2.y - bkDu1.y * bkDu2.x;
                vec3 bkTW = abs(bkDet) > 1e-7 ? normalize((bkDp1 * bkDu2.y - bkDp2 * bkDu1.y) / bkDet) : normalize(cross(bkNW, abs(bkNW.z) < 0.9 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0)));
                vec3 bkBW = abs(bkDet) > 1e-7 ? normalize((-bkDp1 * bkDu2.x + bkDp2 * bkDu1.x) / bkDet) : normalize(cross(bkNW, bkTW));
                vec3 bkViewTS = vec3(dot(bkViewW, bkTW), dot(bkViewW, bkBW), max(dot(bkViewW, bkNW), 0.25));
                vec3 bkSunTS = vec3(dot(uSunDir, bkTW), dot(uSunDir, bkBW), max(dot(uSunDir, bkNW), 0.12));

                // Smooth organic UV domain warp from 3D object-space fBM (keep V unwarped on non-tiling full-trunk pictures!)
                vec3 bkWarpP = vBarkLocalPos * vec3(1.15, 1.15, 0.55);
                vec2 bkWarpRaw = (vec2(bkFbm3(bkWarpP), bkFbm3(bkWarpP + vec3(7.3, 13.1, 4.7))) - 0.5) * 0.055;
                vec2 bkWarp = vec2(bkWarpRaw.x, bkWarpRaw.y * (uBarkTiling > 0.5 ? 1.0 : 0.15));
                vec2 bkUvBaseLo = vBarkUv * uBarkLowerTile + bkWarp;
                vec2 bkUvBaseUp = vBarkUv * uBarkUpperTile + bkWarp;

                // Lower -> upper Scots pine bark transition (4-octave 3D noise border, Z-up)
                float bkUpMix = 0.0;
                float bkUpOwn = 1.0;
                float bkPatches = bkFbm3(vBarkLocalPos * vec3(2.4, 2.4, 0.65)) * 2.0 - 1.0;
                if (uHasBarkUpper > 0.5 && uBarkLowerRange.y > uBarkLowerRange.x) {
                    float loZ = uBarkLowerRange.x * uBarkTreeH;
                    float hiZ = uBarkLowerRange.y * uBarkTreeH;
                    float midZ = 0.5 * (loZ + hiZ);
                    float reachZ = max(0.5 * (hiZ - loZ), 0.25);
                    float above = vBarkLocalPos.z - midZ + bkPatches * reachZ * 1.15;
                    bkUpMix = smoothstep(-0.75 * reachZ, 0.75 * reachZ, above);
                    bkUpOwn = smoothstep(-0.5 * reachZ, max(uBarkUpperShade.y, 0.25), above);
                }

                // Distance-gated 8-step Parallax Occlusion Mapping (POM) — active up close (< 18 m), 0 cost at distance
                float bkPomFade = 1.0 - smoothstep(10.0, 18.0, bkCamDist);
                float bkPomDepth = uBarkParallax * bkPomFade;
                vec2 bkUvPom = bkUvBaseLo;
                vec2 bkUvPomUp = bkUvBaseUp;
                if (bkPomDepth > 0.001 && (uHasBarkHeight > 0.5 || (uHasBarkUpperHeight > 0.5 && bkUpMix > 0.05))) {
                    vec2 bkDeltaLo = (bkViewTS.xy / max(bkViewTS.z, 0.34)) * bkPomDepth / 8.0;
                    vec2 bkDeltaUp = bkDeltaLo * (uBarkUpperTile / max(uBarkLowerTile, vec2(0.001)));
                    float bkLayerH = 1.0;
                    float bkStepH = 1.0 / 8.0;
                    vec2 bkCurLo = bkUvBaseLo;
                    vec2 bkCurUp = bkUvBaseUp;
                    float bkCurH = mix(bkSampleHeight(uBarkHeightMap, uHasBarkHeight, bkCurLo),
                                       bkSampleHeight(uBarkUpperHeight, uHasBarkUpperHeight, bkCurUp), bkUpMix);
                    vec2 bkPrevLo = bkCurLo;
                    vec2 bkPrevUp = bkCurUp;
                    float bkPrevH = bkCurH;
                    for (int s = 0; s < 8; s++) {
                        if (bkCurH >= bkLayerH) break;
                        bkPrevLo = bkCurLo;
                        bkPrevUp = bkCurUp;
                        bkPrevH = bkCurH;
                        bkCurLo -= bkDeltaLo;
                        bkCurUp -= bkDeltaUp;
                        bkLayerH -= bkStepH;
                        bkCurH = mix(bkSampleHeight(uBarkHeightMap, uHasBarkHeight, bkCurLo),
                                     bkSampleHeight(uBarkUpperHeight, uHasBarkUpperHeight, bkCurUp), bkUpMix);
                    }
                    float bkAfter = bkCurH - bkLayerH;
                    float bkBefore = bkPrevH - (bkLayerH + bkStepH);
                    float bkW = clamp(bkAfter / max(bkAfter - bkBefore, 1e-4), 0.0, 1.0);
                    bkUvPom = mix(bkCurLo, bkPrevLo, bkW);
                    bkUvPomUp = mix(bkCurUp, bkPrevUp, bkW);
                }

                // Dual-scale mirrored & height-interlocked anti-tiling ONLY on tiling bark (never shift V on full-trunk pictures!)
                vec2 bkUvAlt = uBarkTiling > 0.5
                    ? vec2(-bkUvPom.x * 0.73 + 0.41, bkUvPom.y * 0.73 + 0.63)
                    : vec2(-bkUvPom.x + 0.41, bkUvPom.y);
                vec2 bkUvAltUp = vec2(-bkUvPomUp.x * 0.73 + 0.41, bkUvPomUp.y * 0.73 + 0.63);
                float bkAntiRaw = smoothstep(0.22, 0.78, bkFbm3(vBarkLocalPos * vec3(0.95, 0.95, 0.46) + vec3(19.4, 3.1, 8.2)));
                float bkH1 = bkSampleHeight(uBarkHeightMap, uHasBarkHeight, bkUvPom);
                float bkH2 = bkSampleHeight(uBarkHeightMap, uHasBarkHeight, bkUvAlt);
                float bkAntiMix = uBarkTiling > 0.5
                    ? clamp((bkAntiRaw - 0.5) * 2.6 + 0.5 + (bkH2 - bkH1) * 1.15, 0.0, 1.0)
                    : 0.0;

                float bkHeight = mix(bkH1, bkH2, bkAntiMix);
                float bkAo = 1.0;
                if (uHasBarkAo > 0.5) {
                    bkAo = mix(texture2D(uBarkAoMap, bkUvPom).r, texture2D(uBarkAoMap, bkUvAlt).r, bkAntiMix);
                }

                // Final albedo sampling (primary anti-tiled + upper bark height-blend + branch collar height-blend)
                vec3 bkCol = vec3(1.0);
                #ifdef USE_MAP
                    vec3 c1 = texture2D(map, bkUvPom).rgb;
                    vec3 c2 = uBarkTiling > 0.5 ? texture2D(map, bkUvAlt).rgb : c1;
                    // Fallback height proxy from luminance when a species has no height map
                    if (uHasBarkHeight < 0.5) {
                        float l1 = dot(c1, vec3(0.299, 0.587, 0.114));
                        float l2 = dot(c2, vec3(0.299, 0.587, 0.114));
                        if (uBarkTiling > 0.5) bkAntiMix = clamp((bkAntiRaw - 0.5) * 2.6 + 0.5 + (l2 - l1) * 1.45, 0.0, 1.0);
                        bkHeight = clamp(mix(l1, l2, bkAntiMix) * 1.45, 0.0, 1.0);
                    }
                    bkCol = mix(c1, c2, bkAntiMix);
                #endif

                float bkUpBlend = 0.0;
                float bkAntiUp = clamp((bkAntiRaw - 0.5) * 2.6 + 0.5, 0.0, 1.0);
                if (uHasBarkUpper > 0.5 && bkUpMix > 0.004) {
                    float hU1 = bkSampleHeight(uBarkUpperHeight, uHasBarkUpperHeight, bkUvPomUp);
                    float hU2 = bkSampleHeight(uBarkUpperHeight, uHasBarkUpperHeight, bkUvAltUp);
                    bkAntiUp = clamp((bkAntiRaw - 0.5) * 2.6 + 0.5 + (hU2 - hU1) * 1.15, 0.0, 1.0);
                    float hUp = mix(hU1, hU2, bkAntiUp);
                    bkUpBlend = clamp((bkUpMix - 0.5) * 2.4 + 0.5 + (hUp - bkHeight) * 0.9 * (1.0 - abs(2.0 * bkUpMix - 1.0)), 0.0, 1.0);
                    vec3 upCol = mix(texture2D(uBarkUpperMap, bkUvPomUp).rgb, texture2D(uBarkUpperMap, bkUvAltUp).rgb, bkAntiUp);
                    float upShade = mix(uBarkUpperShade.x, 1.0, bkUpOwn) * (1.0 + 0.08 * bkPatches);
                    upCol *= upShade;
                    float upLum = dot(upCol, vec3(0.2126, 0.7152, 0.0722));
                    upCol = mix(vec3(upLum) * vec3(1.14, 0.97, 0.85), upCol, 0.52 + 0.48 * bkUpOwn);
                    bkCol = mix(bkCol, upCol, bkUpBlend);
                    bkHeight = mix(bkHeight, hUp, bkUpBlend);
                }

                // Height-interlocked branch collar blend (vLead) + subtle wrinkled collar bark ridge darkening
                float bkLeadShare = 0.0;
                vec2 bkLeadUvLo = vLead.xy * uBarkLowerTile + bkWarp * 0.7;
                vec2 bkLeadUvUp = vLead.xy * uBarkUpperTile + bkWarp * 0.7;
                #ifdef USE_MAP
                    if (vLead.z > 0.004) {
                        float hLeadLo = bkSampleHeight(uBarkHeightMap, uHasBarkHeight, bkLeadUvLo);
                        vec3 leadColLo = texture2D(map, bkLeadUvLo).rgb;
                        if (uHasBarkHeight < 0.5) hLeadLo = clamp(dot(leadColLo, vec3(0.299, 0.587, 0.114)) * 1.45, 0.0, 1.0);
                        vec3 leadCol = leadColLo;
                        float hLead = hLeadLo;
                        if (uHasBarkUpper > 0.5 && bkUpBlend > 0.004) {
                            vec3 leadColUp = texture2D(uBarkUpperMap, bkLeadUvUp).rgb * mix(uBarkUpperShade.x, 1.0, bkUpOwn);
                            float hLeadUp = bkSampleHeight(uBarkUpperHeight, uHasBarkUpperHeight, bkLeadUvUp);
                            leadCol = mix(leadCol, leadColUp, bkUpBlend);
                            hLead = mix(hLead, hLeadUp, bkUpBlend);
                        }
                        bkLeadShare = clamp((vLead.z - 0.5) * 2.4 + 0.5 + (hLead - bkHeight) * 0.9 * (1.0 - abs(2.0 * vLead.z - 1.0)), 0.0, 1.0);
                        bkCol = mix(bkCol, leadCol, bkLeadShare);
                        bkHeight = mix(bkHeight, hLead, bkLeadShare);
                        float collarSeam = sin(clamp(vLead.z, 0.0, 1.0) * 3.14159);
                        bkCol *= 1.0 - collarSeam * 0.14;
                    }
                #endif

                // World-space macro weathering: vertical age streaks, subtle sun-bleaching, fine bark crevices, subtle lichen/moss
                float bkMacro = bkFbm3(vBarkLocalPos * vec3(1.6, 1.6, 0.45) + vec3(3.7, 9.2, 1.5));
                float bkStreak = bkFbm3(vBarkLocalPos * vec3(4.5, 4.5, 0.75) + vec3(14.1, 2.3, 6.8));
                float bkMicro = bkFbm3(vBarkLocalPos * vec3(24.0, 24.0, 12.0));
                float bkFissureDark = mix(0.60, 1.09, smoothstep(0.08, 0.78, bkHeight));
                vec3 bkTone = mix(vec3(0.86, 0.84, 0.82), vec3(1.14, 1.07, 0.99), bkMacro) * mix(0.89, 1.09, bkStreak) * mix(0.92, 1.08, bkMicro);
                float bkLichenNoise = bkFbm3(vBarkLocalPos * vec3(3.6, 3.6, 2.2) + vec3(27.0, 11.0, 5.0));
                float bkLichen = smoothstep(0.60, 0.82, bkLichenNoise) * smoothstep(0.08, 0.62, bkNW.z) * smoothstep(0.35, 0.75, bkHeight) * (1.0 - bkUpBlend * 0.75) * 0.30;
                float bkMoss = smoothstep(1.35, 0.05, vBarkLocalPos.z) * smoothstep(0.45, 0.78, bkLichenNoise) * smoothstep(-0.2, 0.55, bkNW.z) * 0.36;
                bkCol *= bkTone * bkFissureDark * mix(0.62, 1.0, bkAo);
                bkCol = mix(bkCol, vec3(0.38, 0.42, 0.34), bkLichen);
                bkCol = mix(bkCol, vec3(0.16, 0.23, 0.12), bkMoss);

                // Fissure micro-self-shadowing along raking sunlight (close-up tactile depth!)
                float bkFissureShadow = 1.0;
                if (bkPomFade > 0.01 && (uHasBarkHeight > 0.5 || uHasBarkUpperHeight > 0.5)) {
                    vec2 bkSunStep = (bkSunTS.xy / max(bkSunTS.z, 0.28)) * bkPomDepth * 1.25;
                    vec2 bkSunUpStep = bkSunStep * (uBarkUpperTile / max(uBarkLowerTile, vec2(0.001)));
                    vec2 bkSunAltStep = vec2(-bkSunStep.x * 0.73, bkSunStep.y * 0.73);
                    vec2 bkSunAltUpStep = vec2(-bkSunUpStep.x * 0.73, bkSunUpStep.y * 0.73);
                    float hS1Lo = mix(bkSampleHeight(uBarkHeightMap, uHasBarkHeight, bkUvPom + bkSunStep),
                                      bkSampleHeight(uBarkHeightMap, uHasBarkHeight, bkUvAlt + bkSunAltStep), bkAntiMix);
                    float hS1Up = mix(bkSampleHeight(uBarkUpperHeight, uHasBarkUpperHeight, bkUvPomUp + bkSunUpStep),
                                      bkSampleHeight(uBarkUpperHeight, uHasBarkUpperHeight, bkUvAltUp + bkSunAltUpStep), bkAntiUp);
                    float hSun1 = mix(hS1Lo, hS1Up, bkUpBlend);
                    float hS2Lo = mix(bkSampleHeight(uBarkHeightMap, uHasBarkHeight, bkUvPom + bkSunStep * 0.45),
                                      bkSampleHeight(uBarkHeightMap, uHasBarkHeight, bkUvAlt + bkSunAltStep * 0.45), bkAntiMix);
                    float hS2Up = mix(bkSampleHeight(uBarkUpperHeight, uHasBarkUpperHeight, bkUvPomUp + bkSunUpStep * 0.45),
                                      bkSampleHeight(uBarkUpperHeight, uHasBarkUpperHeight, bkUvAltUp + bkSunAltUpStep * 0.45), bkAntiUp);
                    float hSun2 = mix(hS2Lo, hS2Up, bkUpBlend);
                    float occ = max(max(hSun1 - bkHeight, 0.0), max(hSun2 - bkHeight, 0.0) * 0.85);
                    bkFissureShadow = mix(1.0, 1.0 - smoothstep(0.025, 0.28, occ) * 0.66, bkPomFade);
                }

                bkCol *= mix(uBarkLowerGain, 1.0, bkUpBlend);
                bkCol = ttApplyHsl(bkCol * uBarkTint, uBarkHsl);
                diffuseColor.rgb *= bkCol * mix(0.76, 1.0, vSkyShade);
            `)
            .replace('#include <roughnessmap_fragment>', /* glsl */ `
                float roughnessFactor = roughness;
                #ifdef USE_ROUGHNESSMAP
                    float r1 = texture2D(roughnessMap, bkUvPom).g;
                    float r2 = uBarkTiling > 0.5 ? texture2D(roughnessMap, bkUvAlt).g : r1;
                    float rLo = mix(r1, r2, bkAntiMix);
                    if (uHasBarkUpperRough > 0.5 && bkUpBlend > 0.004) {
                        float rUp = mix(texture2D(uBarkUpperRough, bkUvPomUp).g, texture2D(uBarkUpperRough, bkUvAltUp).g, bkAntiUp);
                        rLo = mix(rLo, rUp, bkUpBlend);
                    }
                    roughnessFactor *= rLo;
                #endif
                // Deep fissures ultra-matte (0.98); raised dry bark scales catch crisp sunlit edges (0.68-0.84)
                roughnessFactor = clamp(mix(0.98, clamp(roughnessFactor, 0.66, 0.86), smoothstep(0.15, 0.80, bkHeight)), 0.60, 0.99);
            `)
            .replace('#include <normal_fragment_maps>', /* glsl */ `
                #ifdef USE_NORMALMAP_TANGENTSPACE
                    vec3 n1 = texture2D(normalMap, bkUvPom).xyz * 2.0 - 1.0;
                    vec3 n2 = uBarkTiling > 0.5 ? texture2D(normalMap, bkUvAlt).xyz * 2.0 - 1.0 : n1;
                    if (uBarkTiling > 0.5) n2.x = -n2.x;
                    vec3 mapN = normalize(mix(n1, n2, bkAntiMix));
                    if (uHasBarkUpperNormal > 0.5 && bkUpBlend > 0.004) {
                        vec3 nU1 = texture2D(uBarkUpperNormal, bkUvPomUp).xyz * 2.0 - 1.0;
                        vec3 nU2 = texture2D(uBarkUpperNormal, bkUvAltUp).xyz * 2.0 - 1.0;
                        nU2.x = -nU2.x;
                        mapN = normalize(mix(mapN, normalize(mix(nU1, nU2, bkAntiUp)), bkUpBlend));
                    }
                    if (bkLeadShare > 0.004) {
                        vec3 nLead = texture2D(normalMap, bkLeadUvLo).xyz * 2.0 - 1.0;
                        if (uHasBarkUpperNormal > 0.5 && bkUpBlend > 0.004) {
                            vec3 nLeadUp = texture2D(uBarkUpperNormal, bkLeadUvUp).xyz * 2.0 - 1.0;
                            nLead = normalize(mix(nLead, nLeadUp, bkUpBlend));
                        }
                        mapN = normalize(mix(mapN, nLead, bkLeadShare));
                    }
                    // Two-scale crisp anisotropic bark-flake & wood-fiber micro-normal + screen-space height-edge reinforcement
                    float bkMicroFade = 1.0 - smoothstep(6.0, 15.0, bkCamDist);
                    if (bkMicroFade > 0.01) {
                        // Scale 1: flaky bark scales & ridge cracks (~16/m)
                        vec3 mp1 = vBarkLocalPos * vec3(20.0, 20.0, 8.5);
                        float f0 = bkNoise3(mp1);
                        vec3 g1 = vec3(bkNoise3(mp1 + vec3(0.16, 0.0, 0.0)) - f0,
                                       bkNoise3(mp1 + vec3(0.0, 0.16, 0.0)) - f0,
                                       bkNoise3(mp1 + vec3(0.0, 0.0, 0.16)) - f0);
                        // Scale 2: fine longitudinal wood fibers (~52/m)
                        vec3 mp2 = vBarkLocalPos * vec3(56.0, 56.0, 20.0);
                        float f2 = bkNoise3(mp2);
                        vec3 g2 = vec3(bkNoise3(mp2 + vec3(0.15, 0.0, 0.0)) - f2,
                                       bkNoise3(mp2 + vec3(0.0, 0.15, 0.0)) - f2,
                                       bkNoise3(mp2 + vec3(0.0, 0.0, 0.15)) - f2);
                        vec2 microTS = (vec2(dot(g1, bkTW), dot(g1, bkBW)) * 1.65 + vec2(dot(g2, bkTW), dot(g2, bkBW)) * 1.15) * bkMicroFade;
                        mapN.xy += microTS;
                    }
                    mapN.xy *= normalScale * uBarkRelief;
                    normal = normalize(tbn * normalize(mapN));
                #endif
            `)
            .replace('#include <lights_fragment_end>', /* glsl */ `
                #include <lights_fragment_end>
                reflectedLight.directDiffuse *= bkFissureShadow;
                reflectedLight.directSpecular *= bkFissureShadow;
                // Gentle cool sky-ambient wrap on shadowed trunk sides so bark relief stays readable in shade (never crushed black)
                reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.11, 0.13, 0.16) * mix(0.65, 1.0, bkAo) * smoothstep(0.06, 0.72, bkHeight);
            `)
            .replace('#include <aomap_fragment>', /* glsl */ `
                #include <aomap_fragment>
                float bkIndAo = mix(0.62, 1.0, vSkyShade) * mix(0.68, 1.0, bkAo) * mix(0.74, 1.0, smoothstep(0.08, 0.75, bkHeight));
                reflectedLight.indirectDiffuse *= bkIndAo;
                reflectedLight.indirectSpecular *= bkIndAo * 0.65;
            `);
    };
    return { mat, uniforms };
}

interface LeafShaderUniforms {
    uOneNormal: { value: number };
    uSkyReflection: { value: number };
    uEdgeFade: { value: number };
    uAoMap: { value: Texture };
    uHasAo: { value: number };
    uTransMap: { value: Texture };
    uHasTrans: { value: number };
    uLeafTint: { value: Vector3 };
    uLeafHsl: { value: Vector3 };
    uSunDir: { value: Vector3 };
}

function makeWhitePixel(): Texture {
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    const g = c.getContext('2d')!;
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 1, 1);
    const t = new CanvasTexture(c);
    t.wrapS = t.wrapT = ClampToEdgeWrapping;
    return t;
}

function makeLeavesMaterial(
    fallback: Texture,
    timeUniform: { value: number },
    windOn: { value: number },
    sunDir: Vector3,
): { mat: MeshStandardMaterial; uniforms: LeafShaderUniforms } {
    const white = makeWhitePixel();
    const uniforms: LeafShaderUniforms = {
        uOneNormal: { value: 0 },
        uSkyReflection: { value: 1 },
        uEdgeFade: { value: 1 },
        uAoMap: { value: white },
        uHasAo: { value: 0 },
        uTransMap: { value: white },
        uHasTrans: { value: 0 },
        uLeafTint: { value: new Vector3(1, 1, 1) },
        uLeafHsl: { value: new Vector3(0, 0, 0) },
        uSunDir: { value: sunDir.clone().normalize() },
    };
    const mat = new MeshStandardMaterial({
        color: 0xffffff,
        map: fallback,
        roughness: 0.68,
        metalness: 0,
        side: DoubleSide,
        alphaTest: 0.36,
        alphaToCoverage: true,
        envMapIntensity: 0.62,
        normalScale: new Vector2(0.55, 0.55),
    });
    const oneNormalChunk = ShaderChunk.normal_fragment_begin.replace(
        'float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;',
        'float faceDirection = uOneNormal > 0.5 ? 1.0 : (gl_FrontFacing ? 1.0 : - 1.0);',
    );
    mat.onBeforeCompile = shader => {
        shader.uniforms.seconds = timeUniform;
        shader.uniforms.uWind = windOn;
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = /* glsl */ `
            uniform float seconds; uniform float uWind;
            attribute float sky; attribute vec3 wind;
            varying float vOpenSky;
            varying vec3 vLeafWorldPos;
            varying vec3 vLeafLocalPos;
        ` + shader.vertexShader.replace('#include <begin_vertex>', /* glsl */ `
            #include <begin_vertex>
            vOpenSky = clamp(sky, 0.0, 1.0);
            vLeafLocalPos = position;
            float ph = wind.z * 6.28318;
            float swayAmt = wind.y * 0.065 * uWind;
            float flutAmt = wind.x * 0.018 * uWind;
            transformed.x += swayAmt * sin(seconds * 1.45 + ph + position.z * 0.12);
            transformed.y += swayAmt * 0.55 * cos(seconds * 1.15 + ph * 1.3);
            transformed += normal * flutAmt * sin(seconds * 4.8 + ph + position.x * 3.1 + position.y * 2.7);
            vLeafWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        `);
        shader.fragmentShader = /* glsl */ `
            uniform float uOneNormal;
            uniform float uSkyReflection;
            uniform float uEdgeFade;
            uniform sampler2D uAoMap;
            uniform float uHasAo;
            uniform sampler2D uTransMap;
            uniform float uHasTrans;
            uniform vec3 uLeafTint;
            uniform vec3 uLeafHsl;
            uniform vec3 uSunDir;
            varying float vOpenSky;
            varying vec3 vLeafWorldPos;
            varying vec3 vLeafLocalPos;
            ${HSL_GLSL}
        ` + shader.fragmentShader
            .replace('#include <map_fragment>', /* glsl */ `
                #include <map_fragment>
                vec3 vToCam = cameraPosition - vLeafWorldPos;
                float vCamDist = length(vToCam);
                vec3 vViewW = vToCam / max(vCamDist, 1e-4);
                // Match Unity TreeToolLeaves EdgeFade (0.2): smoothly fade cards viewed edge-on (< ~20 deg) up close
                vec3 vGeoN = normalize(cross(dFdx(vLeafWorldPos), dFdy(vLeafWorldPos)) + vec3(1e-7));
                float vFacing = abs(dot(vGeoN, vViewW));
                float vNear = 1.0 - smoothstep(14.0, 32.0, vCamDist);
                float vEdge = smoothstep(0.16, 0.38, vFacing);
                float vDistFill = 1.0 + smoothstep(10.0, 48.0, vCamDist) * 0.45;
                diffuseColor.a *= mix(1.0, vEdge, vNear * uEdgeFade) * vDistFill;

                // Seamless 3D cluster & per-needle tonal variation (zero grid seams, breaks up repeated card stamps).
                float clW = 0.5 + 0.5 * sin(vLeafLocalPos.x * 2.1 + sin(vLeafLocalPos.y * 2.7 + vLeafLocalPos.z * 1.9));
                float ndW = 0.5 + 0.5 * sin(vMapUv.x * 46.0 + vLeafLocalPos.z * 3.1) * cos(vMapUv.y * 46.0 + vLeafLocalPos.x * 2.9);
                float vTone = (0.90 + 0.20 * clW) * (0.93 + 0.14 * ndW);
                float vTexAo = uHasAo > 0.5 ? mix(0.66, 1.0, texture2D(uAoMap, vMapUv).r) : 1.0;
                // UnderLift: looking upward through sunlit boughs lifts deep crown shade slightly & warms transmitted light.
                float vUnder = smoothstep(0.25, 0.80, -vViewW.z) * 0.42;
                float vShade = mix(smoothstep(0.06, 0.92, vOpenSky), 1.0, vUnder);
                vec3 vCrownTint = mix(vec3(0.66, 0.78, 0.75), vec3(1.06, 1.03, 0.90), vShade);
                diffuseColor.rgb = ttApplyHsl(diffuseColor.rgb * uLeafTint, uLeafHsl) * vCrownTint * vTone * vTexAo * mix(vec3(1.0), vec3(1.10, 1.05, 0.78), vUnder);
            `)
            .replace('#include <normal_fragment_begin>', oneNormalChunk)
            .replace('#include <normal_fragment_maps>', /* glsl */ `
                #include <normal_fragment_maps>
                // SafeView / FaceView (mirrors Unity TreeToolLeaves): bend grazing/back-facing crown normals gently
                // toward the eye so GGX Fresnel (F90=1) never turns sunlit pine needles into frosted white plastic.
                if (uOneNormal > 0.5) {
                    vec3 lfView = normalize(vViewPosition);
                    normal = normalize(normal + lfView * max(0.0, 0.34 - dot(normal, lfView)));
                    normal = normalize(normal + lfView * max(0.0, 0.34 - dot(normal, lfView)));
                }
            `)
            .replace('#include <aomap_fragment>', /* glsl */ `
                #include <aomap_fragment>
                float vIndShade = mix(0.56, 1.0, smoothstep(0.06, 0.92, vOpenSky));
                reflectedLight.indirectDiffuse *= vIndShade;
                reflectedLight.indirectSpecular *= mix(0.04, 0.85, uSkyReflection) * mix(0.35, 1.0, vIndShade);
                // Keep a natural subtle sunlit glint on needles without white Fresnel washout
                reflectedLight.directSpecular *= mix(0.20, 0.85, uSkyReflection) * mix(0.45, 1.0, vIndShade);
            `)
            .replace('#include <roughnessmap_fragment>', /* glsl */ `
                #include <roughnessmap_fragment>
                roughnessFactor = clamp((uOneNormal > 0.5 ? 0.76 : (gl_FrontFacing ? 0.44 : 0.60)) + 0.24 * roughnessFactor, 0.42, 0.98);
            `)
            .replace('#include <lights_fragment_end>', /* glsl */ `
                #include <lights_fragment_end>
                // Unshadowed needle translucency + warm crown-bounce fill: prevents crossed shadowed cards from crushing to pitch black.
                float vTransMask = uHasTrans > 0.5 ? mix(0.35, 1.0, texture2D(uTransMap, vMapUv).r) : 0.65;
                float vForward = pow(max(0.0, dot(-vViewW, uSunDir)), 3.0);
                float vBackSun = max(0.0, -dot(vGeoN, uSunDir));
                float vSkyMix = mix(0.36, 1.0, smoothstep(0.06, 0.92, vOpenSky));
                vec3 vTransLight = diffuseColor.rgb * vec3(1.18, 1.06, 0.54) * vTransMask * vSkyMix * (0.20 + 0.42 * vForward + 0.16 * vBackSun);
                // Soft sky/foliage internal bounce so deep shaded shoots keep conifer-green readability instead of black silhouettes.
                vec3 vBounce = diffuseColor.rgb * vec3(0.16, 0.21, 0.17) * mix(0.55, 1.0, vOpenSky);
                reflectedLight.indirectDiffuse += vTransLight + vBounce;
            `);
    };
    return { mat, uniforms };
}

function meshToGeometry(mesh: TreeMesh, showLeaves: boolean): BufferGeometry {
    const geometry = new BufferGeometry();
    const vCount = mesh.positions.length / 3;
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(mesh.positions), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(mesh.normals), 3));
    geometry.setAttribute('uv', new BufferAttribute(new Float32Array(mesh.uv), 2));
    geometry.setAttribute('wind', new BufferAttribute(
        mesh.wind.length === vCount * 3 ? new Float32Array(mesh.wind) : new Float32Array(vCount * 3), 3,
    ));
    geometry.setAttribute('sky', new BufferAttribute(
        mesh.shade && mesh.shade.length === vCount ? new Float32Array(mesh.shade) : new Float32Array(vCount).fill(1), 1,
    ));
    geometry.setAttribute('lead', new BufferAttribute(
        mesh.lead && mesh.lead.length === vCount * 3 ? new Float32Array(mesh.lead) : new Float32Array(vCount * 3), 3,
    ));
    const leafLen = showLeaves ? mesh.leaves.length : 0;
    const idx = new Uint32Array(mesh.bark.length + leafLen);
    idx.set(mesh.bark, 0);
    if (showLeaves) idx.set(mesh.leaves, mesh.bark.length);
    geometry.setIndex(new BufferAttribute(idx, 1));
    geometry.addGroup(0, mesh.bark.length, 0);
    if (leafLen > 0) geometry.addGroup(mesh.bark.length, leafLen, 1);
    return geometry;
}

function isTyping(): boolean {
    const el = document.activeElement;
    if (!el) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (el as HTMLElement).isContentEditable;
}

export function createPreview(
    canvas: HTMLCanvasElement,
    view: View,
    onView: () => void,
    onCameraInfo?: (info: CameraInfo) => void,
    onTextureLoading?: (pending: number) => void,
) {
    const renderer = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFSoftShadowMap;

    const scene = new Scene();
    const camera = new PerspectiveCamera(42, 1, 0.08, 760);
    camera.up.set(0, 0, 1);

    const timeUniform = { value: 0 };
    const windOn = { value: 1 };

    const sunPos = new Vector3(36, -42, 34);
    const sunDir = sunPos.clone().normalize();

    const skyScene = new Scene();
    skyScene.add(makeSkyDome(sunDir));
    const pmrem = new PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(skyScene, 0.02);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.62;
    pmrem.dispose();

    scene.add(makeSkyDome(sunDir));
    scene.fog = new FogExp2(0xcad6de, 0.0042);

    const sun = new DirectionalLight(0xffeed7, 4.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.position.copy(sunPos);
    sun.target.position.set(0, 0, 6);
    Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 28, bottom: -10, near: 5, far: 160 });
    sun.shadow.normalBias = 0.022;
    sun.shadow.bias = -0.0001;
    sun.shadow.radius = 2.8;
    scene.add(sun, sun.target, new HemisphereLight(0xdfe9f7, 0x7b865c, 0.62));

    const parkGround = createParkGround(timeUniform, windOn, sunDir);
    scene.add(parkGround.group);

    const stand = { leaves: standIn(false), needles: standIn(true) };
    const loader = new TextureLoader();
    let pendingTextures = 0;
    const notifyTextures = () => { onTextureLoading?.(pendingTextures); };
    const trackTextureLoad = (url: string, onDone: (t: Texture) => void, onFail?: () => void) => {
        let settled = false;
        const finish = () => {
            if (settled) return;
            settled = true;
            pendingTextures = Math.max(0, pendingTextures - 1);
            notifyTextures();
        };
        pendingTextures++;
        notifyTextures();
        loader.load(
            url,
            t => {
                try { onDone(t); } finally { finish(); }
            },
            undefined,
            () => { try { onFail?.(); } finally { finish(); } },
        );
    };

    // One GPU texture per picture and sampling mode, shared by every tree that draws it (the active tree, the kept
    // tree A, the needle-density row): A and B of one species cost no more texture memory than one tree.
    interface TexEntry { tex: Texture | null; refs: number; waiters: ((t: Texture) => void)[] }
    const texCache = new Map<string, TexEntry>();
    const texKeys = new Map<Texture, string>();
    const acquireTex = (url: string, srgb: boolean, clamp: boolean, onDone: (t: Texture) => void): void => {
        const key = `${srgb ? 's' : 'l'}${clamp ? 'c' : 'r'}|${url}`;
        const hit = texCache.get(key);
        if (hit) {
            hit.refs++;
            if (hit.tex) onDone(hit.tex);
            else hit.waiters.push(onDone);
            return;
        }
        const entry: TexEntry = { tex: null, refs: 1, waiters: [onDone] };
        texCache.set(key, entry);
        trackTextureLoad(url, t => {
            t.wrapS = t.wrapT = clamp ? ClampToEdgeWrapping : RepeatWrapping;
            t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
            if (srgb) t.colorSpace = SRGBColorSpace;
            entry.tex = t;
            texKeys.set(t, key);
            const waiters = entry.waiters;
            entry.waiters = [];
            for (const w of waiters) w(t);
        }, () => { if (texCache.get(key) === entry) texCache.delete(key); });
    };
    /** Gives back one use of a texture from acquireTex; the last use frees it. Stand-ins and white maps are ignored. */
    const releaseTex = (t: Texture | null | undefined): void => {
        const key = t ? texKeys.get(t) : undefined;
        if (!t || !key) return;
        const entry = texCache.get(key);
        if (!entry || entry.tex !== t) return;
        if (--entry.refs > 0) return;
        texCache.delete(key);
        texKeys.delete(t);
        t.dispose();
    };

    // Helper for a pair of bark + leaf materials so active tree and kept tree can even have different species' pictures
    function createTreeMaterials() {
        const barkPack = makeBarkMaterial(timeUniform, windOn, sunDir);
        const bark = barkPack.mat;
        const barkU = barkPack.uniforms;
        const barkWhite = barkU.uBarkAoMap.value;
        const leafPack = makeLeavesMaterial(stand.leaves, timeUniform, windOn, sunDir);
        const leaves = leafPack.mat;
        const leafU = leafPack.uniforms;
        const whiteTex = leafU.uAoMap.value;
        const empty: TreePictures = {
            bark: null, barkNormal: null, barkRough: null, barkAo: null, barkHeight: null,
            barkUpper: null, barkUpperNormal: null, barkUpperRough: null, barkUpperHeight: null,
            barkLowerFrom: 0, barkLowerTo: 0, barkUpperShade: 0.5, barkUpperShadeM: 3.5,
            barkRelief: 1.45, barkParallax: 0.036,
            leaves: null, leavesNormal: null, leavesRough: null, leavesAo: null, leavesTrans: null,
            needles: false, oneNormal: false, skyReflection: 1,
        };
        let cur: TreePictures = { ...empty };
        let disposed = false;
        const load = (mat: MeshStandardMaterial, prop: 'map' | 'normalMap' | 'roughnessMap', url: string | null | undefined, srgb: boolean, clamp: boolean, fallback: Texture | null, fallbackCol: number | null, getExp: () => string | null | undefined) => {
            releaseTex(mat[prop]);
            mat[prop] = fallback;
            if (prop === 'map' && fallbackCol !== null) mat.color.set(fallback ? 0xffffff : fallbackCol);
            mat.needsUpdate = true;
            if (!url) return;
            acquireTex(url, srgb, clamp, t => {
                if (getExp() !== url || disposed) { releaseTex(t); return; }
                mat[prop] = t;
                if (prop === 'map') mat.color.set(0xffffff);
                mat.needsUpdate = true;
            });
        };
        const loadUniformTex = (
            texUniform: { value: Texture },
            hasUniform: { value: number },
            fallbackWhite: Texture,
            srgb: boolean,
            clamp: boolean,
            url: string | null | undefined,
            getExp: () => string | null | undefined,
        ) => {
            releaseTex(texUniform.value);
            texUniform.value = fallbackWhite;
            hasUniform.value = 0;
            if (!url) return;
            acquireTex(url, srgb, clamp, t => {
                if (getExp() !== url || disposed) { releaseTex(t); return; }
                texUniform.value = t;
                hasUniform.value = 1;
            });
        };
        const set = (pics: TreePictures) => {
            // Update cheap numeric uniforms immediately even if texture URLs are unchanged
            barkU.uBarkLowerRange.value.set(pics.barkLowerFrom ?? 0, pics.barkLowerTo ?? 0);
            barkU.uBarkLowerTile.value.set(pics.barkLowerTile?.[0] ?? 1, pics.barkLowerTile?.[1] ?? 1);
            barkU.uBarkUpperTile.value.set(pics.barkUpperTile?.[0] ?? 1, pics.barkUpperTile?.[1] ?? 1);
            barkU.uBarkTiling.value = (pics.barkTiling ?? true) ? 1 : 0;
            barkU.uBarkUpperShade.value.set(pics.barkUpperShade ?? 0.5, pics.barkUpperShadeM ?? 3.5);
            barkU.uBarkRelief.value = pics.barkRelief ?? 1.45;
            barkU.uBarkParallax.value = pics.barkParallax ?? 0.036;
            barkU.uBarkLowerGain.value = pics.barkLowerGain ?? 1;
            barkU.uBarkTint.value.set(pics.barkTint?.[0] ?? 1, pics.barkTint?.[1] ?? 1, pics.barkTint?.[2] ?? 1);
            leafU.uLeafTint.value.set(pics.leafTint?.[0] ?? 1, pics.leafTint?.[1] ?? 1, pics.leafTint?.[2] ?? 1);
            leafU.uOneNormal.value = (pics.oneNormal ?? pics.needles) ? 1 : 0;
            leafU.uSkyReflection.value = pics.skyReflection ?? (pics.needles ? 0 : 1);
            leafU.uEdgeFade.value = 1.0;

            const prev = cur;
            cur = { ...pics };
            const fb = pics.needles ? stand.needles : stand.leaves;

            if (pics.bark !== prev.bark) load(bark, 'map', pics.bark, true, false, null, BARK_FALLBACK, () => cur.bark);
            if (pics.barkNormal !== prev.barkNormal) load(bark, 'normalMap', pics.barkNormal, false, false, null, null, () => cur.barkNormal);
            if (pics.barkRough !== prev.barkRough) load(bark, 'roughnessMap', pics.barkRough, false, false, null, null, () => cur.barkRough);
            if (pics.barkAo !== prev.barkAo) loadUniformTex(barkU.uBarkAoMap, barkU.uHasBarkAo, barkWhite, false, false, pics.barkAo, () => cur.barkAo);
            if (pics.barkHeight !== prev.barkHeight) loadUniformTex(barkU.uBarkHeightMap, barkU.uHasBarkHeight, barkWhite, false, false, pics.barkHeight, () => cur.barkHeight);
            if (pics.barkUpper !== prev.barkUpper) loadUniformTex(barkU.uBarkUpperMap, barkU.uHasBarkUpper, barkWhite, true, false, pics.barkUpper, () => cur.barkUpper);
            if (pics.barkUpperNormal !== prev.barkUpperNormal) loadUniformTex(barkU.uBarkUpperNormal, barkU.uHasBarkUpperNormal, barkWhite, false, false, pics.barkUpperNormal, () => cur.barkUpperNormal);
            if (pics.barkUpperRough !== prev.barkUpperRough) loadUniformTex(barkU.uBarkUpperRough, barkU.uHasBarkUpperRough, barkWhite, false, false, pics.barkUpperRough, () => cur.barkUpperRough);
            if (pics.barkUpperHeight !== prev.barkUpperHeight) loadUniformTex(barkU.uBarkUpperHeight, barkU.uHasBarkUpperHeight, barkWhite, false, false, pics.barkUpperHeight, () => cur.barkUpperHeight);

            if (pics.leaves !== prev.leaves || (!pics.leaves && pics.needles !== prev.needles)) load(leaves, 'map', pics.leaves, true, true, fb, LEAVES_FALLBACK, () => cur.leaves);
            if (pics.leavesNormal !== prev.leavesNormal) load(leaves, 'normalMap', pics.leavesNormal, false, true, null, null, () => cur.leavesNormal);
            if (pics.leavesRough !== prev.leavesRough) load(leaves, 'roughnessMap', pics.leavesRough, false, true, null, null, () => cur.leavesRough);
            if (pics.leavesAo !== prev.leavesAo) loadUniformTex(leafU.uAoMap, leafU.uHasAo, whiteTex, false, true, pics.leavesAo, () => cur.leavesAo);
            if (pics.leavesTrans !== prev.leavesTrans) loadUniformTex(leafU.uTransMap, leafU.uHasTrans, whiteTex, false, true, pics.leavesTrans, () => cur.leavesTrans);
        };
        const setTreeHeight = (h: number) => { barkU.uBarkTreeH.value = Math.max(1, h); };
        const setHsl = (part: 'leaves' | 'bark', hsl: TextureHsl) => {
            const target = part === 'leaves' ? leafU.uLeafHsl.value : barkU.uBarkHsl.value;
            target.set(hsl.hueDeg / 360, hsl.satPct / 100, hsl.lightPct / 100);
        };
        /** Gives back the textures and frees the two materials. */
        const dispose = () => {
            set(empty);
            disposed = true;
            bark.dispose();
            leaves.dispose();
        };
        return { bark, leaves, set, setTreeHeight, setHsl, dispose, getPictures: () => ({ ...cur }) };
    }

    const activeMats = createTreeMaterials();
    const keptMats = createTreeMaterials();

    const activeMesh = new Mesh(new BufferGeometry(), [activeMats.bark, activeMats.leaves]);
    activeMesh.castShadow = activeMesh.receiveShadow = true;
    scene.add(activeMesh);

    const keptGroup = new Group();
    keptGroup.visible = false;
    const keptMesh = new Mesh(new BufferGeometry(), [keptMats.bark, keptMats.leaves]);
    keptMesh.castShadow = keptMesh.receiveShadow = true;
    keptGroup.add(keptMesh);
    let keptLabelObj: Mesh | null = null;
    scene.add(keptGroup);

    // ---- 5-tree side-by-side comparison lineup (shared mesh geometry, distinct leaf atlases + labels) ----
    interface CompareSlot {
        group: Group;
        mesh: Mesh;
        mats: ReturnType<typeof createTreeMaterials>;
        labelObj: Mesh;
        label: string;
        sub: string;
    }
    const compareGroup = new Group();
    compareGroup.visible = false;
    scene.add(compareGroup);
    let compareSlots: CompareSlot[] = [];
    let compareSpacingM = 12;

    // ---- Tree, LOD, Scale & Keep state ----
    let currentBuild: TreeBuild | null = null;
    let currentBuilt: BuiltMeasures | null = null;
    let currentReachM = 5;
    let currentHeightM = 12;
    let currentTitle = '';
    let keptBuild: TreeBuild | null = null;
    let keptBuilt: BuiltMeasures | null = null;
    let keptTitle = '';
    let keptReachM = 5;
    let keptHeightM = 12;
    let keptScaleGroup: Group | null = null;
    /** A/B: the kept tree A in the left half of the canvas, the active tree B in the right, both at the origin and
     *  seen by one camera, so every orbit, pan, zoom and flight moves both views alike. */
    let abMode = false;
    const abActive = (): boolean => abMode && !!keptBuild && compareSlots.length === 0;

    let showLeaves = true;
    let lodMode: number = -1; // -1 = Auto, 0..N = forced LOD
    let drawnLod = 0;
    let scaleGroup: Group | null = null;
    let scaleOn = false;
    let preScaleCam: { pos: Vector3; target: Vector3 } | null = null;

    // ---- Free 3D Camera (supports both Orbit and Editor Flight cleanly in Z-up!) ----
    const camPos = new Vector3(0, -30, 12);
    const camTarget = new Vector3(0, 0, 6);
    let camYaw = 0;     // radians: 0 looks toward +Y (from front -Y), +PI/2 looks toward -X (from right +X)
    let camPitch = -0.14; // radians: negative looks down, positive looks up

    let flySpeed = (() => {
        try { return MathUtils.clamp(Number(localStorage.getItem(FLY_SPEED_KEY) || 6), 0.5, 100); }
        catch { return 6; }
    })();
    let flyingRight = false;
    let rightPointerId: number | null = null;
    let lastRightX = 0, lastRightY = 0;
    let orbitDrag: { id: number; x: number; y: number; pan: boolean } | null = null;
    const heldKeys = new Set<string>();

    function syncAnglesFromPosTarget(): void {
        const d = camTarget.clone().sub(camPos);
        const flat = Math.hypot(d.x, d.y);
        if (flat > 1e-6) camYaw = Math.atan2(-d.x, d.y);
        camPitch = MathUtils.clamp(Math.atan2(d.z, Math.max(1e-6, flat)), -1.55, 1.55);
    }

    function forwardVec(out = new Vector3()): Vector3 {
        const cp = Math.cos(camPitch);
        return out.set(-Math.sin(camYaw) * cp, Math.cos(camYaw) * cp, Math.sin(camPitch)).normalize();
    }

    function syncViewObject(): void {
        const off = camPos.clone().sub(camTarget);
        const dist = Math.max(0.5, off.length());
        const flat = Math.hypot(off.x, off.y);
        view.distanceM = dist;
        view.targetZ = camTarget.z;
        view.pitchDeg = Math.atan2(off.z, Math.max(1e-6, flat)) * 180 / Math.PI;
        view.yawDeg = (Math.atan2(off.x, -off.y) * 180 / Math.PI + 360) % 360;
    }

    function applyFromViewObject(): void {
        const yaw = view.yawDeg * Math.PI / 180;
        const pitch = view.pitchDeg * Math.PI / 180;
        camTarget.set(0, 0, view.targetZ);
        camPos.set(
            Math.sin(yaw) * Math.cos(pitch) * view.distanceM,
            -Math.cos(yaw) * Math.cos(pitch) * view.distanceM,
            Math.max(0.15, view.targetZ + Math.sin(pitch) * view.distanceM),
        );
        syncAnglesFromPosTarget();
    }
    applyFromViewObject();

    function applyCamera(): void {
        camera.position.copy(camPos);
        const fwd = forwardVec();
        camera.lookAt(camPos.x + fwd.x, camPos.y + fwd.y, camPos.z + fwd.z);
    }

    function updateShadowFrustum(): void {
        if (compareSlots.length > 0) {
            const halfSpanX = ((compareSlots.length - 1) * compareSpacingM) * 0.5 + currentReachM + 5;
            const maxH = Math.max(currentHeightM, 4);
            const span = Math.max(14, halfSpanX, maxH * 1.15);
            sun.target.position.set(0, 0, maxH * 0.45);
            sun.position.copy(sunDir).multiplyScalar(Math.max(55, span * 2.4)).add(sun.target.position);
            Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 2, far: span * 6 });
            sun.shadow.camera.updateProjectionMatrix();
            return;
        }
        const side = !!keptBuild && !abActive();
        const midX = side ? keptGroup.position.x * 0.5 : 0;
        const maxH = Math.max(currentHeightM, keptBuild ? keptHeightM : 0, 4);
        const reach = Math.max(currentReachM, keptBuild ? keptReachM : 0);
        const halfSpanX = side ? Math.abs(keptGroup.position.x) * 0.5 + reach + 4 : Math.max(reach * 1.8, maxH * 1.15);
        const span = Math.max(12, halfSpanX, maxH * 1.15);
        sun.target.position.set(midX, 0, maxH * 0.45);
        sun.position.copy(sunDir).multiplyScalar(Math.max(45, span * 2.6)).add(sun.target.position);
        Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 2, far: span * 6 });
        sun.shadow.camera.updateProjectionMatrix();
    }

    function chooseLod(dist: number, lodCount: number): number {
        if (lodCount <= 1) return 0;
        if (lodMode >= 0) return Math.min(lodMode, lodCount - 1);
        // Auto LOD based on distance relative to tree height
        const ratio = dist / Math.max(8, currentHeightM);
        if (ratio < 2.2) return 0;
        if (ratio < 4.8) return Math.min(1, lodCount - 1);
        if (ratio < 8.5) return Math.min(2, lodCount - 1);
        return lodCount - 1;
    }

    function applyMeshLod(force = false): void {
        if (!currentBuild) return;
        const dist = camPos.distanceTo(new Vector3(0, 0, currentHeightM * 0.48));
        const want = compareSlots.length > 0 && lodMode < 0 ? 0 : chooseLod(dist, currentBuild.lods.length);
        if (!force && want === drawnLod && activeMesh.geometry.attributes.position) return;
        drawnLod = want;
        activeMesh.geometry.dispose();
        activeMesh.geometry = meshToGeometry(currentBuild.lods[want]!, showLeaves);
        for (const slot of compareSlots) slot.mesh.geometry = activeMesh.geometry;
        if (keptBuild) {
            const kLod = Math.min(want, keptBuild.lods.length - 1);
            keptMesh.geometry.dispose();
            keptMesh.geometry = meshToGeometry(keptBuild.lods[kLod]!, showLeaves);
        }
    }

    function layoutComparisonRow(): void {
        if (!compareSlots.length) {
            compareGroup.visible = false;
            activeMesh.visible = true;
            keptGroup.visible = !!keptBuild;
            return;
        }
        compareSpacingM = Math.max(8.5, currentReachM * 2.0 + 2.2);
        const mid = (compareSlots.length - 1) * 0.5;
        const labelZ = currentHeightM + Math.max(0.9, currentHeightM * 0.065);
        for (let i = 0; i < compareSlots.length; i++) {
            const slot = compareSlots[i]!;
            slot.group.position.set((i - mid) * compareSpacingM, 0, 0);
            slot.mats.setTreeHeight(currentHeightM);
            slot.labelObj.position.set(0, 0, labelZ);
        }
        activeMesh.visible = false;
        keptGroup.visible = false;
        compareGroup.visible = true;
        updateShadowFrustum();
    }

    let currentLeafHsl: TextureHsl = { hueDeg: 0, satPct: 0, lightPct: 0 };
    let currentBarkHsl: TextureHsl = { hueDeg: 0, satPct: 0, lightPct: 0 };

    function setTextureHsl(part: 'leaves' | 'bark', hsl: TextureHsl): void {
        if (part === 'leaves') currentLeafHsl = { ...hsl };
        else currentBarkHsl = { ...hsl };
        activeMats.setHsl(part, hsl);
        keptMats.setHsl(part, hsl);
        for (const slot of compareSlots) slot.mats.setHsl(part, hsl);
    }

    function setComparisonRow(variants: { label: string; sub?: string; pics: TreePictures }[] | null): void {
        for (const slot of compareSlots) {
            compareGroup.remove(slot.group);
            disposeGroup(slot.labelObj);
            slot.mats.dispose();
        }
        compareSlots = [];
        if (variants && variants.length > 0) {
            for (const v of variants) {
                const mats = createTreeMaterials();
                mats.set(v.pics);
                mats.setTreeHeight(currentHeightM);
                mats.setHsl('leaves', currentLeafHsl);
                mats.setHsl('bark', currentBarkHsl);
                const mesh = new Mesh(activeMesh.geometry, [mats.bark, mats.leaves]);
                mesh.castShadow = mesh.receiveShadow = true;
                const lines = v.sub ? [v.label, v.sub] : [v.label];
                const labelObj = makeTextPlane(lines, Math.max(0.45, currentHeightM * 0.036), {
                    bg: 'rgba(14,18,24,0.90)', fg: '#e6edf6', align: 'center', border: 'rgba(92,166,255,0.75)',
                });
                const g = new Group();
                g.add(mesh, labelObj);
                compareGroup.add(g);
                compareSlots.push({ group: g, mesh, mats, labelObj, label: v.label, sub: v.sub ?? '' });
            }
        }
        layoutComparisonRow();
        applyMeshLod(true);
    }

    function positionKeptTree(): void {
        if (!keptBuild) { keptGroup.visible = false; return; }
        const extra = scaleOn ? 3.5 : 0;
        const gap = abActive() ? 0 : Math.max(3, currentReachM + keptReachM + 2.5 + extra);
        keptGroup.position.set(-gap, 0, 0);
        keptGroup.visible = true;
        if (keptLabelObj) keptLabelObj.visible = !abActive();
        updateShadowFrustum();
    }

    function rebuildScaleOverlay(): void {
        if (scaleGroup) {
            scene.remove(scaleGroup);
            disposeGroup(scaleGroup);
            scaleGroup = null;
        }
        if (scaleOn && currentBuilt && currentBuild) {
            scaleGroup = buildScaleOverlay(currentBuilt, currentBuild, currentTitle);
            scene.add(scaleGroup);
        }
        rebuildKeptScaleOverlay();
    }

    /** A's own staff, figure and numbers, drawn only in A's half. */
    function rebuildKeptScaleOverlay(): void {
        if (keptScaleGroup) {
            keptGroup.remove(keptScaleGroup);
            disposeGroup(keptScaleGroup);
            keptScaleGroup = null;
        }
        if (scaleOn && abMode && keptBuilt && keptBuild) {
            keptScaleGroup = buildScaleOverlay(keptBuilt, keptBuild, keptTitle);
            keptGroup.add(keptScaleGroup);
        }
    }

    // ---- Public API ----

    function setTree(build: TreeBuild, built: BuiltMeasures, title: string): void {
        currentBuild = build;
        currentBuilt = built;
        currentHeightM = Math.max(1, build.heightM);
        currentTitle = title;
        activeMats.setTreeHeight(currentHeightM);
        const p = build.lods[build.lods.length - 1]!.positions;
        let r = 1;
        for (let i = 0; i < p.length; i += 3) r = Math.max(r, Math.hypot(p[i]!, p[i + 1]!));
        currentReachM = r;
        applyMeshLod(true);
        positionKeptTree();
        layoutComparisonRow();
        rebuildScaleOverlay();
        updateShadowFrustum();
    }

    function setPictures(pics: TreePictures): void {
        activeMats.set(pics);
    }

    function setWind(on: boolean): void {
        windOn.value = on ? 1 : 0;
    }

    function setGrassMode(mode: GrassViewMode): void {
        parkGround.setMode(mode);
    }

    function setLeaves(on: boolean): void {
        if (showLeaves === on) return;
        showLeaves = on;
        applyMeshLod(true);
    }

    function setDetail(mode: number): void {
        lodMode = mode;
        applyMeshLod(true);
    }

    function setScale(on: boolean): void {
        if (scaleOn === on) return;
        scaleOn = on;
        rebuildScaleOverlay();
        positionKeptTree();
        if (on) {
            preScaleCam = { pos: camPos.clone(), target: camTarget.clone() };
            // Square on to the front (-Y) holding the tree, staff, figure, and numbers board
            const H = Math.max(3, currentHeightM);
            const span = Math.max(H * 1.15, currentReachM * 2.6 + 5);
            const dist = Math.max(10, span * 1.55 / Math.max(0.45, Math.min(1, camera.aspect)));
            camTarget.set(1.2, 0, H * 0.50);
            camPos.set(1.2, -dist, H * 0.50);
            syncAnglesFromPosTarget();
            syncViewObject();
            onView();
        } else if (preScaleCam) {
            camPos.copy(preScaleCam.pos);
            camTarget.copy(preScaleCam.target);
            preScaleCam = null;
            syncAnglesFromPosTarget();
            syncViewObject();
            onView();
        }
    }

    function keepCurrent(label: string): boolean {
        if (!currentBuild) return false;
        setKept(currentBuild, currentBuilt, activeMats.getPictures(), label);
        frame();
        return true;
    }

    /** The kept tree (A in A/B) from a build of its own: its pictures go through the same materials as the active
     *  tree's, and share their textures. */
    function setKept(build: TreeBuild, built: BuiltMeasures | null, pics: TreePictures, label: string): void {
        keptBuild = build;
        keptBuilt = built;
        keptTitle = label;
        keptHeightM = Math.max(1, build.heightM);
        const p = build.lods[build.lods.length - 1]!.positions;
        let r = 1;
        for (let i = 0; i < p.length; i += 3) r = Math.max(r, Math.hypot(p[i]!, p[i + 1]!));
        keptReachM = r;
        keptMats.set(pics);
        keptMats.setTreeHeight(keptHeightM);
        if (keptLabelObj) {
            keptGroup.remove(keptLabelObj);
            disposeGroup(keptLabelObj);
        }
        keptLabelObj = makeTextPlane([label], Math.max(0.32, keptHeightM * 0.032), {
            bg: 'rgba(18,22,27,0.88)', fg: '#8fc2ff', align: 'center', border: 'rgba(76,155,255,0.75)',
        });
        keptLabelObj.position.set(0, 0, keptHeightM + Math.max(0.7, keptHeightM * 0.06));
        keptGroup.add(keptLabelObj);
        positionKeptTree();
        rebuildKeptScaleOverlay();
        applyMeshLod(true);
        resize();
    }

    function setKeptPictures(pics: TreePictures): void {
        keptMats.set(pics);
    }

    /** A/B on or off: two equal halves, A (the kept tree) left and B (the active tree) right. */
    function setAbMode(on: boolean): void {
        if (abMode === on) return;
        abMode = on;
        positionKeptTree();
        rebuildKeptScaleOverlay();
        resize();
        updateShadowFrustum();
    }

    /** The A/B camera shots, for the taller of the two trees at the origin. */
    function abShot(id: AbShot): void {
        if (id === 'full') { frame(); return; }
        const H = Math.max(currentHeightM, keptBuild ? keptHeightM : 0);
        const reach = Math.max(currentReachM, keptBuild ? keptReachM : 0);
        if (id === 'bark') {
            const r = Math.max(currentBuild?.stem[0]?.radiusM ?? 0.1, keptBuild?.stem[0]?.radiusM ?? 0);
            const d = 1.05 + r * 2;
            camPos.set(0, -d, 1.2);
            camTarget.set(0, 0, 1.2);
        } else if (id === 'inside') {
            const lows = [currentBuilt?.lowestLeavesM, keptBuild ? keptBuilt?.lowestLeavesM : undefined].filter((v): v is number => v !== undefined && v > 0);
            const low = lows.length ? Math.min(...lows) : H * 0.3;
            const z = Math.max(1.5, low + (H - low) * 0.15);
            const d = MathUtils.clamp(reach * 0.35, 0.8, 1.6);
            camPos.set(0, -d, z);
            camTarget.set(0, 0, z + Math.max(1, H * 0.13));
        } else {
            const d = Number(id);
            camPos.set(0, -d, 1.7);
            camTarget.set(0, 0, H * 0.48);
        }
        syncAnglesFromPosTarget();
        syncViewObject();
        updateShadowFrustum();
        onView();
    }

    function dropKept(): void {
        keptBuild = null;
        keptBuilt = null;
        if (keptScaleGroup) {
            keptGroup.remove(keptScaleGroup);
            disposeGroup(keptScaleGroup);
            keptScaleGroup = null;
        }
        keptGroup.visible = false;
        keptMesh.geometry.dispose();
        keptMesh.geometry = new BufferGeometry();
        if (keptLabelObj) {
            keptGroup.remove(keptLabelObj);
            disposeGroup(keptLabelObj);
            keptLabelObj = null;
        }
        resize();
        updateShadowFrustum();
    }

    function frame(heightM = currentHeightM, reachM = currentReachM): void {
        resize();
        if (compareSlots.length > 0) {
            const rowHalfW = ((compareSlots.length - 1) * compareSpacingM) * 0.5 + reachM + 1.5;
            const dist = Math.max(heightM * 2.2, rowHalfW * 2.15 / Math.max(0.4, camera.aspect));
            camTarget.set(0, 0, heightM * 0.50);
            camPos.set(0, -dist, Math.max(2.0, heightM * 0.52));
            syncAnglesFromPosTarget();
            syncViewObject();
            updateShadowFrustum();
            onView();
            return;
        }
        const maxH = Math.max(heightM, keptBuild ? keptHeightM : 0, 2);
        const side = !!keptBuild && !abActive();
        const midX = side ? keptGroup.position.x * 0.5 : 0;
        const halfW = side ? Math.abs(keptGroup.position.x) * 0.5 + Math.max(reachM, keptReachM) : Math.max(reachM, keptBuild ? keptReachM : 0);
        const dist = Math.max(4, maxH * 2.15, halfW * 2.9 / Math.max(0.35, Math.min(1, camera.aspect)));
        const yaw = view.yawDeg * Math.PI / 180;
        const pitch = 8 * Math.PI / 180;
        camTarget.set(midX, 0, maxH * 0.48);
        camPos.set(
            midX + Math.sin(yaw) * Math.cos(pitch) * dist,
            -Math.cos(yaw) * Math.cos(pitch) * dist,
            Math.max(0.3, maxH * 0.48 + Math.sin(pitch) * dist),
        );
        syncAnglesFromPosTarget();
        syncViewObject();
        updateShadowFrustum();
        onView();
    }

    /** Compass standing control: move camera around the tree's middle (0, 0, H*0.48). */
    function standAround(sideDeg?: number, heightMode?: HeightMode, distanceM?: number, turnDeltaDeg = 0): void {
        const treeMidZ = currentHeightM * 0.48;
        const curOff = camPos.clone().sub(new Vector3(0, 0, treeMidZ));
        const curDist = Math.max(2, curOff.length());
        const curSide = (Math.atan2(curOff.x, -curOff.y) * 180 / Math.PI + 360) % 360;
        const curPitchDeg = Math.atan2(curOff.z, Math.max(1e-4, Math.hypot(curOff.x, curOff.y))) * 180 / Math.PI;

        const targetSide = sideDeg !== undefined ? ((sideDeg % 360) + 360) % 360 : (Math.round(curSide / 45) * 45 + turnDeltaDeg + 360) % 360;
        const dist = MathUtils.clamp(distanceM ?? curDist, 2, 400);
        const sRad = targetSide * Math.PI / 180;

        camTarget.set(0, 0, treeMidZ);
        if (heightMode === 'low') {
            const camZ = 1.7;
            const dz = camZ - treeMidZ;
            const flat = Math.sqrt(Math.max(1, dist * dist - dz * dz));
            camPos.set(Math.sin(sRad) * flat, -Math.cos(sRad) * flat, camZ);
        } else {
            const pDeg = heightMode === 'top' ? 88 : heightMode === 'high' ? 35 : heightMode === 'level' ? 0 : curPitchDeg;
            const pRad = MathUtils.clamp(pDeg, -20, 88) * Math.PI / 180;
            camPos.set(
                Math.sin(sRad) * Math.cos(pRad) * dist,
                -Math.cos(sRad) * Math.cos(pRad) * dist,
                Math.max(0.25, treeMidZ + Math.sin(pRad) * dist),
            );
        }
        syncAnglesFromPosTarget();
        syncViewObject();
        onView();
    }

    function stepHeight(dir: number): void {
        const info = getCameraInfo();
        const curIdx = info.heightMode ? HEIGHT_ORDER.indexOf(info.heightMode) : 1;
        const next = HEIGHT_ORDER[MathUtils.clamp(curIdx + dir, 0, HEIGHT_ORDER.length - 1)]!;
        standAround(undefined, next);
    }

    function applyLabShot(id: string): void {
        const shot = LAB_SHOTS.find(s => s.id === id);
        if (!shot) return;
        const { eye, target } = shot.apply(currentHeightM, currentReachM);
        camPos.set(eye[0], eye[1], Math.max(0.2, eye[2]));
        camTarget.set(target[0], target[1], target[2]);
        syncAnglesFromPosTarget();
        syncViewObject();
        onView();
    }

    function getCameraInfo(): CameraInfo {
        const treeMid = new Vector3(0, 0, currentHeightM * 0.48);
        const toTree = treeMid.clone().sub(camPos);
        const dist = toTree.length();
        const fwd = forwardVec();
        const aimed = dist > 0.1 && fwd.dot(toTree.clone().normalize()) > 0.96;

        const off = camPos.clone().sub(treeMid);
        const sideDeg = (Math.atan2(off.x, -off.y) * 180 / Math.PI + 360) % 360;
        const pitchDeg = Math.atan2(off.z, Math.max(1e-4, Math.hypot(off.x, off.y))) * 180 / Math.PI;

        // Nearest of the 8 compass sides
        const nearestIdx = Math.round(sideDeg / 45) % 8;
        const nearest = COMPASS_SIDES[nearestIdx]!;
        let diff = sideDeg - nearest.deg;
        if (diff > 180) diff -= 360;
        if (diff < -180) diff += 360;
        const sideName = Math.abs(diff) <= 5 ? nearest.id : '';

        let heightMode: HeightMode | '' = '';
        let heightWord = `${Math.round(pitchDeg)}°`;
        if (Math.abs(camPos.z - 1.7) < 0.35 && pitchDeg < 5) { heightMode = 'low'; heightWord = 'eye height'; }
        else if (Math.abs(pitchDeg) <= 6) { heightMode = 'level'; heightWord = 'level'; }
        else if (Math.abs(pitchDeg - 35) <= 7) { heightMode = 'high'; heightWord = 'high'; }
        else if (pitchDeg >= 80) { heightMode = 'top'; heightWord = 'top'; }
        else heightWord = pitchDeg >= 0 ? `${Math.round(pitchDeg)}° above` : `${Math.round(-pitchDeg)}° below`;

        const sideWord = sideName
            ? nearest.label
            : `${nearest.label} ${diff >= 0 ? '+' : ''}${Math.round(diff)}°`;
        const label = aimed
            ? `${sideWord}, ${heightWord}, ${dist.toFixed(1)} m`
            : `Free, ${dist.toFixed(1)} m`;

        return {
            sideDeg,
            sideName: aimed ? sideName : '',
            heightMode: aimed ? heightMode : '',
            distanceM: dist,
            camZ: camPos.z,
            aimed,
            flying: flyingRight || heldKeys.size > 0,
            flySpeed,
            label,
            drawnLod,
        };
    }

    function resize(): void {
        const w = canvas.clientWidth, h = canvas.clientHeight, r = renderer.getPixelRatio();
        if (canvas.width !== Math.floor(w * r) || canvas.height !== Math.floor(h * r)) renderer.setSize(w, h, false);
        const aspect = (abActive() ? w / 2 : w) / Math.max(1, h);
        if (Math.abs(camera.aspect - aspect) > 1e-6) {
            camera.aspect = aspect;
            camera.updateProjectionMatrix();
        }
    }

    /** One frame: the whole canvas, or in A/B its two halves with the same camera (one WebGL context, one sky, one
     *  ground; each half draws only its own tree and casts only its own shadow). */
    function draw(): void {
        applyCamera();
        if (!abActive()) {
            renderer.render(scene, camera);
            return;
        }
        const w = canvas.clientWidth, h = canvas.clientHeight, half = Math.floor(w / 2);
        renderer.setScissorTest(true);
        for (const [x, width, isA] of [[0, half, true], [half, w - half, false]] as const) {
            renderer.setViewport(x, 0, width, h);
            renderer.setScissor(x, 0, width, h);
            keptGroup.visible = isA;
            activeMesh.visible = !isA;
            if (scaleGroup) scaleGroup.visible = !isA;
            renderer.render(scene, camera);
        }
        renderer.setScissorTest(false);
        renderer.setViewport(0, 0, w, h);
        keptGroup.visible = true;
        activeMesh.visible = true;
        if (scaleGroup) scaleGroup.visible = true;
    }

    function snapshot(px = 768): Promise<Blob> {
        resize();
        draw();
        const side = Math.min(canvas.width, canvas.height), out = document.createElement('canvas');
        out.width = out.height = Math.min(px, side);
        out.getContext('2d')!.drawImage(canvas, (canvas.width - side) / 2, (canvas.height - side) / 2, side, side, 0, 0, out.width, out.height);
        return new Promise((ok, fail) => out.toBlob(b => b ? ok(b) : fail(Error('no picture')), 'image/png'));
    }

    /** Renders a small seed-gallery thumbnail without disturbing the user's camera or kept/scale overlays. */
    function renderThumb(mesh: TreeMesh, heightM: number, px = 160): string {
        const prevGeo = activeMesh.geometry;
        const prevActiveVis = activeMesh.visible;
        const prevKeptVis = keptGroup.visible;
        const prevCompareVis = compareGroup.visible;
        const prevScaleVis = scaleGroup?.visible ?? false;
        const prevPos = camera.position.clone();
        const prevQuat = camera.quaternion.clone();
        const prevAspect = camera.aspect;
        const prevWind = windOn.value;

        const thumbGeo = meshToGeometry(mesh, showLeaves);
        activeMesh.geometry = thumbGeo;
        activeMesh.visible = true;
        keptGroup.visible = false;
        compareGroup.visible = false;
        if (scaleGroup) scaleGroup.visible = false;
        windOn.value = 0;

        const h = Math.max(2, heightM);
        const dist = h * 2.15;
        camera.aspect = 1;
        camera.updateProjectionMatrix();
        camera.position.set(dist * 0.34, -dist * 0.94, h * 0.52);
        camera.lookAt(0, 0, h * 0.48);

        const prevSize = new Vector2();
        renderer.getSize(prevSize);
        const prevPR = renderer.getPixelRatio();
        renderer.setPixelRatio(1);
        renderer.setSize(px, px, false);
        renderer.render(scene, camera);
        const url = canvas.toDataURL('image/jpeg', 0.82);

        // Restore everything cleanly
        activeMesh.geometry = prevGeo;
        activeMesh.visible = prevActiveVis;
        thumbGeo.dispose();
        keptGroup.visible = prevKeptVis;
        compareGroup.visible = prevCompareVis;
        if (scaleGroup) scaleGroup.visible = prevScaleVis;
        windOn.value = prevWind;
        camera.position.copy(prevPos);
        camera.quaternion.copy(prevQuat);
        camera.aspect = prevAspect;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(prevPR);
        renderer.setSize(prevSize.x, prevSize.y, false);
        renderer.render(scene, camera);
        return url;
    }

    // ---- Pointer & Keyboard Input (Orbit + Editor Flight + Shortcuts) ----

    function stopFly(): void {
        if (!flyingRight) return;
        flyingRight = false;
        rightPointerId = null;
        canvas.style.cursor = '';
        if (document.pointerLockElement === canvas) document.exitPointerLock();
        try { localStorage.setItem(FLY_SPEED_KEY, String(flySpeed)); } catch { /* ignore */ }
        // Place orbit target along gaze at the tree's depth so next left-drag orbits cleanly
        const fwd = forwardVec();
        const treeDepth = Math.max(3, Math.min(120, camPos.distanceTo(new Vector3(0, 0, currentHeightM * 0.48))));
        camTarget.copy(camPos).addScaledVector(fwd, treeDepth);
        syncViewObject();
        onView();
    }

    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('pointerdown', e => {
        if (e.button === 2) {
            // Right-button hold: fly & look in place (Unity TreeLab style)
            flyingRight = true;
            rightPointerId = e.pointerId;
            lastRightX = e.clientX;
            lastRightY = e.clientY;
            canvas.setPointerCapture(e.pointerId);
            canvas.style.cursor = 'crosshair';
            // Try pointer lock for seamless infinite rotation; gracefully falls back to delta drag if blocked
            try { void canvas.requestPointerLock?.(); } catch { /* fallback to delta */ }
            return;
        }
        if (e.button === 0 || e.button === 1) {
            orbitDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, pan: e.button === 1 || e.shiftKey };
            canvas.setPointerCapture(e.pointerId);
        }
    });

    canvas.addEventListener('pointermove', e => {
        if (flyingRight && (document.pointerLockElement === canvas || e.pointerId === rightPointerId)) {
            if (!(e.buttons & 2)) { stopFly(); return; }
            const dx = document.pointerLockElement === canvas ? e.movementX : e.clientX - lastRightX;
            const dy = document.pointerLockElement === canvas ? e.movementY : e.clientY - lastRightY;
            lastRightX = e.clientX;
            lastRightY = e.clientY;
            camYaw -= dx * 0.0032;
            camPitch = MathUtils.clamp(camPitch - dy * 0.0032, -1.54, 1.54);
            const fwd = forwardVec();
            const d = camPos.distanceTo(camTarget);
            camTarget.copy(camPos).addScaledVector(fwd, d);
            syncViewObject();
            return;
        }
        if (!orbitDrag || e.pointerId !== orbitDrag.id) return;
        const dx = e.clientX - orbitDrag.x, dy = e.clientY - orbitDrag.y;
        orbitDrag.x = e.clientX;
        orbitDrag.y = e.clientY;
        const dist = Math.max(1, camPos.distanceTo(camTarget));
        if (orbitDrag.pan) {
            // Middle-drag slides in camera plane; shift-drag lifts vertically
            const right = new Vector3().crossVectors(forwardVec(), camera.up).normalize();
            const scale = dist * 0.0018;
            if (e.shiftKey) {
                const lift = dy * scale;
                camTarget.z = Math.max(0, camTarget.z + lift);
                camPos.z = Math.max(0.15, camPos.z + lift);
            } else {
                const move = right.multiplyScalar(-dx * scale).add(new Vector3(0, 0, dy * scale));
                camTarget.add(move);
                camPos.add(move);
                if (camPos.z < 0.15) camPos.z = 0.15;
                if (camTarget.z < 0) camTarget.z = 0;
            }
        } else {
            const off = camPos.clone().sub(camTarget);
            const r = Math.max(1, off.length());
            let az = Math.atan2(off.x, -off.y) - dx * 0.0065;
            let el = Math.atan2(off.z, Math.max(1e-5, Math.hypot(off.x, off.y))) + dy * 0.0055;
            el = MathUtils.clamp(el, -0.35, 1.54);
            camPos.set(
                camTarget.x + Math.sin(az) * Math.cos(el) * r,
                camTarget.y - Math.cos(az) * Math.cos(el) * r,
                Math.max(0.15, camTarget.z + Math.sin(el) * r),
            );
            syncAnglesFromPosTarget();
        }
        syncViewObject();
        onView();
    });

    const releasePointer = (e: PointerEvent) => {
        if (e.pointerId === rightPointerId) stopFly();
        if (orbitDrag && e.pointerId === orbitDrag.id) orbitDrag = null;
    };
    canvas.addEventListener('pointerup', releasePointer);
    canvas.addEventListener('pointercancel', releasePointer);

    canvas.addEventListener('wheel', e => {
        e.preventDefault();
        if (flyingRight) {
            flySpeed = MathUtils.clamp(flySpeed * (e.deltaY < 0 ? 1.25 : 0.8), 0.5, 100);
            try { localStorage.setItem(FLY_SPEED_KEY, String(flySpeed)); } catch { /* ignore */ }
            return;
        }
        const off = camPos.clone().sub(camTarget);
        const r = MathUtils.clamp(off.length() * Math.exp(e.deltaY * 0.0014), 1.2, 420);
        off.normalize().multiplyScalar(r);
        camPos.copy(camTarget).add(off);
        if (camPos.z < 0.15) camPos.z = 0.15;
        syncAnglesFromPosTarget();
        syncViewObject();
        onView();
    }, { passive: false });

    const FLY_CODES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ShiftLeft', 'ShiftRight']);
    window.addEventListener('keydown', e => {
        if (e.key === 'Escape') { heldKeys.clear(); stopFly(); return; }
        if (isTyping() || e.ctrlKey || e.metaKey || e.altKey) return;
        if (FLY_CODES.has(e.code)) {
            heldKeys.add(e.code);
            return;
        }
        if (e.code === 'KeyF') { e.preventDefault(); frame(); return; }
        if (e.code === 'ArrowRight') { e.preventDefault(); standAround(undefined, undefined, undefined, 45); return; }
        if (e.code === 'ArrowLeft') { e.preventDefault(); standAround(undefined, undefined, undefined, -45); return; }
        if (e.code === 'ArrowUp') { e.preventDefault(); stepHeight(1); return; }
        if (e.code === 'ArrowDown') { e.preventDefault(); stepHeight(-1); return; }
    });
    window.addEventListener('keyup', e => heldKeys.delete(e.code));
    window.addEventListener('blur', () => { heldKeys.clear(); stopFly(); });

    let prevT = performance.now();
    let lastHudUpdate = 0;
    const tStart = prevT;

    const loop = () => {
        requestAnimationFrame(loop);
        const now = performance.now();
        const dt = Math.min(0.1, (now - prevT) * 0.001);
        prevT = now;
        timeUniform.value = (now - tStart) * 0.001;

        // Fly movement (works both while right-button held AND with free WASD/QE when not typing)
        if (heldKeys.size > 0) {
            const fwdInput = (heldKeys.has('KeyW') ? 1 : 0) - (heldKeys.has('KeyS') ? 1 : 0);
            const rightInput = (heldKeys.has('KeyD') ? 1 : 0) - (heldKeys.has('KeyA') ? 1 : 0);
            const upInput = (heldKeys.has('KeyE') ? 1 : 0) - (heldKeys.has('KeyQ') ? 1 : 0);
            if (fwdInput || rightInput || upInput) {
                const fwd = forwardVec();
                const right = new Vector3().crossVectors(fwd, camera.up).normalize();
                const move = new Vector3()
                    .addScaledVector(fwd, fwdInput)
                    .addScaledVector(right, rightInput)
                    .add(new Vector3(0, 0, upInput));
                if (move.lengthSq() > 0) {
                    const mult = heldKeys.has('ShiftLeft') || heldKeys.has('ShiftRight') ? 4 : 1;
                    move.normalize().multiplyScalar(flySpeed * mult * dt);
                    camPos.add(move);
                    if (camPos.z < 0.15) camPos.z = 0.15;
                    camTarget.add(move);
                    syncViewObject();
                }
            }
        }

        applyMeshLod(false);
        resize();
        draw();

        if (onCameraInfo && now - lastHudUpdate > 90) {
            lastHudUpdate = now;
            onCameraInfo(getCameraInfo());
        }
    };
    loop();

    return {
        setTree,
        setPictures,
        setWind,
        setGrassMode,
        setLeaves,
        setDetail,
        setScale,
        setTextureHsl,
        setComparisonRow,
        keepCurrent,
        setKept,
        setKeptPictures,
        dropKept,
        setAbMode,
        abShot,
        frame,
        standAround,
        stepHeight,
        applyLabShot,
        getCameraInfo,
        snapshot,
        renderThumb,
    };
}
