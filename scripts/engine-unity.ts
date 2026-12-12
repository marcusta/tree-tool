// Unity 6 HDRP files for scripts/engine.ts: two Shader Graphs (bark, leaves) that read the generator's wind data from
// the vertex colours, the editor script that turns an export into materials and a prefab, a wind component, and the
// tree's build file (<name>.tree.json). The folder engine.ts writes goes into a project as Assets/TreeTool:
//
//   TreeTool/Shaders/TreeToolBark.shadergraph, TreeToolLeaves.shadergraph   (shader names "Tree Tool/...")
//   TreeTool/Editor/TreeToolBuilder.cs        Tools > Tree Tool > Build trees / Export package
//   TreeTool/Runtime/TreeToolWind.cs          one wind for every tree material, or a WindZone's
//   TreeTool/Trees/<name>/<name>.fbx          LOD0..n + <name>_Shadow; <name>.tree.json; textures/ (source~/ = the
//                                             maps the builder packs into mask maps, invisible to Unity)
//
// Same wind as the Godot shaders (engine-godot.ts): vertex colour r flutter, g sway, b phase.
import { ShaderGraph, type Port } from './shadergraph';

const WIND_BODY = `Out = PositionOS;
#ifndef SHADERGRAPH_PREVIEW
float3 originWS = GetAbsolutePositionWS(TransformObjectToWorld(float3(0, 0, 0)));
float2 d = normalize(WindDirection.xy + 1e-4);
float3 dir = float3(d.x, 0, d.y);
float3 across = float3(-d.y, 0, d.x);
float t = Time * WindSpeed;
float seed = dot(originWS.xz, float2(0.071, 0.113));
float gust = WindStrength * (0.65 + 0.35 * sin(t * 0.31 + seed) * sin(t * 0.17 + seed * 1.7));
float h = clamp(PositionOS.y / max(TreeHeight, 0.01), 0, 1.2);
float3 off = dir * TreeBend * gust * h * h;
off.y -= TreeBend * gust * h * h * h * 0.25;
float phase = Color.b * 6.2831853 + seed;
float s1 = sin(t * 1.25 + phase);
float s2 = sin(t * 2.3 + phase * 1.9);
off += (dir * (0.55 + 0.45 * s1) + across * 0.35 * s2 + float3(0, 0.25 * s2, 0)) * BranchSway * gust * Color.g * Color.g;
float3 n = normalize(TransformObjectToWorldDir(NormalOS));
float f = sin(t * 7.0 + phase * 3.0 + dot(PositionOS, float3(2.1, 1.7, 2.9)));
off += n * LeafFlutter * gust * Color.r * f;
Out = PositionOS + mul((float3x3)GetWorldToObjectMatrix(), off);
#endif`;

const LEAF_BODY = `float2 uv = UV.xy;
float4 a = SAMPLE_TEXTURE2D(BaseMap.tex, BaseMap.samplerstate, uv);
float lod = 0;
#ifndef SHADERGRAPH_PREVIEW
lod = max(0, CALCULATE_TEXTURE2D_LOD(BaseMap.tex, BaseMap.samplerstate, uv));
#endif
// A card seen along its plane shows its leaves squashed into streaks and its outline as a flat sheet: fade it out.
// Its own plane comes from the screen-space change of position (the mesh normals are the crown's, not the card's).
float3 geo = normalize(cross(ddy(PosWS), ddx(PosWS)));
float facing = abs(dot(geo, normalize(ViewWS)));
Alpha = a.a * (1 + lod * DistanceFill) * saturate((facing - EdgeFade) / 0.25 + 0.4);
// Light inside the crown (vertex alpha, from the generator) and a slow brightness change from place to place, so
// that one card does not lie on the next in the same light: a sheet of leaves shows only where the light is even.
float3 q = PosOS * 1.3;
float3 i0 = floor(q), f = q - i0;
f = f * f * (3 - 2 * f);
#define TT_H(o) frac(sin(dot(i0 + o, float3(127.1, 311.7, 74.7))) * 43758.5453)
float nz = lerp(lerp(lerp(TT_H(float3(0,0,0)), TT_H(float3(1,0,0)), f.x), lerp(TT_H(float3(0,1,0)), TT_H(float3(1,1,0)), f.x), f.y),
                lerp(lerp(TT_H(float3(0,0,1)), TT_H(float3(1,0,1)), f.x), lerp(TT_H(float3(0,1,1)), TT_H(float3(1,1,1)), f.x), f.y), f.z);
#undef TT_H
// Each leaf in its own light: on a card every leaf would otherwise be lit the same, and a sunlit card reads as one
// bright flake. Noise about one leaf wide in the atlas, shifted by the card's place so that no two cards match.
float3 q2 = float3(uv * LeafCells, 0) + PosOS * 0.7;
float3 j0 = floor(q2), g2 = q2 - j0;
g2 = g2 * g2 * (3 - 2 * g2);
#define TT_H(o) frac(sin(dot(j0 + o, float3(127.1, 311.7, 74.7))) * 43758.5453)
float leaf = lerp(lerp(lerp(TT_H(float3(0,0,0)), TT_H(float3(1,0,0)), g2.x), lerp(TT_H(float3(0,1,0)), TT_H(float3(1,1,0)), g2.x), g2.y),
                  lerp(lerp(TT_H(float3(0,0,1)), TT_H(float3(1,0,1)), g2.x), lerp(TT_H(float3(0,1,1)), TT_H(float3(1,1,1)), g2.x), g2.y), g2.z);
#undef TT_H
float shade = lerp(1, Color.a, CrownShade);
BaseColor = a.rgb * Tint.rgb * shade * (1 + Variation * (nz * 2 - 1)) * float3(1 + 0.4 * Variation * (nz - 0.5), 1, 1)
    * (1 + LeafVariation * (leaf * 2 - 1.2));
float3 n = UnpackNormalScale(SAMPLE_TEXTURE2D(NormalMap.tex, NormalMap.samplerstate, uv), NormalScale);
// The crown's soft normals point away from the eye on the far side of a clump and on a card seen from behind:
// there the sun's reflection at a grazing angle turns the leaves cream. Turn such a normal towards the eye
// until it faces it by FaceView at least; leaves seen from their shaded side then stay dark, as they are.
float3 v = normalize(ViewTS);
n = normalize(n + v * max(0, FaceView - dot(n, v)));
NormalTS = n;
float4 m = SAMPLE_TEXTURE2D(MaskMap.tex, MaskMap.samplerstate, uv);
Occlusion = lerp(1, m.r, AOStrength) * shade;
Smoothness = m.g * SmoothnessScale;
// A leaf lit from behind shows its edge to the sun, and there a dielectric's reflection rises to white (Fresnel):
// the cards turned cream against the light. A specular colour under 0.02 lowers what it rises to (HDRP: f90 =
// 50 x f0), so the sheen stays on the leaves facing the sun and the backlit ones stay green.
Specular = Specular0.xxx;`;

const BARK_BODY = `float2 uv = UV.xy;
if (Parallax > 0) {
    // offset mapping: the fissures (mask b = height) slide away from the eye
    float3 v = normalize(ViewTS);
    float depth = 1 - SAMPLE_TEXTURE2D(MaskMap.tex, MaskMap.samplerstate, uv).b;
    uv -= v.xy * depth * Parallax;
}
BaseColor = SAMPLE_TEXTURE2D(BaseMap.tex, BaseMap.samplerstate, uv).rgb * Tint.rgb;
NormalTS = UnpackNormalScale(SAMPLE_TEXTURE2D(NormalMap.tex, NormalMap.samplerstate, uv), NormalScale);
float4 m = SAMPLE_TEXTURE2D(MaskMap.tex, MaskMap.samplerstate, uv);
Occlusion = lerp(1, m.r, AOStrength) * lerp(1, Color.a, StemOcclusion);
Smoothness = m.g * SmoothnessScale;`;

/** The wind properties and function, wired to the Position block. */
function wind(g: ShaderGraph, position: Port, heightM: number) {
    const x = -1700;
    const ins: [string, 'vec3' | 'vec4' | 'float', Port][] = [
        ['PositionOS', 'vec3', g.position(0, [x, -700])],
        ['NormalOS', 'vec3', g.normal(0, [x, -580])],
        ['Color', 'vec4', g.vertexColor([x, -460])],
        ['Time', 'float', g.time([x, -340])],
        ['WindDirection', 'vec4', g.vector('Wind Direction', '_WindDirection', [1, 0.3, 0, 0], [x, -220])],
        ['WindStrength', 'float', g.float('Wind Strength', '_WindStrength', 0.6, [x, -160], [0, 2])],
        ['WindSpeed', 'float', g.float('Wind Speed', '_WindSpeed', 1, [x, -100], [0, 4])],
        ['TreeBend', 'float', g.float('Tree Bend', '_TreeBend', 0.12, [x, -40], [0, 1])],
        ['BranchSway', 'float', g.float('Branch Sway', '_BranchSway', 0.22, [x, 20], [0, 1])],
        ['LeafFlutter', 'float', g.float('Leaf Flutter', '_LeafFlutter', 0.05, [x, 80], [0, 0.3])],
        ['TreeHeight', 'float', g.float('Tree Height', '_TreeHeight', heightM, [x, 140])],
    ];
    const out = g.customFunction('TreeToolWind', ins, [['Out', 'vec3']], WIND_BODY, [-900, -500], 1);
    g.connect(out.Out!, position);
}

/** HDRP Lit (specular colour), cut out, both sides lit; a back face's normal flipped (the side away from the eye stays darker). */
export function leavesGraph(heightM: number): string {
    const g = new ShaderGraph('tree-tool-leaves', 'Tree Tool');
    const b = g.hdLit({ materialType: 4, alphaTest: true, doubleSided: 2 });
    wind(g, b.Position!, heightM);
    const x = -1700;
    const s = g.customFunction('TreeToolLeaves', [
        ['UV', 'vec4', g.uv([x, 300])],
        ['ViewTS', 'vec3', g.viewDirection(3, [x, 240])],
        ['ViewWS', 'vec3', g.viewDirection(2, [x, 180])],
        ['PosWS', 'vec3', g.position(2, [x, 120])],
        ['PosOS', 'vec3', g.position(0, [x, 60])],
        ['Color', 'vec4', g.vertexColor([x, 0])],
        ['BaseMap', 'tex', g.texture('Base Map', '_BaseColorMap', 0, [x, 360], true)],
        ['NormalMap', 'tex', g.texture('Normal Map', '_NormalMap', 3, [x, 420])],
        ['MaskMap', 'tex', g.texture('Mask Map (AO, Smoothness, Translucency)', '_MaskMap', 0, [x, 480])],
        ['Tint', 'vec4', g.color('Tint', '_Tint', [0.86, 0.86, 0.84, 1], [x, 540])],
        ['NormalScale', 'float', g.float('Normal Scale', '_NormalScale', 1, [x, 600], [0, 2])],
        ['AOStrength', 'float', g.float('AO Strength', '_AOStrength', 0.8, [x, 660], [0, 1])],
        ['SmoothnessScale', 'float', g.float('Smoothness Scale', '_SmoothnessScale', 0.35, [x, 720], [0, 2])],
        ['DistanceFill', 'float', g.float('Distance Fill', '_DistanceFill', 0.1, [x, 840], [0, 1])],
        ['FaceView', 'float', g.float('Face View', '_FaceView', 0.2, [x, 900], [0, 1])],
        ['EdgeFade', 'float', g.float('Edge Fade', '_EdgeFade', 0.2, [x, 960], [0, 0.6])],
        ['CrownShade', 'float', g.float('Crown Shade', '_CrownShade', 0.35, [x, 1020], [0, 1])],
        ['Variation', 'float', g.float('Variation', '_Variation', 0.18, [x, 1080], [0, 0.5])],
        ['LeafVariation', 'float', g.float('Leaf Variation', '_LeafVariation', 0.12, [x, 1140], [0, 0.8])],
        ['LeafCells', 'float', g.float('Leaf Cells', '_LeafCells', 22, [x, 1200], [4, 60])],
        ['Specular0', 'float', g.float('Specular', '_Specular', 0.003, [x, 1260], [0, 0.04])],
    ], [['BaseColor', 'vec3'], ['Alpha', 'float'], ['NormalTS', 'vec3'], ['Smoothness', 'float'], ['Occlusion', 'float'], ['Specular', 'vec3']],
    LEAF_BODY, [-900, 400], 2);
    for (const k of ['BaseColor', 'Alpha', 'NormalTS', 'Smoothness', 'Occlusion', 'Specular']) g.connect(s[k]!, b[k]!);
    g.connect(g.float('Alpha Clip', '_AlphaClip', 0.66, [-900, 900], [0.05, 0.95]), b.AlphaClipThreshold!);
    return g.toString();
}

/** HDRP Lit, opaque, with offset parallax from the mask's height. */
export function barkGraph(heightM: number): string {
    const g = new ShaderGraph('tree-tool-bark', 'Tree Tool');
    const b = g.hdLit({ materialType: 0, alphaTest: false, doubleSided: 0 });
    wind(g, b.Position!, heightM);
    const x = -1700;
    const s = g.customFunction('TreeToolBark', [
        ['UV', 'vec4', g.uv([x, 300])],
        ['ViewTS', 'vec3', g.viewDirection(3, [x, 360])],
        ['BaseMap', 'tex', g.texture('Base Map', '_BaseColorMap', 0, [x, 420], true)],
        ['NormalMap', 'tex', g.texture('Normal Map', '_NormalMap', 3, [x, 480])],
        ['MaskMap', 'tex', g.texture('Mask Map (AO, Smoothness, Height)', '_MaskMap', 0, [x, 540])],
        ['Tint', 'vec4', g.color('Tint', '_Tint', [0.45, 0.5, 0.52, 1], [x, 600])],
        ['NormalScale', 'float', g.float('Normal Scale', '_NormalScale', 1, [x, 660], [0, 2])],
        ['AOStrength', 'float', g.float('AO Strength', '_AOStrength', 0.8, [x, 720], [0, 1])],
        ['SmoothnessScale', 'float', g.float('Smoothness Scale', '_SmoothnessScale', 1, [x, 780], [0, 2])],
        ['Parallax', 'float', g.float('Parallax', '_Parallax', 0.025, [x, 840], [0, 0.08])],
        ['Color', 'vec4', g.vertexColor([x, 900])],
        ['StemOcclusion', 'float', g.float('Stem Occlusion', '_StemOcclusion', 0, [x, 960], [0, 1])],
    ], [['BaseColor', 'vec3'], ['NormalTS', 'vec3'], ['Smoothness', 'float'], ['Occlusion', 'float']], BARK_BODY, [-900, 400], 2);
    for (const k of ['BaseColor', 'NormalTS', 'Smoothness', 'Occlusion']) g.connect(s[k]!, b[k]!);
    return g.toString();
}

export interface UnityTreeConfig {
    name: string;
    fbx: string;
    heightM: number;
    trunkRadiusM: number;
    /** Where each LOD ends, metres from the camera at a 60 degree field of view (the last one culls the tree). */
    lodEndM: number[];
    /** tint: the leaves' colour (the species' leafTint), else the shader's own. */
    /** sheen: the share of the shader's smoothness and specular the leaves keep (the species' leafSheen). */
    leaves: { albedo: string; normal: string; rough: string; ao?: string; trans?: string; tint?: number[]; sheen?: number };
    /** look: the species' barkLook (tint, normalScale, parallax, ao, stemOcclusion), each unset one the shader's own. */
    bark: { albedo: string; normal: string; rough: string; ao?: string; height?: string; look?: { overrideRelief?: boolean; tint?: [number, number, number]; normalScale?: number; parallax?: number; ao?: number; stemOcclusion?: number } };
}
