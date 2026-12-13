// A small writer for Unity Shader Graph files (.shadergraph, Shader Graph 17 / Unity 6): enough to put properties,
// custom HLSL functions and the HDRP Lit target's blocks into a graph and wire them. The format is Unity's "multi
// JSON": the GraphData object first, then every other object, one per paragraph, linked by m_ObjectId.
// Ids are derived from a seed, so the same graph is written byte for byte every time (stable diffs, no reimports).
import { createHash } from 'node:crypto';

type J = Record<string, unknown>;
export type SlotKind = 'float' | 'vec2' | 'vec3' | 'vec4' | 'tex' | 'bool';
export interface Port { node: string; slot: number }

const SG = 'UnityEditor.ShaderGraph.';
const HD = 'UnityEditor.Rendering.HighDefinition.ShaderGraph.';

const SLOT_TYPE: Record<SlotKind, string> = {
    float: 'Vector1MaterialSlot', vec2: 'Vector2MaterialSlot', vec3: 'Vector3MaterialSlot', vec4: 'Vector4MaterialSlot',
    tex: 'Texture2DMaterialSlot', bool: 'BooleanMaterialSlot',
};
function slotValue(kind: SlotKind): J {
    switch (kind) {
        case 'float': return { m_Value: 0, m_DefaultValue: 0, m_Labels: [] };
        case 'vec2': return { m_Value: { x: 0, y: 0 }, m_DefaultValue: { x: 0, y: 0 }, m_Labels: [] };
        case 'vec3': return { m_Value: { x: 0, y: 0, z: 0 }, m_DefaultValue: { x: 0, y: 0, z: 0 }, m_Labels: [] };
        case 'vec4': return { m_Value: { x: 0, y: 0, z: 0, w: 0 }, m_DefaultValue: { x: 0, y: 0, z: 0, w: 0 }, m_Labels: [] };
        case 'tex': return { m_BareResource: false };
        case 'bool': return { m_Value: false, m_DefaultValue: false };
    }
}

export interface HdLitOptions {
    /** HDRP Lit material type: 0 standard, 4 specular colour, 5 translucent. */
    materialType: 0 | 4 | 5;
    alphaTest: boolean;
    /** 0 off, 1 on (normals as authored on both sides), 2 flipped, 3 mirrored. */
    doubleSided: 0 | 1 | 2 | 3;
    /** The Specular Occlusion block (HDRP's Custom mode) in place of HDRP's own from the ambient occlusion. */
    specularOcclusion?: boolean;
}

export class ShaderGraph {
    private count = 0;
    private readonly objects: J[] = [];
    private readonly properties: string[] = [];
    private readonly nodes: string[] = [];
    private readonly edges: J[] = [];
    private readonly vertex: string[] = [];
    private readonly fragment: string[] = [];

    constructor(private readonly seed: string, private readonly path: string) {}

    private id(): string { return createHash('md5').update(`${this.seed}:${this.count++}`).digest('hex'); }
    private guid(): string {
        const h = this.id();
        return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
    }
    private add(sgVersion: number, type: string, rest: J): string {
        const id = this.id();
        this.objects.push({ m_SGVersion: sgVersion, m_Type: type, m_ObjectId: id, ...rest });
        return id;
    }
    private slot(kind: SlotKind | string, slotId: number, name: string, out: boolean, stage: number, extra: J = {}): string {
        const type = kind in SLOT_TYPE ? SG + SLOT_TYPE[kind as SlotKind] : kind;
        const value = kind in SLOT_TYPE ? slotValue(kind as SlotKind) : {};
        return this.add(0, type, {
            m_Id: slotId, m_DisplayName: name, m_SlotType: out ? 1 : 0, m_Hidden: false,
            m_ShaderOutputName: name.replace(/[^A-Za-z0-9_]/g, ''), m_StageCapability: stage, ...value, ...extra,
        });
    }
    private node(type: string, name: string, at: [number, number], slots: string[], extra: J = {}, sgVersion = 0): string {
        const id = this.add(sgVersion, type.includes('.') ? type : SG + type, {
            m_Group: { m_Id: '' }, m_Name: name,
            m_DrawState: { m_Expanded: true, m_Position: { serializedVersion: '2', x: at[0], y: at[1], width: 220, height: 120 } },
            m_Slots: slots.map(m_Id => ({ m_Id })), synonyms: [], m_Precision: 0, m_PreviewExpanded: false,
            m_DismissedVersion: 0, m_PreviewMode: 0, m_CustomColors: { m_SerializableColors: [] }, ...extra,
        });
        this.nodes.push(id);
        return id;
    }

    // ---- properties (each comes with its node on the canvas) ----

    private property(type: string, sgVersion: number, name: string, ref: string, value: unknown, extra: J, outKind: SlotKind, at: [number, number]): Port {
        const prop = this.add(sgVersion, type, {
            m_Guid: { m_GuidSerialized: this.guid() }, m_Name: name, m_DefaultRefNameVersion: 1,
            m_RefNameGeneratedByDisplayName: name, m_DefaultReferenceName: name.replace(/[^A-Za-z0-9]+/g, '_'),
            m_OverrideReferenceName: ref, m_GeneratePropertyBlock: true, m_UseCustomSlotLabel: false, m_CustomSlotLabel: '',
            m_DismissedVersion: 0, m_Precision: 0, overrideHLSLDeclaration: false, hlslDeclarationOverride: 0, m_Hidden: false,
            m_Value: value, ...extra,
        });
        this.properties.push(prop);
        const out = this.slot(outKind, 0, name, true, 3);
        return { node: this.node('PropertyNode', 'Property', at, [out], { m_Property: { m_Id: prop } }), slot: 0 };
    }
    float(name: string, ref: string, value: number, at: [number, number], range?: [number, number]): Port {
        return this.property(SG + 'Internal.Vector1ShaderProperty', 1, name, ref, value,
            { m_FloatType: range ? 1 : 0, m_RangeValues: { x: range?.[0] ?? 0, y: range?.[1] ?? 1 } }, 'float', at);
    }
    vector(name: string, ref: string, value: [number, number, number, number], at: [number, number]): Port {
        const [x, y, z, w] = value;
        return this.property(SG + 'Internal.Vector4ShaderProperty', 1, name, ref, { x, y, z, w }, {}, 'vec4', at);
    }
    color(name: string, ref: string, value: [number, number, number, number], at: [number, number]): Port {
        const [r, g, b, a] = value;
        return this.property(SG + 'Internal.ColorShaderProperty', 3, name, ref, { r, g, b, a }, { isMainColor: false, m_ColorMode: 0 }, 'vec4', at);
    }
    /** defaultType: 0 white, 1 black, 2 grey, 3 normal map. */
    texture(name: string, ref: string, defaultType: number, at: [number, number], main = false): Port {
        return this.property(SG + 'Internal.Texture2DShaderProperty', 0, name, ref,
            { m_SerializedTexture: '{"texture":{"instanceID":0}}', m_Guid: '' },
            { isMainTexture: main, useTilingAndOffset: false, m_Modifiable: true, m_DefaultType: defaultType }, 'tex', at);
    }
    diffusionProfile(name: string, at: [number, number]): Port {
        return this.property('UnityEditor.Rendering.HighDefinition.DiffusionProfileShaderProperty', 1, name, '', { instanceID: 0 }, {}, 'float', at);
    }

    // ---- inputs ----

    /** channel: the mesh's uv set, 0 = the first. */
    uv(at: [number, number], channel = 0): Port {
        const out = this.slot('vec4', 0, 'Out', true, 3);
        return { node: this.node('UVNode', 'UV', at, [out], { m_OutputChannel: channel }), slot: 0 };
    }
    vertexColor(at: [number, number]): Port {
        const out = this.slot('vec4', 0, 'Out', true, 3);
        return { node: this.node('VertexColorNode', 'Vertex Color', at, [out]), slot: 0 };
    }
    /** space: 0 object, 2 world, 3 tangent. */
    position(space: number, at: [number, number]): Port {
        const out = this.slot('vec3', 0, 'Out', true, 3);
        return { node: this.node('PositionNode', 'Position', at, [out], { m_Space: space, m_PositionSource: 0 }, 1), slot: 0 };
    }
    normal(space: number, at: [number, number]): Port {
        const out = this.slot('vec3', 0, 'Out', true, 3);
        return { node: this.node('NormalVectorNode', 'Normal Vector', at, [out], { m_Space: space }), slot: 0 };
    }
    /** The Tangent / Bitangent Vector node (space: 0 object, 2 world, 3 tangent). */
    tangent(space: number, at: [number, number], bitangent = false): Port {
        const out = this.slot('vec3', 0, 'Out', true, 3);
        return { node: this.node(bitangent ? 'BitangentVectorNode' : 'TangentVectorNode', bitangent ? 'Bitangent Vector' : 'Tangent Vector', at, [out], { m_Space: space }), slot: 0 };
    }
    viewDirection(space: number, at: [number, number]): Port {
        const out = this.slot('vec3', 0, 'Out', true, 3);
        return { node: this.node('ViewDirectionNode', 'View Direction', at, [out], { m_Space: space }, 1), slot: 0 };
    }
    /** The Is Front Face node (fragment stage): true on a triangle's front face. */
    isFrontFace(at: [number, number]): Port {
        const out = this.slot('bool', 0, 'Out', true, 2);
        return { node: this.node('IsFrontFaceNode', 'Is Front Face', at, [out]), slot: 0 };
    }
    /** The Time node's Time output: the render pipeline's time, last frame's in HDRP's motion vector pass. */
    time(at: [number, number]): Port {
        const slots = ['Time', 'Sine Time', 'Cosine Time', 'Delta Time', 'Smooth Delta'].map((n, i) => this.slot('float', i, n, true, 3));
        return { node: this.node('TimeNode', 'Time', at, slots), slot: 0 };
    }

    /** An inline HLSL function; returns its output ports by name. stage: 1 vertex, 2 fragment, 3 both. */
    customFunction(name: string, inputs: [string, SlotKind, Port][], outputs: [string, SlotKind][], body: string, at: [number, number], stage = 3): Record<string, Port> {
        const ins = inputs.map(([n, kind], i) => this.slot(kind, i + 1, n, false, stage));
        const base = inputs.length + 1;
        const outs = outputs.map(([n, kind], i) => this.slot(kind, base + i, n, true, stage));
        const node = this.node('CustomFunctionNode', `${name} (Custom Function)`, at, [...ins, ...outs], {
            synonyms: ['code', 'HLSL'], m_SourceType: 1, m_FunctionName: name, m_FunctionSource: '',
            m_FunctionSourceUsePragmas: true, m_FunctionBody: body,
        }, 1);
        inputs.forEach(([, , from], i) => this.connect(from, { node, slot: i + 1 }));
        return Object.fromEntries(outputs.map(([n], i) => [n, { node, slot: base + i }]));
    }

    connect(from: Port, to: Port) {
        this.edges.push({ m_OutputSlot: { m_Node: { m_Id: from.node }, m_SlotId: from.slot }, m_InputSlot: { m_Node: { m_Id: to.node }, m_SlotId: to.slot } });
    }

    // ---- the HDRP Lit target's blocks ----

    private block(descriptor: string, slotType: string, display: string, extra: J): Port {
        const vertex = descriptor.startsWith('VertexDescription.');
        const out = descriptor.split('.')[1]!;
        const s = this.add(0, slotType.includes('.') ? slotType : SG + slotType, {
            m_Id: 0, m_DisplayName: display, m_SlotType: 0, m_Hidden: false, m_ShaderOutputName: out,
            m_StageCapability: vertex ? 1 : 2, ...extra,
        });
        const id = this.add(0, SG + 'BlockNode', {
            m_Group: { m_Id: '' }, m_Name: descriptor,
            m_DrawState: { m_Expanded: true, m_Position: { serializedVersion: '2', x: 0, y: 0, width: 0, height: 0 } },
            m_Slots: [{ m_Id: s }], synonyms: [], m_Precision: 0, m_PreviewExpanded: true, m_DismissedVersion: 0,
            m_PreviewMode: 0, m_CustomColors: { m_SerializableColors: [] }, m_SerializedDescriptor: descriptor,
        });
        (vertex ? this.vertex : this.fragment).push(id);
        this.nodes.push(id);   // a block is a node of the graph too
        return { node: id, slot: 0 };
    }
    private vecBlock(descriptor: string, type: string, display: string, value: J, extra: J = {}): Port {
        return this.block(descriptor, type, display, { m_Value: value, m_DefaultValue: { x: 0, y: 0, z: 0 }, m_Labels: [], ...extra });
    }
    private floatBlock(descriptor: string, display: string, value: number): Port {
        return this.block(descriptor, 'Vector1MaterialSlot', display, { m_Value: value, m_DefaultValue: value, m_Labels: [] });
    }

    /** The HDRP Lit target with its blocks; returns them by output name (Position, BaseColor, NormalTS, ...). */
    hdLit(o: HdLitOptions): Record<string, Port> {
        const zero = { x: 0, y: 0, z: 0 };
        const b: Record<string, Port> = {
            Position: this.vecBlock('VertexDescription.Position', 'PositionMaterialSlot', 'Position', zero, { m_Space: 0 }),
            Normal: this.vecBlock('VertexDescription.Normal', 'NormalMaterialSlot', 'Normal', zero, { m_Space: 0 }),
            Tangent: this.vecBlock('VertexDescription.Tangent', 'TangentMaterialSlot', 'Tangent', zero, { m_Space: 0 }),
            BaseColor: this.vecBlock('SurfaceDescription.BaseColor', 'ColorRGBMaterialSlot', 'Base Color', { x: 0.5, y: 0.5, z: 0.5 },
                { m_ColorMode: 0, m_DefaultColor: { r: 0.5, g: 0.5, b: 0.5, a: 1 } }),
            NormalTS: this.vecBlock('SurfaceDescription.NormalTS', 'NormalMaterialSlot', 'Normal (Tangent Space)', zero, { m_Labels: ['X', 'Y', 'Z'], m_Space: 3 }),
            Metallic: this.floatBlock('SurfaceDescription.Metallic', 'Metallic', 0),
            Smoothness: this.floatBlock('SurfaceDescription.Smoothness', 'Smoothness', 0.5),
            Occlusion: this.floatBlock('SurfaceDescription.Occlusion', 'Ambient Occlusion', 1),
            Emission: this.vecBlock('SurfaceDescription.Emission', 'ColorRGBMaterialSlot', 'Emission', zero,
                { m_ColorMode: 1, m_DefaultColor: { r: 0, g: 0, b: 0, a: 1 } }),
            Alpha: this.floatBlock('SurfaceDescription.Alpha', 'Alpha', 1),
        };
        if (o.specularOcclusion) b.SpecularOcclusion = this.floatBlock('SurfaceDescription.SpecularOcclusion', 'Specular Occlusion', 1);
        if (o.alphaTest) b.AlphaClipThreshold = this.floatBlock('SurfaceDescription.AlphaClipThreshold', 'Alpha Clip Threshold', 0.5);
        if (o.materialType === 4) b.Specular = this.vecBlock('SurfaceDescription.Specular', 'ColorRGBMaterialSlot', 'Specular Color',
            { x: 0.04, y: 0.04, z: 0.04 }, { m_ColorMode: 0, m_DefaultColor: { r: 0.04, g: 0.04, b: 0.04, a: 1 } });
        if (o.materialType === 5) {
            b.Thickness = this.floatBlock('SurfaceDescription.Thickness', 'Thickness', 1);
            b.TransmissionMask = this.floatBlock('SurfaceDescription.TransmissionMask', 'Transmission Mask', 1);
            b.DiffusionProfileHash = this.block('SurfaceDescription.DiffusionProfileHash', 'UnityEditor.Rendering.HighDefinition.DiffusionProfileInputMaterialSlot',
                'Diffusion Profile', { m_Value: 0, m_DefaultValue: 0, m_Labels: [], m_DiffusionProfile: { selectedEntry: 0, popupEntries: [] },
                    m_SerializedDiffusionProfile: '{\n    "diffusionProfileAsset": {\n        "instanceID": 0\n    }\n}', m_Version: 1 });
        }
        this.target = o;
        return b;
    }
    private target: HdLitOptions | null = null;

    /** The file's text. */
    toString(): string {
        const o = this.target;
        if (!o) throw Error('No target: call hdLit() first');
        const sub = this.add(0, HD + 'HDLitSubTarget', {});
        const datas = [
            this.add(0, HD + 'HDLitData', { m_RayTracing: false, m_MaterialType: o.materialType, m_MaterialTypeMask: { 0: 2, 4: 16, 5: 32 }[o.materialType],
                m_RefractionModel: 0, m_SSSTransmission: true, m_EnergyConservingSpecular: true, m_ClearCoat: false }),
            this.add(0, HD + 'BuiltinData', { m_Distortion: false, m_DistortionMode: 0, m_DistortionDepthTest: true, m_AddPrecomputedVelocity: false,
                m_TransparentWritesMotionVec: false, m_DepthOffset: false, m_ConservativeDepthOffset: false, m_TransparencyFog: true,
                m_AlphaTestShadow: false, m_BackThenFrontRendering: false, m_TransparentDepthPrepass: false, m_TransparentDepthPostpass: false,
                m_TransparentPerPixelSorting: false, m_SupportLodCrossFade: true }),
            this.add(0, HD + 'LightingData', { m_NormalDropOffSpace: 0, m_BlendPreserveSpecular: true, m_ReceiveDecals: true, m_ReceiveSSR: true,
                m_ReceiveSSRTransparent: false, m_SpecularAA: false, m_SpecularOcclusionMode: o.specularOcclusion ? 3 : 1, m_OverrideBakedGI: false }),
            this.add(0, HD + 'SystemData', { m_MaterialNeedsUpdateHash: 0, m_SurfaceType: 0, m_RenderingPass: 1, m_BlendMode: 0, m_ZTest: 4,
                m_ZWrite: false, m_TransparentCullMode: 2, m_OpaqueCullMode: 2, m_SortPriority: 0, m_AlphaTest: o.alphaTest,
                m_ExcludeFromTUAndAA: false, m_TransparentDepthPrepass: false, m_TransparentDepthPostpass: false, m_SupportLodCrossFade: true,
                m_DoubleSidedMode: o.doubleSided, m_DOTSInstancing: false, m_CustomVelocity: false, m_Tessellation: false, m_TessellationMode: 0,
                m_TessellationFactorMinDistance: 20, m_TessellationFactorMaxDistance: 50, m_TessellationFactorTriangleSize: 100,
                m_TessellationShapeFactor: 0.75, m_TessellationBackFaceCullEpsilon: -0.25, m_TessellationMaxDisplacement: 0.01,
                m_DebugSymbols: false, m_Version: 2, inspectorFoldoutMask: 9 }),
        ];
        const target = this.add(0, HD + 'HDTarget', { m_ActiveSubTarget: { m_Id: sub }, m_Datas: datas.map(m_Id => ({ m_Id })),
            m_CustomEditorGUI: '', m_SupportVFX: false, m_SupportLineRendering: false });
        const category = this.add(0, SG + 'CategoryData', { m_Name: '', m_ChildObjectList: this.properties.map(m_Id => ({ m_Id })) });
        const ids = (xs: string[]) => xs.map(m_Id => ({ m_Id }));
        const graph = {
            m_SGVersion: 3, m_Type: SG + 'GraphData', m_ObjectId: createHash('md5').update(`${this.seed}:graph`).digest('hex'),
            m_Properties: ids(this.properties), m_Keywords: [], m_Dropdowns: [], m_CategoryData: [{ m_Id: category }],
            m_Nodes: ids(this.nodes), m_GroupDatas: [], m_StickyNoteDatas: [], m_Edges: this.edges,
            m_VertexContext: { m_Position: { x: 600, y: -400 }, m_Blocks: ids(this.vertex) },
            m_FragmentContext: { m_Position: { x: 600, y: 0 }, m_Blocks: ids(this.fragment) },
            m_PreviewData: { serializedMesh: { m_SerializedMesh: '{"mesh":{"instanceID":0}}', m_Guid: '' }, preventRotation: false },
            m_Path: this.path, m_GraphPrecision: 1, m_PreviewMode: 2, m_OutputNode: { m_Id: '' }, m_SubDatas: [],
            m_ActiveTargets: [{ m_Id: target }],
        };
        return [graph, ...this.objects].map(x => JSON.stringify(x, null, 4)).join('\n\n') + '\n';
    }
}
