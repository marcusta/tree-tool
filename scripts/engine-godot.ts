// Godot 4 files for scripts/engine.ts: a bark and a leaf shader that read the generator's wind data from the vertex
// colours, and a scene that instances the .glb, puts the shaders on it, switches the detail levels by distance with a
// dithered cross-fade, and draws the Shadow mesh into shadow maps only. They go beside the .glb and its textures/
// folder, and the scene refers to them by relative path: keep the folder together (anywhere under res://).

interface GodotOptions {
    /** File name of the .glb without its extension. */
    name: string;
    /** Picture file names by role (engine.ts: leaf, leafNormal, leafRough, leafAo?, leafTrans?, bark, barkNormal, barkRough, barkAo?, barkHeight?). */
    files: Record<string, string>;
    heightM: number;
    lods: number;
    /** The leaves' colour (the species' leafTint). */
    leafTint?: [number, number, number];
    /** The leaves' share of their sheen (the species' leafSheen). */
    leafSheen?: number;
    /** The bark's look (the species' barkLook). */
    barkLook?: { tint?: [number, number, number]; normalScale?: number; parallax?: number; ao?: number };
}

/** Where each detail level ends, metres from the camera (the last one hides the tree); engine-unity.ts uses them too. */
export const LOD_END = [28, 70, 400];
const FADE = 4;

const WIND = `
// Wind, shared by bark and leaves. COLOR = the generator's wind data: r flutter (0 at a leaf card's stem -> 1 at its
// tip), g sway (0 on the stem and main boughs -> 1 at the outermost twigs), b phase (one per main bough); a is the
// light inside the crown, for the leaves (1 at its surface).
// The whole tree also leans with the gusts, more the higher up (the stem's foot stays put).
uniform vec2 wind_direction = vec2(1.0, 0.3);
uniform float wind_strength : hint_range(0.0, 2.0) = 0.6;
uniform float wind_speed : hint_range(0.0, 4.0) = 1.0;
uniform float tree_bend : hint_range(0.0, 1.0) = 0.12;    // metres the crown top leans in a full gust
uniform float branch_sway : hint_range(0.0, 1.0) = 0.22;  // metres a twig tip sways
uniform float leaf_flutter : hint_range(0.0, 0.3) = 0.05; // metres a card's tip flutters
uniform float tree_height = __HEIGHT__;

vec3 wind_offset(vec3 v, vec3 n, vec4 c, vec3 world_origin, float time) {
    vec2 d = normalize(wind_direction + vec2(1e-4));
    vec3 dir = vec3(d.x, 0.0, d.y), across = vec3(-d.y, 0.0, d.x);
    float t = time * wind_speed;
    float seed = dot(world_origin.xz, vec2(0.071, 0.113));   // trees in a row do not move as one
    float gust = wind_strength * (0.65 + 0.35 * sin(t * 0.31 + seed) * sin(t * 0.17 + seed * 1.7));
    float h = clamp(v.y / tree_height, 0.0, 1.2);
    vec3 off = dir * tree_bend * gust * h * h;
    off.y -= tree_bend * gust * h * h * h * 0.25;            // a bent tree is a little lower
    float phase = c.b * 6.2831853 + seed;
    float s1 = sin(t * 1.25 + phase), s2 = sin(t * 2.3 + phase * 1.9);
    off += (dir * (0.55 + 0.45 * s1) + across * 0.35 * s2 + vec3(0.0, 0.25 * s2, 0.0)) * branch_sway * gust * c.g * c.g;
    float f = sin(t * 7.0 + phase * 3.0 + dot(v, vec3(2.1, 1.7, 2.9)));
    off += n * leaf_flutter * gust * c.r * f;
    return off;
}
`;

const VERTEX = `
void vertex() {
    vec3 origin = (MODEL_MATRIX * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec3 world_off = wind_offset(VERTEX, NORMAL, COLOR, origin, TIME);
    VERTEX += (inverse(MODEL_MATRIX) * vec4(world_off, 0.0)).xyz;
}
`;

/** The leaves' vertex(): the wind, and the card's place before it for the shader's place-to-place variation. */
const LEAF_VERTEX = `
varying vec3 rest_pos;
void vertex() {
    rest_pos = VERTEX;
    vec3 origin = (MODEL_MATRIX * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec3 world_off = wind_offset(VERTEX, NORMAL, COLOR, origin, TIME);
    VERTEX += (inverse(MODEL_MATRIX) * vec4(world_off, 0.0)).xyz;
}
`;

function leafShader(o: GodotOptions): string {
    return `// Leaves of ${o.name}: cut-out cards lit as one rounded crown, translucent towards the sun, moved by the wind.
shader_type spatial;
render_mode cull_disabled, depth_draw_opaque;
${WIND.replace('__HEIGHT__', o.heightM.toFixed(2))}
uniform sampler2D albedo_tex : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D normal_tex : hint_normal, filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D rough_tex : hint_roughness_gray, filter_linear_mipmap, repeat_disable;
uniform sampler2D ao_tex : hint_default_white, filter_linear_mipmap, repeat_disable;
uniform sampler2D trans_tex : hint_default_white, filter_linear_mipmap, repeat_disable;
uniform vec3 tint : source_color = vec3(${(o.leafTint ?? [0.86, 0.86, 0.84]).map(v => v.toFixed(3)).join(', ')});
uniform float alpha_cut : hint_range(0.05, 0.95) = 0.66;
uniform float distance_fill : hint_range(0.0, 1.0) = 0.1; // keeps the crown dense in small mip levels
uniform float normal_depth : hint_range(0.0, 2.0) = 1.0;
uniform float edge_fade : hint_range(0.0, 0.6) = 0.2;   // cards seen along their plane fade out
uniform float crown_shade : hint_range(0.0, 1.0) = 0.35; // darker inside the crown (vertex alpha, from the generator)
uniform float variation : hint_range(0.0, 0.5) = 0.18;  // brightness from place to place
uniform float leaf_variation : hint_range(0.0, 0.8) = 0.12; // brightness from leaf to leaf on a card
uniform float leaf_cells : hint_range(4.0, 60.0) = 22.0;   // about the atlas' leaves across
uniform float specular : hint_range(0.0, 0.5) = 0.14;      // low: a backlit leaf's grazing reflection stays dim
uniform float sheen : hint_range(0.0, 1.0) = ${(o.leafSheen ?? 1).toFixed(3)}; // the share of the sheen kept: 0 = matte (no grey film of sky on the leaves)
uniform vec3 backlight_color : source_color = vec3(0.42, 0.5, 0.18);
uniform float ao_strength : hint_range(0.0, 1.0) = 0.8;
uniform float face_view : hint_range(0.0, 1.0) = 0.2; // keeps the sun's grazing reflection off leaves seen from behind
${LEAF_VERTEX}
float hash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float noise3(vec3 q) {
    vec3 i = floor(q), f = q - i;
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
void fragment() {
    vec4 a = texture(albedo_tex, UV);
    float lod = textureQueryLod(albedo_tex, UV).x;
    // A card seen along its plane shows squashed streaks and a flat sheet's outline: fade it out. Its own plane
    // comes from the screen-space change of position (the mesh normals are the crown's, not the card's).
    vec3 geo = normalize(cross(dFdy(VERTEX), dFdx(VERTEX)));
    float facing = abs(dot(geo, VIEW));
    ALPHA = a.a * (1.0 + max(lod, 0.0) * distance_fill) * clamp((facing - edge_fade) / 0.25 + 0.4, 0.0, 1.0);
    // Light inside the crown and a slow change from place to place, so that one card does not lie on the next in
    // the same light: a sheet of leaves shows only where the light is even.
    float shade = mix(1.0, COLOR.a, crown_shade), nz = noise3(rest_pos * 1.3);
    // each leaf in its own light: noise about one leaf wide in the atlas, shifted by the card's place
    float leaf = noise3(vec3(UV * leaf_cells, 0.0) + rest_pos * 0.7);
    ALBEDO = a.rgb * tint * shade * (1.0 + variation * (nz * 2.0 - 1.0)) * vec3(1.0 + 0.4 * variation * (nz - 0.5), 1.0, 1.0)
        * (1.0 + leaf_variation * (leaf * 2.0 - 1.2));
    ALPHA_SCISSOR_THRESHOLD = alpha_cut;
    // a back face gets the crown's normal flipped (Godot's own): the side of a card away from the eye stays darker,
    // which gives the crown its depth (the Unity leaves do the same)
    // The crown's normals point away from the eye on the far side of a clump: there the sun's reflection at a
    // grazing angle turns the leaves cream. Turn such a normal towards the eye until it faces it by face_view.
    NORMAL = normalize(NORMAL + VIEW * max(0.0, face_view - dot(NORMAL, VIEW)));
    NORMAL_MAP = texture(normal_tex, UV).rgb;
    NORMAL_MAP_DEPTH = normal_depth;
    ROUGHNESS = mix(1.0, texture(rough_tex, UV).r, sheen);
    // A leaf lit from behind shows its edge to the sun, where a reflection rises to white (Fresnel) and the crown
    // turns cream against the light; a low specular lowers what it rises to.
    SPECULAR = specular * sheen;
    AO = mix(1.0, texture(ao_tex, UV).r, ao_strength) * shade;
    AO_LIGHT_AFFECT = 0.25;
    BACKLIGHT = backlight_color * texture(trans_tex, UV).r;
}
`;
}

function barkShader(o: GodotOptions): string {
    return `// Bark of ${o.name}: tiling bark with occlusion and a little parallax in its fissures; boughs sway with the leaves.
shader_type spatial;
render_mode cull_back;
${WIND.replace('__HEIGHT__', o.heightM.toFixed(2))}
uniform sampler2D albedo_tex : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D normal_tex : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D rough_tex : hint_roughness_gray, filter_linear_mipmap, repeat_enable;
uniform sampler2D ao_tex : hint_default_white, filter_linear_mipmap, repeat_enable;
uniform sampler2D height_tex : hint_default_white, filter_linear_mipmap, repeat_enable;
uniform vec3 tint : source_color = vec3(${(o.barkLook?.tint ?? [1, 1, 1]).map(v => v.toFixed(3)).join(', ')});
uniform float normal_depth : hint_range(0.0, 2.0) = ${(o.barkLook?.normalScale ?? 1).toFixed(3)};
uniform float parallax_depth : hint_range(0.0, 0.08) = ${(o.barkLook?.parallax ?? 0.025).toFixed(3)}; // in bark tiles; 0 = off
uniform float ao_strength : hint_range(0.0, 1.0) = ${(o.barkLook?.ao ?? 0.8).toFixed(3)};
${VERTEX}
void fragment() {
    vec2 uv = UV;
    if (parallax_depth > 0.0) {
        // offset mapping, as StandardMaterial3D's heightmap without deep parallax
        vec3 view_ts = normalize(normalize(-VERTEX) * mat3(TANGENT, -BINORMAL, NORMAL));
        float depth = 1.0 - texture(height_tex, uv).r;
        uv -= view_ts.xy * depth * parallax_depth;
    }
    ALBEDO = texture(albedo_tex, uv).rgb * tint;
    NORMAL_MAP = texture(normal_tex, uv).rgb;
    NORMAL_MAP_DEPTH = normal_depth;
    ROUGHNESS = texture(rough_tex, uv).r;
    SPECULAR = 0.3;
    AO = mix(1.0, texture(ao_tex, uv).r, ao_strength);
    AO_LIGHT_AFFECT = 0.3;
}
`;
}

function scene(o: GodotOptions): string {
    const f = o.files;
    const ext: string[] = [];
    const id = (type: string, path: string): string => {
        ext.push(`[ext_resource type="${type}" path="${path}" id="${ext.length + 1}"]`);
        return `ExtResource("${ext.length}")`;
    };
    const glb = id('PackedScene', `${o.name}.glb`);
    const barkShaderRef = id('Shader', `${o.name}_bark.gdshader`), leafShaderRef = id('Shader', `${o.name}_leaves.gdshader`);
    const tex = (file?: string) => (file ? id('Texture2D', `textures/${file}`) : undefined);
    const param = (k: string, v?: string) => (v ? `shader_parameter/${k} = ${v}\n` : '');
    const barkMat = `[sub_resource type="ShaderMaterial" id="bark"]
shader = ${barkShaderRef}
${param('albedo_tex', tex(f.bark))}${param('normal_tex', tex(f.barkNormal))}${param('rough_tex', tex(f.barkRough))}${param('ao_tex', tex(f.barkAo))}${param('height_tex', tex(f.barkHeight))}${f.barkHeight ? '' : 'shader_parameter/parallax_depth = 0.0\n'}`;
    const leafMat = `[sub_resource type="ShaderMaterial" id="leaves"]
shader = ${leafShaderRef}
${param('albedo_tex', tex(f.leaf))}${param('normal_tex', tex(f.leafNormal))}${param('rough_tex', tex(f.leafRough))}${param('ao_tex', tex(f.leafAo))}${param('trans_tex', tex(f.leafTrans))}`;
    const nodes: string[] = [];
    for (let i = 0; i < o.lods; i++) {
        const begin = i === 0 ? 0 : LOD_END[i - 1]!, end = LOD_END[Math.min(i, LOD_END.length - 1)]!;
        nodes.push(`[node name="LOD${i}" parent="." index="${i}"]
cast_shadow = 0
lod_bias = 128.0
visibility_range_begin = ${begin.toFixed(1)}
visibility_range_begin_margin = ${i === 0 ? '0.0' : FADE.toFixed(1)}
visibility_range_end = ${end.toFixed(1)}
visibility_range_end_margin = ${FADE.toFixed(1)}
visibility_range_fade_mode = 1
surface_material_override/0 = SubResource("bark")
surface_material_override/1 = SubResource("leaves")
`);
    }
    nodes.push(`[node name="Shadow" parent="." index="${o.lods}"]
cast_shadow = 3
lod_bias = 128.0
visibility_range_end = ${LOD_END[LOD_END.length - 1]!.toFixed(1)}
surface_material_override/0 = SubResource("bark")
surface_material_override/1 = SubResource("leaves")
`);
    return `[gd_scene load_steps=${ext.length + 3} format=3]

${ext.join('\n')}

${barkMat}
${leafMat}
[node name="${o.name}" instance=${glb}]

${nodes.join('\n')}`;
}

function readme(o: GodotOptions): string {
    return `# ${o.name} for Godot 4

Made by tree-tool (scripts/engine.ts). Copy this folder anywhere under \`res://\` and instance \`${o.name}.tscn\`.

## On import

Select \`${o.name}.glb\` > Import tab:

- **Meshes > Generate LODs: off.** The tree has its own levels; Godot's own would decimate the leaf cards into holes.
  (The scene also sets a high \`lod_bias\`, which keeps the full mesh if you forget.)
- Meshes > Ensure Tangents: on (the default): the normal maps need them.

Leave the textures' import as it is (mipmaps, VRAM compressed). The normal maps are OpenGL style (Y+), as Godot expects.

## What is in the scene

| Node | | Drawn |
|---|---|---|
| LOD0 | full tree | 0 - ${LOD_END[0]} m |
| LOD1 | fewer twigs and cards | ${LOD_END[0]} - ${LOD_END[1]} m |
| LOD2 | stem, boughs, large cards | ${LOD_END[1]} - ${LOD_END[2]} m |
| Shadow | a sparse cut-out crown | shadow maps only, at every distance |

The levels cross-fade (dithered, ${FADE} m). They cast no shadow themselves: the Shadow mesh does, the same at every
distance, so the shadow never pops when the level changes, and it stays dappled (cut-out cards, not a solid hull).

## Wind

The vertex colours hold the wind data: **r** leaf flutter (0 at a card's stem, 1 at its tip), **g** branch sway
(0 on the stem and main boughs, 1 at the outermost twigs; leaves carry their branch's value, so they move with the
wood), **b** phase (one per main bough). Both materials share the uniforms \`wind_direction\`, \`wind_strength\`,
\`wind_speed\`, \`tree_bend\`, \`branch_sway\`, \`leaf_flutter\`. For one wind over a whole level, make them
\`global uniform\`s in the two shaders and set them in Project Settings > Shader Globals.

The vertex colours are not a colour: in any other material, turn off "Vertex Color > Use as Albedo" (Godot turns it
on for a glTF with vertex colours).

## Leaves

Translucency (\`trans_tex\`: light through thin leaf blades, not through twigs) goes to Godot's BACKLIGHT;
\`backlight_color\` sets how much and in what colour. \`distance_fill\` raises the alpha in small mip levels so the
crown does not thin out with distance. The card normals face out of the crown, so it is lit as one rounded mass.
`;
}

export function godotFiles(o: GodotOptions): Record<string, string> {
    return {
        [`${o.name}.tscn`]: scene(o),
        [`${o.name}_leaves.gdshader`]: leafShader(o),
        [`${o.name}_bark.gdshader`]: barkShader(o),
        ['README-godot.md']: readme(o),
    };
}
