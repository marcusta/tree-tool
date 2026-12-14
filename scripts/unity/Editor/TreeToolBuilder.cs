// Tree Tool for Unity 6 HDRP: turns a tree-tool export (Assets/TreeTool/Trees/<name>/<name>.tree.json beside its
// .fbx) into a tree you can place. Tools > Tree Tool > Build trees, for every tree in the project:
//  - packs the mask maps from textures/source~ (leaves: AO, smoothness, translucency; bark: AO, smoothness, height);
//  - sets the texture imports (the leaf atlas keeps its alpha coverage in every mip level, so the crown does not thin
//    out with distance) and the model import (no materials, normals as written, Mikk tangents);
//  - makes <name>_Bark and <name>_Leaves (Tree Tool shader graphs; plain HDRP Lit, so nothing to register in a
//    volume: HDRP's leaf transmission blew out to cream against the sun and needed a profile in every scene's list);
//  - saves <name>.prefab: an LOD group (cross-fade) over LOD0..n with no shadows of their own, and <name>_Shadow, a
//    sparse crown drawn into the shadow maps only, the same at every distance.
// Tools > Tree Tool > Place trees in view / Remove placed trees: a look at them in the scene.
// Tools > Tree Tool > Export package writes TreeToolExports/TreeTool.unitypackage (without the build files).
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Rendering.HighDefinition;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.HighDefinition;

namespace TreeTool.EditorTools
{
    // sheen: the share of the shader's own smoothness and specular (-1 = not given: all of it)
    // backFaceView: the leaf shader's Back Face View, 0..1 (-1 = not given: off)
    // crownShade: the leaf shader's Crown Shade, 0..1 (-1 = not given: the shader's own)
    [Serializable] class LeafFiles { public string albedo, normal, rough, ao, trans; public float[] tint; public float sheen = -1; public float backFaceView = -1; public float crownShade = -1; public float underLift, safeView, worldFaceView; public float skyReflection = -1; public bool oneNormal; }
    // New exports flag explicit zeros for relief and parallax. Older files use zero for an absent value.
    [Serializable] class BarkLook { public bool overrideRelief; public float[] tint; public float normalScale, parallax, ao, stemOcclusion, crownShade, crownBaseM; public float skyReflection = -1; }
    // the stem's lower part and the wood above it in tiling barks of their own; tiling: the bark shader's Lower and Upper Tiling (null or short = none)
    [Serializable] class TilingBarkFiles { public string albedo, normal, rough, ao, height; public float[] tiling; }
    [Serializable] class BarkFiles { public string albedo, normal, rough, ao, height; public BarkLook look; public TilingBarkFiles lower, upper; }
    [Serializable] class TreeConfig
    {
        public string name, fbx;
        public float heightM, trunkRadiusM;
        public float[] lodEndM;
        public LeafFiles leaves;
        public BarkFiles bark;
    }

    public static class TreeToolBuilder
    {
        const string Root = "Assets/TreeTool";
        const float FovDeg = 60f;

        static IEnumerable<string> Configs() =>
            AssetDatabase.FindAssets("t:TextAsset", new[] { Root }).Select(AssetDatabase.GUIDToAssetPath).Where(p => p.EndsWith(".tree.json"));

        [MenuItem("Tools/Tree Tool/Build trees")]
        public static void BuildAll()
        {
            var built = new List<string>();
            foreach (var config in Configs()) built.Add(Build(config));
            AssetDatabase.SaveAssets();
            Debug.Log($"[TreeTool] built {built.Count}: {string.Join(", ", built)}");
        }

        [MenuItem("Tools/Tree Tool/Export package")]
        public static void ExportPackage()
        {
            var assets = AssetDatabase.FindAssets("", new[] { Root }).Select(AssetDatabase.GUIDToAssetPath)
                .Where(p => !AssetDatabase.IsValidFolder(p) && !p.EndsWith(".tree.json")).Distinct().ToArray();
            Directory.CreateDirectory("TreeToolExports");
            var file = Path.GetFullPath("TreeToolExports/TreeTool.unitypackage");
            AssetDatabase.ExportPackage(assets, file, ExportPackageOptions.Default);
            Debug.Log($"[TreeTool] exported {assets.Length} assets to {file}");
        }

        const string PreviewName = "TreeTool preview";

        /// <summary>Every built tree on the ground at the Scene view's pivot, side by side (undoable; nothing saved).</summary>
        [MenuItem("Tools/Tree Tool/Place trees in view")]
        public static void PlaceInView()
        {
            var view = SceneView.lastActiveSceneView;
            if (view == null) { Debug.LogWarning("[TreeTool] no Scene view"); return; }
            var prefabs = AssetDatabase.FindAssets("t:Prefab", new[] { Root + "/Trees" }).Select(AssetDatabase.GUIDToAssetPath).ToArray();
            var right = view.camera.transform.right;
            right.y = 0f;
            right = right.sqrMagnitude > 0f ? right.normalized : Vector3.right;
            var placed = new List<GameObject>();
            for (var i = 0; i < prefabs.Length; i++)
            {
                var at = view.pivot + right * (i - (prefabs.Length - 1) * 0.5f) * 16f;
                if (Physics.Raycast(at + Vector3.up * 1000f, Vector3.down, out var hit, 3000f)) at = hit.point;
                var go = (GameObject)PrefabUtility.InstantiatePrefab(AssetDatabase.LoadAssetAtPath<GameObject>(prefabs[i]));
                go.name = $"{PreviewName} {go.name}";
                go.transform.position = at;
                Undo.RegisterCreatedObjectUndo(go, "Place Tree Tool trees");
                placed.Add(go);
            }
            Selection.objects = placed.ToArray();
            Debug.Log($"[TreeTool] placed {placed.Count}: {string.Join(", ", placed.Select(g => $"{g.name} at {g.transform.position}"))}");
        }

        [MenuItem("Tools/Tree Tool/Remove placed trees")]
        public static void RemovePlaced()
        {
            var gone = 0;
            foreach (var go in UnityEngine.Object.FindObjectsByType<GameObject>(FindObjectsInactive.Include, FindObjectsSortMode.None))
                if (go != null && go.transform.parent == null && go.name.StartsWith(PreviewName)) { Undo.DestroyObjectImmediate(go); gone++; }
            Debug.Log($"[TreeTool] removed {gone}");
        }

        static string Build(string configPath)
        {
            var dir = Path.GetDirectoryName(configPath).Replace('\\', '/');
            var cfg = JsonUtility.FromJson<TreeConfig>(File.ReadAllText(configPath));
            string At(string rel) => string.IsNullOrEmpty(rel) ? null : dir + "/" + rel;

            // textures
            Texture(At(cfg.leaves.albedo), srgb: true, normal: false, clamp: true, coverage: true);
            Texture(At(cfg.leaves.normal), srgb: false, normal: true, clamp: true, coverage: false);
            Texture(At(cfg.bark.albedo), srgb: true, normal: false, clamp: false, coverage: false);
            Texture(At(cfg.bark.normal), srgb: false, normal: true, clamp: false, coverage: false);
            var leafMask = PackMask($"{dir}/textures/{cfg.name}_leaves_mask.png", At(cfg.leaves.ao), At(cfg.leaves.rough), At(cfg.leaves.trans), 0f, clamp: true);
            var barkMask = PackMask($"{dir}/textures/{cfg.name}_bark_mask.png", At(cfg.bark.ao), At(cfg.bark.rough), At(cfg.bark.height), 0.5f, clamp: false);

            // materials
            var leaves = Material($"{dir}/{cfg.name}_Leaves.mat", $"{Root}/Shaders/TreeToolLeaves.shadergraph");
            leaves.SetTexture("_BaseColorMap", Load<Texture2D>(At(cfg.leaves.albedo)));
            leaves.SetTexture("_NormalMap", Load<Texture2D>(At(cfg.leaves.normal)));
            leaves.SetTexture("_MaskMap", leafMask);
            leaves.SetFloat("_TreeHeight", cfg.heightM);
            // a species that states no tint shows its atlas as it is (white), whatever the shader or an older material holds
            leaves.SetColor("_Tint", cfg.leaves.tint != null && cfg.leaves.tint.Length == 3 ? new Color(cfg.leaves.tint[0], cfg.leaves.tint[1], cfg.leaves.tint[2], 1f) : Color.white);
            {
                float k = cfg.leaves.sheen >= 0 ? cfg.leaves.sheen : 1f;
                foreach (var p in new[] { "_SmoothnessScale", "_Specular" })
                {
                    int i = leaves.shader.FindPropertyIndex(p);
                    if (i >= 0) leaves.SetFloat(p, k * leaves.shader.GetPropertyDefaultFloatValue(i));
                }
            }
            {
                int i = leaves.shader.FindPropertyIndex("_CrownShade");
                if (i >= 0) leaves.SetFloat("_CrownShade", cfg.leaves.crownShade >= 0 ? Mathf.Clamp01(cfg.leaves.crownShade) : leaves.shader.GetPropertyDefaultFloatValue(i));
            }
            if (leaves.HasProperty("_BackFaceView")) leaves.SetFloat("_BackFaceView", cfg.leaves.backFaceView >= 0 ? Mathf.Clamp01(cfg.leaves.backFaceView) : 0f);
            // underLift, safeView: the leaf shader's Under Lift and Safe View (0 or absent = off)
            if (leaves.HasProperty("_UnderLift")) leaves.SetFloat("_UnderLift", Mathf.Clamp01(cfg.leaves.underLift));
            if (leaves.HasProperty("_SafeView")) leaves.SetFloat("_SafeView", Mathf.Clamp(cfg.leaves.safeView, 0f, 0.9f));
            // worldFaceView: the leaf shader's World Face View (0 or absent = off, over 0.5 = on)
            if (leaves.HasProperty("_WorldFaceView")) leaves.SetFloat("_WorldFaceView", Mathf.Clamp01(cfg.leaves.worldFaceView));
            // skyReflection: the leaf shader's Sky Reflection, the share of the sky's glancing reflection kept (absent = 1, HDRP's own)
            if (leaves.HasProperty("_SkyReflection")) leaves.SetFloat("_SkyReflection", cfg.leaves.skyReflection >= 0 ? Mathf.Clamp01(cfg.leaves.skyReflection) : 1f);
            // oneNormal: a card's back keeps its front's normal (Double Sided Normal Mode None); else the template's own, Flip
            if (cfg.leaves.oneNormal)
            {
                leaves.SetFloat("_DoubleSidedNormalMode", 2f);
                leaves.SetVector("_DoubleSidedConstants", new Vector4(1f, 1f, 1f, 0f));
            }
            var bark = Material($"{dir}/{cfg.name}_Bark.mat", $"{Root}/Shaders/TreeToolBark.shadergraph");
            bark.SetTexture("_BaseColorMap", Load<Texture2D>(At(cfg.bark.albedo)));
            bark.SetTexture("_NormalMap", Load<Texture2D>(At(cfg.bark.normal)));
            bark.SetTexture("_MaskMap", barkMask);
            bark.SetFloat("_TreeHeight", cfg.heightM);
            var look = cfg.bark.look;
            bark.SetFloat("_StemOcclusion", look == null ? 0f : Mathf.Clamp01(look.stemOcclusion));
            // crownShade, crownBaseM: the bark shader's Crown Shade from the lowest leaf up (0 or absent = off)
            if (bark.HasProperty("_CrownShade")) bark.SetFloat("_CrownShade", look == null ? 0f : Mathf.Clamp01(look.crownShade));
            if (bark.HasProperty("_CrownBase")) bark.SetFloat("_CrownBase", look == null ? 0f : look.crownBaseM);
            // likewise the bark: no tint stated, the bark picture as it is
            bark.SetColor("_Tint", look != null && look.tint != null && look.tint.Length == 3 ? new Color(look.tint[0], look.tint[1], look.tint[2], 1f) : Color.white);
            // skyReflection: the bark shader's Sky Reflection, the share of the sky's glancing reflection kept (absent = 1, HDRP's own)
            if (bark.HasProperty("_SkyReflection")) bark.SetFloat("_SkyReflection", look != null && look.skyReflection >= 0 ? Mathf.Clamp01(look.skyReflection) : 1f);
            if (look != null)
            {
                if (look.overrideRelief || look.normalScale > 0) bark.SetFloat("_NormalScale", look.normalScale);
                if (look.overrideRelief || look.parallax > 0) bark.SetFloat("_Parallax", look.parallax);
                if (look.ao > 0) bark.SetFloat("_AOStrength", look.ao);
            }
            if (string.IsNullOrEmpty(cfg.bark.height)) bark.SetFloat("_Parallax", 0f);
            // the stem's lower part and the wood above it in tiling barks of their own (absent = off: the trunk picture)
            foreach (var (files, name) in new[] { (cfg.bark.lower, "Lower"), (cfg.bark.upper, "Upper") })
            {
                var has = files != null && !string.IsNullOrEmpty(files.albedo) && files.tiling != null && files.tiling.Length == 4;
                if (bark.HasProperty($"_{name}Tiling")) bark.SetVector($"_{name}Tiling", has ? new Vector4(files.tiling[0], files.tiling[1], files.tiling[2], files.tiling[3]) : Vector4.zero);
                if (has)
                {
                    Texture(At(files.albedo), srgb: true, normal: false, clamp: false, coverage: false);
                    Texture(At(files.normal), srgb: false, normal: true, clamp: false, coverage: false);
                    bark.SetTexture($"_{name}ColorMap", Load<Texture2D>(At(files.albedo)));
                    bark.SetTexture($"_{name}NormalMap", Load<Texture2D>(At(files.normal)));
                    bark.SetTexture($"_{name}MaskMap", PackMask($"{dir}/textures/{cfg.name}_bark_{name.ToLowerInvariant()}_mask.png", At(files.ao), At(files.rough), At(files.height), 0.5f, clamp: false));
                }
                else foreach (var map in new[] { "ColorMap", "NormalMap", "MaskMap" }) if (bark.HasProperty($"_{name}{map}")) bark.SetTexture($"_{name}{map}", null);
            }
            foreach (var m in new[] { leaves, bark })
            {
                m.enableInstancing = true;
                HDShaderUtils.ResetMaterialKeywords(m);
                EditorUtility.SetDirty(m);
            }

            // model and prefab
            var fbx = At(cfg.fbx);
            var mi = (ModelImporter)AssetImporter.GetAtPath(fbx);
            mi.materialImportMode = ModelImporterMaterialImportMode.None;
            mi.importCameras = false;
            mi.importLights = false;
            mi.importAnimation = false;
            mi.animationType = ModelImporterAnimationType.None;
            mi.importBlendShapes = false;
            mi.importNormals = ModelImporterNormals.Import;
            mi.importTangents = ModelImporterTangents.CalculateMikk;
            mi.useFileScale = true;
            mi.globalScale = 1f;
            mi.isReadable = false;
            mi.meshCompression = ModelImporterMeshCompression.Off;
            mi.generateSecondaryUV = false;
            mi.addCollider = false;
            mi.SaveAndReimport();
            // the imports above can reload the new materials: the prefab takes them as they are on disk now
            AssetDatabase.SaveAssets();
            var mats = new[] { Load<Material>(AssetDatabase.GetAssetPath(bark)), Load<Material>(AssetDatabase.GetAssetPath(leaves)) };
            var prefabPath = $"{dir}/{cfg.name}.prefab";
            SavePrefab(cfg, AssetDatabase.LoadAssetAtPath<GameObject>(fbx), mats, prefabPath);
            return prefabPath;
        }

        static void SavePrefab(TreeConfig cfg, GameObject model, Material[] materials, string path)
        {
            var scene = EditorSceneManager.NewPreviewScene();
            try
            {
                var go = (GameObject)PrefabUtility.InstantiatePrefab(model, scene);
                PrefabUtility.UnpackPrefabInstance(go, PrefabUnpackMode.Completely, InteractionMode.AutomatedAction);
                go.name = cfg.name;
                var levels = cfg.lodEndM.Select(_ => new List<Renderer>()).ToArray();
                foreach (var r in go.GetComponentsInChildren<MeshRenderer>(true))
                {
                    r.sharedMaterials = materials;
                    var n = r.gameObject.name;
                    if (n.EndsWith("_Shadow"))
                    {
                        r.shadowCastingMode = ShadowCastingMode.ShadowsOnly;
                        r.motionVectorGenerationMode = MotionVectorGenerationMode.Camera;
                        continue;
                    }
                    var k = int.Parse(n.Substring(n.LastIndexOf("_LOD", StringComparison.Ordinal) + 4));
                    r.shadowCastingMode = ShadowCastingMode.Off;
                    // moving leaves write their own motion vectors near the camera (TAA, motion blur)
                    r.motionVectorGenerationMode = k <= 1 ? MotionVectorGenerationMode.Object : MotionVectorGenerationMode.Camera;
                    if (k < levels.Length) levels[k].Add(r);
                }
                var group = go.GetComponent<LODGroup>() ?? go.AddComponent<LODGroup>();
                group.RecalculateBounds();
                var tan = Mathf.Tan(FovDeg * 0.5f * Mathf.Deg2Rad);
                group.SetLODs(levels.Select((rs, i) => new LOD(Mathf.Clamp(group.size / (2f * cfg.lodEndM[i] * tan), 0.001f, 0.99f), rs.ToArray())
                    { fadeTransitionWidth = 0.2f }).ToArray());
                group.fadeMode = LODFadeMode.CrossFade;
                group.animateCrossFading = true;
                var trunk = go.AddComponent<CapsuleCollider>();
                trunk.radius = cfg.trunkRadiusM;
                trunk.height = Mathf.Max(cfg.heightM * 0.3f, trunk.radius * 2f);
                trunk.center = new Vector3(0f, trunk.height * 0.5f, 0f);
                PrefabUtility.SaveAsPrefabAsset(go, path);
            }
            finally { EditorSceneManager.ClosePreviewScene(scene); }
        }

        // ---- textures ----

        static T Load<T>(string path) where T : UnityEngine.Object => path == null ? null : AssetDatabase.LoadAssetAtPath<T>(path);

        static void Texture(string path, bool srgb, bool normal, bool clamp, bool coverage)
        {
            if (path == null) return;
            var ti = (TextureImporter)AssetImporter.GetAtPath(path);
            if (ti == null) throw new Exception($"[TreeTool] no texture at {path}");
            ti.textureType = normal ? TextureImporterType.NormalMap : TextureImporterType.Default;
            ti.sRGBTexture = srgb;
            ti.wrapMode = clamp ? TextureWrapMode.Clamp : TextureWrapMode.Repeat;
            ti.mipmapEnabled = true;
            ti.anisoLevel = clamp ? 4 : 8;
            ti.alphaSource = coverage ? TextureImporterAlphaSource.FromInput : TextureImporterAlphaSource.None;
            ti.alphaIsTransparency = coverage;
            ti.mipMapsPreserveCoverage = coverage;
            ti.alphaTestReferenceValue = 0.4f;
            ti.maxTextureSize = 2048;
            ti.textureCompression = TextureImporterCompression.CompressedHQ;
            ti.SaveAndReimport();
        }

        /// <summary>R = ao (white when none), G = 1 - roughness, B = the third map (bDefault when none), A = 1.</summary>
        static Texture2D PackMask(string outPath, string aoPath, string roughPath, string bPath, float bDefault, bool clamp)
        {
            var rough = Read(roughPath) ?? throw new Exception($"[TreeTool] no roughness map {roughPath}");
            int w = rough.width, h = rough.height;
            var g = rough.GetPixels32();
            var r = Pixels(Read(aoPath), w, h);
            var b = Pixels(Read(bPath), w, h);
            var px = new Color32[w * h];
            var bByte = (byte)Mathf.RoundToInt(bDefault * 255f);
            for (var i = 0; i < px.Length; i++)
                px[i] = new Color32(r != null ? r[i].r : (byte)255, (byte)(255 - g[i].r), b != null ? b[i].r : bByte, 255);
            var tex = new Texture2D(w, h, TextureFormat.RGBA32, false, true);
            tex.SetPixels32(px);
            File.WriteAllBytes(outPath, tex.EncodeToPNG());
            UnityEngine.Object.DestroyImmediate(tex);
            AssetDatabase.ImportAsset(outPath, ImportAssetOptions.ForceUpdate);
            Texture(outPath, srgb: false, normal: false, clamp: clamp, coverage: false);
            return AssetDatabase.LoadAssetAtPath<Texture2D>(outPath);
        }

        /// <summary>A picture from disk (source~ is not an asset), its bytes as they are.</summary>
        static Texture2D Read(string path)
        {
            if (path == null || !File.Exists(path)) return null;
            var t = new Texture2D(2, 2, TextureFormat.RGBA32, false, true);
            t.LoadImage(File.ReadAllBytes(path), false);
            return t;
        }

        static Color32[] Pixels(Texture2D t, int w, int h)
        {
            if (t == null) return null;
            if (t.width == w && t.height == h) return t.GetPixels32();
            var rt = RenderTexture.GetTemporary(w, h, 0, RenderTextureFormat.ARGB32, RenderTextureReadWrite.Linear);
            Graphics.Blit(t, rt);
            var prev = RenderTexture.active;
            RenderTexture.active = rt;
            var o = new Texture2D(w, h, TextureFormat.RGBA32, false, true);
            o.ReadPixels(new Rect(0, 0, w, h), 0, 0);
            RenderTexture.active = prev;
            RenderTexture.ReleaseTemporary(rt);
            return o.GetPixels32();
        }

        // ---- materials ----

        static Material Material(string path, string shaderPath)
        {
            var shader = AssetDatabase.LoadAssetAtPath<Shader>(shaderPath) ?? throw new Exception($"[TreeTool] no shader {shaderPath}");
            var m = AssetDatabase.LoadAssetAtPath<Material>(path);
            if (m == null)
            {
                m = new Material(shader);
                AssetDatabase.CreateAsset(m, path);
            }
            else if (m.shader != shader) m.shader = shader;
            return m;
        }
    }
}
