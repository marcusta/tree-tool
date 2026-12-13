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
float edge = saturate((facing - EdgeFade) / 0.25 + 0.4);
Alpha = a.a * (1 + lod * DistanceFill) * edge;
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
// Under Lift (0 = off): a leaf seen from below, the eye looking up through the crown at the light, shows the light it
// lets through, not the light it reflects: the crown's shade (the foliage between it and the sky) applies less, and
// the colour turns a little warmer, as transmitted light is. Level views (the crown from 20 m and beyond) keep it all.
float under = 0;
#ifndef SHADERGRAPH_PREVIEW
under = UnderLift * smoothstep(0.35, 0.85, -normalize(ViewWS).y);
#endif
shade = lerp(shade, 1, under);
BaseColor = a.rgb * Tint.rgb * shade * lerp(float3(1, 1, 1), float3(1.1, 1.05, 0.72), under) * (1 + Variation * (nz * 2 - 1)) * float3(1 + 0.4 * Variation * (nz - 0.5), 1, 1)
    * (1 + LeafVariation * (leaf * 2 - 1.2));
float3 n = UnpackNormalScale(SAMPLE_TEXTURE2D(NormalMap.tex, NormalMap.samplerstate, uv), NormalScale);
// The crown's soft normals point away from the eye on the far side of a clump and on a card seen from behind:
// there the sun's reflection at a grazing angle turns the leaves cream. Turn such a normal towards the eye
// until it faces it by FaceView at least; leaves seen from their shaded side then stay dark, as they are.
float3 v = normalize(ViewTS);
// Back Face View (0 = off): on a back face in Flip mode HDRP turns the vertex normal before this function runs (so
// ViewTS.z is already the eye's side of the turned normal), but turns the tangent-space normal's x and y only after
// it, when it builds the world normal. A view direction used to bend NormalTS must turn the same way there, or
// "towards the eye" leans away from it on every back face: such a card ends up lit by a sun behind it at a grazing
// angle, where HDRP's Fresnel rises to white whatever the specular colour (f90 is 1 unless the project's Specular
// Fade is on), and the whole card goes cream against the light.
#if defined(_DOUBLESIDED_ON) && !defined(SHADERGRAPH_PREVIEW)
v.xy *= lerp(1, IsFront ? 1 : _DoubleSidedConstants.x, BackFaceView);
#endif
// Safe View (0 = off): every card, front or back, whose normal points away from the eye or grazes it is bent towards
// the eye until it faces it by SafeView at least (FaceView's floor raised; a bend, never a flip): at a grazing angle
// the sun's reflection goes white (HDRP's Fresnel) and the card reads pale cream.
float floorNV = max(FaceView, SafeView);
n = normalize(n + v * max(0, floorNV - dot(n, v)));
if (SafeView > 0) n = normalize(n + v * max(0, floorNV - dot(n, v)));   // a second step: the first falls short of the floor
// World Face View (0 = off): the bend above works in tangent space, where "towards the eye" is ViewTS. That holds only
// for an orthonormal frame, and a card's frame is not one: its tangent and bitangent lie in the card (from its UVs)
// while its normal is the clump's soft normal, often far out of the card's plane. On a card whose soft normal lies
// near its own plane the bent normal can still face away from the eye in world space (N.V < 0); HDRP then shades it
// at a grazing angle, where the sky's reflection rises to white (Fresnel, f90 = 1 whatever the specular colour), and
// the whole card reads pale cream. Here the final world normal is bent towards the eye until it faces it by the same
// floor, and turned back into the card's own (skewed) frame.
#if !defined(SHADERGRAPH_PREVIEW)
if (WorldFaceView > 0.5) {
    float ws = 1;
#if defined(_DOUBLESIDED_ON)
    ws = IsFront ? 1 : _DoubleSidedConstants.x;
#endif
    float3 V = normalize(ViewWS);
    float3 nw = normalize(TangentWS * (n.x * ws) + BitangentWS * (n.y * ws) + NormalWS * n.z);
    nw = normalize(nw + V * max(0, floorNV - dot(nw, V)));
    nw = normalize(nw + V * max(0, floorNV - dot(nw, V)));
    float3 c0 = cross(BitangentWS, NormalWS), c1 = cross(NormalWS, TangentWS), c2 = cross(TangentWS, BitangentWS);
    float det = dot(TangentWS, c0);
    if (abs(det) > 1e-4) {
        float3 t = float3(dot(c0, nw), dot(c1, nw), dot(c2, nw)) / det;
        t.xy *= ws;
        n = normalize(t);
    }
}
#endif
NormalTS = n;
float4 m = SAMPLE_TEXTURE2D(MaskMap.tex, MaskMap.samplerstate, uv);
Occlusion = lerp(1, m.r, AOStrength) * shade;
Smoothness = m.g * SmoothnessScale;
// Sky Reflection (1 = HDRP's own): the share of the sky's reflection the leaves keep. HDRP's reflection of a dielectric
// rises to white at a glancing angle whatever the specular colour (f90 is 1 unless the project's Specular Fade is on),
// and the crown's soft normals glance at the eye almost everywhere, so every card mirrors a grey of sky that its
// picture cannot take away: a black atlas still reads about 40 of 255 under the lab's sky. 1 keeps HDRP's own specular
// occlusion from the ambient occlusion (what the Specular Occlusion block would get by itself); lower lets a dark
// leaf's shade follow its picture.
SpecularOcclusion = SkyReflection;
#ifndef SHADERGRAPH_PREVIEW
{
    float ss = 1;
#if defined(_DOUBLESIDED_ON)
    ss = IsFront ? 1 : _DoubleSidedConstants.x;
#endif
    float3 nso = normalize(TangentWS * (n.x * ss) + BitangentWS * (n.y * ss) + NormalWS * n.z);
    // HDRP's GetSpecularOcclusionFromAmbientOcclusion(ClampNdotV(N.V), AO, PerceptualSmoothnessToRoughness(smoothness)),
    // written out: what its From AO mode computes from the surface the graph hands it
    float nv = max(dot(nso, normalize(ViewWS)), 0.0001), r = (1 - Smoothness) * (1 - Smoothness);
    SpecularOcclusion = SkyReflection * saturate(pow(max(abs(nv + Occlusion), 1.192092896e-07), exp2(-16.0 * r - 1.0)) - 1.0 + Occlusion);
}
#endif
// A leaf lit from behind shows its edge to the sun, and there a dielectric's reflection rises to white (Fresnel):
// the cards turned cream against the light. A specular colour under 0.02 lowers what it rises to (HDRP: f90 =
// 50 x f0), so the sheen stays on the leaves facing the sun and the backlit ones stay green.
Specular = Specular0.xxx;
Emission = float3(0, 0, 0);
// Debug View (lab only; 0 = off, the shader as above): one quantity written as plain colour, sRGB value = quantity
// (emission with the exposure undone; shoot with sun and sky at 0). 1 front face green, back face magenta;
// 2 0.5 + 0.5 x the final shading normal . the eye; 3 0.5 + 0.5 x the soft (mesh) normal's up, unflipped;
// 4 (vertex shade, shade used, under-lift amount); 5 (alpha before the clip, the texture's alpha, edge fade);
// 6 the base colour before lighting; 7 0.5 + 0.5 x the final shading normal's up (what the sky's ambient reads);
// 8 the frame's skew |T.N|, |B.N|, |T.B|; 9 0.5 + 0.5 x N.V as the tangent-space bend sees it (n . ViewTS).
#ifndef SHADERGRAPH_PREVIEW
if (DebugView > 0.5) {
    float fs = 1, fz = 1;
#if defined(_DOUBLESIDED_ON)
    fs = IsFront ? 1 : _DoubleSidedConstants.x;
    fz = IsFront ? 1 : _DoubleSidedConstants.z;
#endif
    float3 nW = normalize(TangentWS * (n.x * fs) + BitangentWS * (n.y * fs) + NormalWS * n.z);
    float3 V = normalize(ViewWS);
    int mode = (int)round(DebugView);
    float3 c = float3(0, 0, 0);
    if (mode == 1) c = IsFront ? float3(0, 1, 0) : float3(1, 0, 1);
    else if (mode == 2) c = 0.5 + 0.5 * dot(nW, V);
    else if (mode == 3) c = 0.5 + 0.5 * normalize(NormalWS * fz).y;
    else if (mode == 4) c = float3(Color.a, shade, under);
    else if (mode == 5) c = float3(saturate(Alpha), a.a, edge);
    else if (mode == 6) c = saturate(BaseColor);
    else if (mode == 7) c = 0.5 + 0.5 * nW.y;
    else if (mode == 8) c = abs(float3(dot(normalize(TangentWS), normalize(NormalWS)), dot(normalize(BitangentWS), normalize(NormalWS)), dot(normalize(TangentWS), normalize(BitangentWS))));
    else if (mode == 9) c = 0.5 + 0.5 * dot(normalize(n), v);
    Emission = SRGBToLinear(saturate(c)) * GetInverseCurrentExposureMultiplier();
    BaseColor = float3(0, 0, 0);
    Specular = float3(0, 0, 0);
    Smoothness = 0;
}
#endif`;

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
// Bark Blend (0 = off): where a branch grows out of other wood the mesh carries that wood's bark (uv set 2: its
// texture coordinates carried on over the branch; uv set 3 x: how much of it shows, 1 at the joint). The two barks
// change places by their height (mask b): the ridges of the one stand in the fissures of the other, so the pattern
// runs across the joint and no bark fades through another. A mesh without the two sets has 0 there: its own bark.
float2 uvLead = LeadUV.xy, dxLead = ddx(uvLead), dyLead = ddy(uvLead);
float lead = LeadWeight.x * BarkBlend;
if (lead > 0.004) {
    float4 mLead = SAMPLE_TEXTURE2D_GRAD(MaskMap.tex, MaskMap.samplerstate, uvLead, dxLead, dyLead);
    float t = saturate((lead - 0.5) * 2.4 + 0.5 + (mLead.b - m.b) * 0.9 * (1 - abs(2 * lead - 1)));
    BaseColor = lerp(BaseColor, SAMPLE_TEXTURE2D_GRAD(BaseMap.tex, BaseMap.samplerstate, uvLead, dxLead, dyLead).rgb * Tint.rgb, t);
    NormalTS = normalize(lerp(NormalTS, UnpackNormalScale(SAMPLE_TEXTURE2D_GRAD(NormalMap.tex, NormalMap.samplerstate, uvLead, dxLead, dyLead), NormalScale), t));
    m = lerp(m, mLead, t);
}
Occlusion = lerp(1, m.r, AOStrength) * lerp(1, Color.a, StemOcclusion);
// Crown Shade (0 = off): wood inside the crown darkens with its vertex shade as the leaves do (sun and sky light
// alike), from Crown Base (the lowest leaf, metres above the foot) up over a metre; the stem below keeps its colour.
BaseColor *= lerp(1, Color.a, CrownShade * saturate(PosOS.y - CrownBase));
Smoothness = m.g * SmoothnessScale;
// Sky Reflection (1 = HDRP's own): the share of the sky's reflection the bark keeps, as the leaves' (LEAF_BODY): HDRP's
// From AO specular occlusion written out, times this.
SpecularOcclusion = SkyReflection;
#ifndef SHADERGRAPH_PREVIEW
{
    float3 nso = normalize(TangentWS * NormalTS.x + BitangentWS * NormalTS.y + NormalWS * NormalTS.z);
    float nv = max(dot(nso, normalize(ViewWS)), 0.0001), r = (1 - Smoothness) * (1 - Smoothness);
    SpecularOcclusion = SkyReflection * saturate(pow(max(abs(nv + Occlusion), 1.192092896e-07), exp2(-16.0 * r - 1.0)) - 1.0 + Occlusion);
}
#endif`;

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
    const b = g.hdLit({ materialType: 4, alphaTest: true, doubleSided: 2, specularOcclusion: true });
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
        ['Tint', 'vec4', g.color('Tint', '_Tint', [1, 1, 1, 1], [x, 540])],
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
        ['BackFaceView', 'float', g.float('Back Face View', '_BackFaceView', 0, [x, 1320], [0, 1])],
        ['IsFront', 'bool', g.isFrontFace([x, 1380])],
        ['UnderLift', 'float', g.float('Under Lift', '_UnderLift', 0, [x, 1440], [0, 1])],
        ['SafeView', 'float', g.float('Safe View', '_SafeView', 0, [x, 1500], [0, 0.9])],
        ['DebugView', 'float', g.float('Debug View', '_DebugView', 0, [x, 1560], [0, 9])],
        ['WorldFaceView', 'float', g.float('World Face View', '_WorldFaceView', 0, [x, 1800], [0, 1])],
        ['SkyReflection', 'float', g.float('Sky Reflection', '_SkyReflection', 1, [x, 1860], [0, 1])],
        ['NormalWS', 'vec3', g.normal(2, [x, 1620])],
        ['TangentWS', 'vec3', g.tangent(2, [x, 1680])],
        ['BitangentWS', 'vec3', g.tangent(2, [x, 1740], true)],
    ], [['BaseColor', 'vec3'], ['Alpha', 'float'], ['NormalTS', 'vec3'], ['Smoothness', 'float'], ['Occlusion', 'float'], ['Specular', 'vec3'], ['Emission', 'vec3'], ['SpecularOcclusion', 'float']],
    LEAF_BODY, [-900, 400], 2);
    for (const k of ['BaseColor', 'Alpha', 'NormalTS', 'Smoothness', 'Occlusion', 'Specular', 'Emission', 'SpecularOcclusion']) g.connect(s[k]!, b[k]!);
    g.connect(g.float('Alpha Clip', '_AlphaClip', 0.66, [-900, 900], [0.05, 0.95]), b.AlphaClipThreshold!);
    return g.toString();
}

/** HDRP Lit, opaque, with offset parallax from the mask's height. */
export function barkGraph(heightM: number): string {
    const g = new ShaderGraph('tree-tool-bark', 'Tree Tool');
    const b = g.hdLit({ materialType: 0, alphaTest: false, doubleSided: 0, specularOcclusion: true });
    wind(g, b.Position!, heightM);
    const x = -1700;
    const s = g.customFunction('TreeToolBark', [
        ['UV', 'vec4', g.uv([x, 300])],
        ['ViewTS', 'vec3', g.viewDirection(3, [x, 360])],
        ['BaseMap', 'tex', g.texture('Base Map', '_BaseColorMap', 0, [x, 420], true)],
        ['NormalMap', 'tex', g.texture('Normal Map', '_NormalMap', 3, [x, 480])],
        ['MaskMap', 'tex', g.texture('Mask Map (AO, Smoothness, Height)', '_MaskMap', 0, [x, 540])],
        ['Tint', 'vec4', g.color('Tint', '_Tint', [1, 1, 1, 1], [x, 600])],
        ['NormalScale', 'float', g.float('Normal Scale', '_NormalScale', 1, [x, 660], [0, 2])],
        ['AOStrength', 'float', g.float('AO Strength', '_AOStrength', 0.8, [x, 720], [0, 1])],
        ['SmoothnessScale', 'float', g.float('Smoothness Scale', '_SmoothnessScale', 1, [x, 780], [0, 2])],
        ['Parallax', 'float', g.float('Parallax', '_Parallax', 0.025, [x, 840], [0, 0.08])],
        ['Color', 'vec4', g.vertexColor([x, 900])],
        ['StemOcclusion', 'float', g.float('Stem Occlusion', '_StemOcclusion', 0, [x, 960], [0, 1])],
        ['PosOS', 'vec3', g.position(0, [x, 1020])],
        ['CrownShade', 'float', g.float('Crown Shade', '_CrownShade', 0, [x, 1080], [0, 1])],
        ['CrownBase', 'float', g.float('Crown Base', '_CrownBase', 0, [x, 1140], [0, 100])],
        ['LeadUV', 'vec4', g.uv([x, 1200], 1)],
        ['LeadWeight', 'vec4', g.uv([x, 1260], 2)],
        ['BarkBlend', 'float', g.float('Bark Blend', '_BarkBlend', 1, [x, 1320], [0, 1])],
        ['SkyReflection', 'float', g.float('Sky Reflection', '_SkyReflection', 1, [x, 1380], [0, 1])],
        ['ViewWS', 'vec3', g.viewDirection(2, [x, 1440])],
        ['NormalWS', 'vec3', g.normal(2, [x, 1500])],
        ['TangentWS', 'vec3', g.tangent(2, [x, 1560])],
        ['BitangentWS', 'vec3', g.tangent(2, [x, 1620], true)],
    ], [['BaseColor', 'vec3'], ['NormalTS', 'vec3'], ['Smoothness', 'float'], ['Occlusion', 'float'], ['SpecularOcclusion', 'float']], BARK_BODY, [-900, 400], 2);
    for (const k of ['BaseColor', 'NormalTS', 'Smoothness', 'Occlusion', 'SpecularOcclusion']) g.connect(s[k]!, b[k]!);
    return g.toString();
}

export interface UnityTreeConfig {
    name: string;
    fbx: string;
    heightM: number;
    trunkRadiusM: number;
    /** Where each LOD ends, metres from the camera at a 60 degree field of view (the last one culls the tree). */
    lodEndM: number[];
    /** tint: the leaves' colour (the species' leafTint); unset = white, the atlas as it is. */
    /** sheen: the share of the shader's smoothness and specular the leaves keep (the species' leafSheen). */
    /** backFaceView: the leaf shader's Back Face View (0..1; unset = 0, off): Face View turns back faces' normals towards
     *  the eye too, so a card seen from behind against the sun does not go cream (see LEAF_BODY). */
    /** crownShade: the leaf shader's Crown Shade (0..1; unset = the shader's own, 0.35): how much the vertex shade darkens
     *  the leaves' colour (sun and sky light alike) and their sky light. */
    /** underLift: the leaf shader's Under Lift (0..1; unset = 0, off); safeView: its Safe View (0..0.9; unset = 0, off);
     *  worldFaceView: its World Face View (0 or 1; unset = 0, off). */
    /** skyReflection: the leaf shader's Sky Reflection (0..1; unset = 1, HDRP's own): the share of the sky's glancing
     *  reflection the leaves keep (the species' leafSkyReflection). */
    leaves: { albedo: string; normal: string; rough: string; ao?: string; trans?: string; tint?: number[]; sheen?: number; backFaceView?: number; crownShade?: number; underLift?: number; safeView?: number; worldFaceView?: number; skyReflection?: number };
    /** look: the species' barkLook (tint, normalScale, parallax, ao, stemOcclusion), each unset one the shader's own;
     *  tint unset = white, the bark picture as it is. */
    bark: { albedo: string; normal: string; rough: string; ao?: string; height?: string; look?: { overrideRelief?: boolean; tint?: [number, number, number]; normalScale?: number; parallax?: number; ao?: number; stemOcclusion?: number; crownShade?: number; crownBaseM?: number;
        /** the bark shader's Sky Reflection (0..1; unset = 1, HDRP's own), the species' barkLook.skyReflection */
        skyReflection?: number } };
}
