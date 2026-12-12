using System.Collections.Generic;
// Tree lab: a scene of its own for judging one tree in fixed, even light (an overcast gradient sky, a weak high sun,
// fixed exposure), so that a course scene is never touched and every round is shot in the same light.
//
//   Tools/Tree Tool/Lab/Build lab scene   (re)writes Assets/TreeToolLab/TreeLab.unity and opens it
//   Tools/Tree Tool/Lab/Apply             places the tree named in Assets/TreeToolLab/lab.json at the origin
//
// lab.json: { "prefab": "Assets/.../x.prefab", "woodOnly": true, "lod": 0 }
//   woodOnly keeps the bark sub-mesh only (sub-mesh 0); lod forces one LOD level (-1 = normal LOD switching).
//   The prefab may be one part of a tree (a branch, a leaf shoot: scripts/lab.ts --only), hanging 3 m above the origin.
//   overlay (scripts/lab.ts writes it): what stands beside the tree for scale, built as "TreeLab scale": a staff in
//   bands, a person 1.80 m tall or a golf ball, lines with labels, and a panel of numbers. It stays in the scene for
//   the Scene view; shots draw it only with showScale.
// Shots are taken with the bridge's camera screenshot; the tree stands at the origin.
using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.HighDefinition;

namespace TreeTool.Lab
{
    public static class TreeLab
    {
        const string Dir = "Assets/TreeToolLab";
        const string ScenePath = Dir + "/TreeLab.unity";
        const string ConfigPath = Dir + "/lab.json";
        const string TreeRoot = "TreeLab tree";
        const string ScaleRoot = "TreeLab scale";

        [System.Serializable] class Shot { public string name; public float[] from; public float[] at; public int width = 1050; public int height = 1330; public float fov = 40f;
            // above 0: no perspective, the picture this many metres from its middle to its top (a metre is as long everywhere)
            public float ortho; }
        [System.Serializable] class Bar { public float[] from, to; public float width; public string color; }
        [System.Serializable] class Label { public float[] at; public string text; public float size; public string anchor; }
        [System.Serializable] class ScaleProp { public string kind; public float[] at; public float size; }
        [System.Serializable] class Panel { public float[] at; public float size; public string title; public string[] keys, values; public float valueOffset; }
        // forward: the way the reader looks (the labels face against it)
        [System.Serializable] class Overlay { public float[] forward; public Bar[] bars; public Label[] labels; public ScaleProp[] props; public Panel panel; }
        [System.Serializable] class Config { public string prefab; public bool woodOnly; public int lod = -1; public string outDir; public Shot[] shots;
            // for finding where a look comes from: the sun and the sky's light scaled for these shots only
            public float sunScale = 1f, skyScale = 1f; public bool sunShadows = true;
            // above 0: each shot also timed over this many frames (wall clock, the GPU waited for each frame)
            public int timeFrames = 0;
            // optional: the .tree.json that Build tree builds (one tree, not every tree in the project)
            public string build;
            // optional, for finding where a look comes from (none set = the tree as built):
            // leafProps: values put on a copy of the placed tree's leaf material (float, or vector when vector has 4)
            // motionVectors: the placed tree's renderers' motion vector mode (Camera, Object, ForceNoMotion)
            // frameOff: HDRP frame settings switched off on the lab camera (FrameSettingsField names, e.g. MotionBlur)
            public Prop[] leafProps; public string motionVectors; public string[] frameOff;
            // empty: no tree placed (the sky and ground alone, to tell the tree's pixels from them)
            public bool empty;
            // near: the lab camera's near plane in metres (close-ups of a twig); hideGround: the ground not drawn in
            // these shots (a camera under a part that hangs in the air looks up through it)
            public float near = 0.1f; public bool hideGround;
            // still: the placed tree drawn without wind (copies of its materials with Wind Strength 0). The wind bends
            // a twig's tip some centimetres whatever the time: a close-up of a fork then shows the mesh as built.
            public bool still;
            // what stands beside the tree for scale, and whether these shots draw it
            public Overlay overlay; public bool showScale; }
        [System.Serializable] class Prop { public string name; public float value; public float[] vector; }

        [System.Serializable] class ShotInfo { public string name; public float[] from, at; public float fov; public int width, height, lod = -1; public float screenHeight; }
        [System.Serializable] class ShotLog { public ShotInfo[] shots; public float lodBias; public float[] lodTransitions; }

        static Vector3 V(float[] a) => new Vector3(a[0], a[1], a[2]);

        /// <summary>Renders every shot in lab.json with a camera of the lab's own (not the Scene view) to outDir/name.png.</summary>
        [MenuItem("Tools/Tree Tool/Lab/Shoot")]
        public static void Shoot()
        {
            var cfg = JsonUtility.FromJson<Config>(File.ReadAllText(ConfigPath));
            Directory.CreateDirectory(cfg.outDir);
            var go = new GameObject("TreeLab camera") { hideFlags = HideFlags.HideAndDontSave };
            var animated = false;
            var sun = GameObject.Find("TreeLab sun")?.GetComponent<Light>();
            var vol = GameObject.Find("TreeLab volume")?.GetComponent<Volume>();
            GradientSky sky = null;
            if (vol != null) vol.sharedProfile.TryGet(out sky);
            var shadows0 = sun != null ? sun.shadows : LightShadows.Soft;
            float sun0 = sun != null ? sun.intensity : 0f, sky0 = sky != null ? sky.multiplier.value : 0f;
            var ground = GameObject.Find("TreeLab ground")?.GetComponent<MeshRenderer>();
            var ground0 = ground != null && ground.enabled;
            var scale = GameObject.Find(ScaleRoot);
            try
            {
                if (scale != null && !cfg.showScale) scale.SetActive(false);
                if (ground != null && cfg.hideGround) ground.enabled = false;
                if (sun != null) { sun.intensity = sun0 * cfg.sunScale; if (!cfg.sunShadows) sun.shadows = LightShadows.None; }
                if (sky != null) sky.multiplier.value = sky0 * cfg.skyScale;
                var cam = go.AddComponent<Camera>();
                var hd = go.AddComponent<HDAdditionalCameraData>();
                hd.antialiasing = HDAdditionalCameraData.AntialiasingMode.SubpixelMorphologicalAntiAliasing;
                if (cfg.frameOff != null && cfg.frameOff.Length > 0)
                {
                    hd.customRenderingSettings = true;
                    foreach (var f in cfg.frameOff)
                    {
                        var field = (FrameSettingsField)System.Enum.Parse(typeof(FrameSettingsField), f);
                        hd.renderingPathCustomFrameSettingsOverrideMask.mask[(uint)field] = true;
                        hd.renderingPathCustomFrameSettings.SetEnabled(field, false);
                    }
                }
                cam.nearClipPlane = cfg.near > 0f ? cfg.near : 0.1f;
                cam.farClipPlane = 2000f;
                var group = GameObject.Find(TreeRoot)?.GetComponentInChildren<LODGroup>();
                var log = new ShotLog { shots = new ShotInfo[cfg.shots.Length], lodBias = QualitySettings.lodBias };
                if (group != null) log.lodTransitions = System.Array.ConvertAll(group.GetLODs(), l => l.screenRelativeTransitionHeight);
                // an animated cross-fade starts from nothing when a still camera jumps to another level, and time does not
                // move between these renders: the new level would stay invisible. Fade by screen height instead.
                animated = group != null && group.animateCrossFading;
                if (animated) group.animateCrossFading = false;
                var k = 0;
                foreach (var s in cfg.shots)
                {
                    // the LOD level the group picks for this camera (Unity's rule: the group's world size over the view's height, times the LOD bias)
                    var info = new ShotInfo { name = s.name, from = s.from, at = s.at, fov = s.fov, width = s.width, height = s.height };
                    if (group != null && group.enabled)
                    {
                        var dist = Vector3.Distance(V(s.from), group.transform.TransformPoint(group.localReferencePoint));
                        var size = group.size * Mathf.Abs(group.transform.lossyScale.y);
                        info.screenHeight = size / (2f * dist * Mathf.Tan(s.fov * 0.5f * Mathf.Deg2Rad)) * QualitySettings.lodBias;
                        var lods = group.GetLODs();
                        info.lod = lods.Length;   // culled
                        for (var i = 0; i < lods.Length; i++) if (info.screenHeight >= lods[i].screenRelativeTransitionHeight) { info.lod = i; break; }
                    }
                    log.shots[k++] = info;
                    var rt = new RenderTexture(s.width, s.height, 24, RenderTextureFormat.ARGB32, RenderTextureReadWrite.sRGB) { antiAliasing = 1 };
                    cam.targetTexture = rt;
                    cam.fieldOfView = s.fov;
                    cam.orthographic = s.ortho > 0f;
                    if (s.ortho > 0f) cam.orthographicSize = s.ortho;
                    go.transform.position = V(s.from);
                    go.transform.LookAt(V(s.at));
                    // the sky and its ambient probe are built over the first frames
                    for (var i = 0; i < 12; i++) cam.Render();
                    var prev = RenderTexture.active;
                    if (cfg.timeFrames > 0)
                    {
                        var px = new Texture2D(1, 1, TextureFormat.RGB24, false);
                        RenderTexture.active = rt;
                        var ms = new List<double>();
                        for (var i = 0; i < cfg.timeFrames; i++)
                        {
                            var sw = System.Diagnostics.Stopwatch.StartNew();
                            cam.Render();
                            px.ReadPixels(new Rect(0, 0, 1, 1), 0, 0);   // waits for the GPU
                            ms.Add(sw.Elapsed.TotalMilliseconds);
                        }
                        Object.DestroyImmediate(px);
                        ms.Sort();
                        Debug.Log($"[TreeLab] time {s.name}: median {ms[ms.Count / 2]:F2} ms, min {ms[0]:F2} ms over {ms.Count} frames");
                    }
                    RenderTexture.active = rt;
                    var tex = new Texture2D(s.width, s.height, TextureFormat.RGB24, false);
                    tex.ReadPixels(new Rect(0, 0, s.width, s.height), 0, 0);
                    tex.Apply();
                    RenderTexture.active = prev;
                    File.WriteAllBytes(Path.Combine(cfg.outDir, s.name + ".png"), tex.EncodeToPNG());
                    Object.DestroyImmediate(tex);
                    cam.targetTexture = null;
                    rt.Release();
                    Object.DestroyImmediate(rt);
                }
                File.WriteAllText(Path.Combine(cfg.outDir, "shots.json"), JsonUtility.ToJson(log, true));
                Debug.Log($"[TreeLab] shot {cfg.shots.Length} to {cfg.outDir}");
            }
            finally
            {
                Object.DestroyImmediate(go);
                if (animated) { var g = GameObject.Find(TreeRoot)?.GetComponentInChildren<LODGroup>(); if (g != null) g.animateCrossFading = true; }
                if (sun != null) { sun.intensity = sun0; sun.shadows = shadows0; }
                if (sky != null) sky.multiplier.value = sky0;
                if (ground != null) ground.enabled = ground0;
                if (scale != null) scale.SetActive(true);
            }
        }

        static Material ScaleMaterial(string color)
        {
            var path = Dir + "/Scale/" + color + ".mat";
            var mat = AssetDatabase.LoadAssetAtPath<Material>(path);
            if (mat == null)
            {
                Directory.CreateDirectory(Dir + "/Scale");
                mat = new Material(Shader.Find("HDRP/Lit"));
                AssetDatabase.CreateAsset(mat, path);
            }
            Color c;
            switch (color)
            {
                case "red": c = new Color(0.72f, 0.07f, 0.05f); break;
                case "white": c = new Color(0.88f, 0.88f, 0.85f); break;
                case "yellow": c = new Color(0.95f, 0.72f, 0.04f); break;
                case "figure": c = new Color(0.20f, 0.27f, 0.42f); break;
                default: c = new Color(0.03f, 0.03f, 0.03f); break;
            }
            mat.SetColor("_BaseColor", c);
            mat.SetFloat("_Smoothness", 0.1f);
            EditorUtility.SetDirty(mat);
            return mat;
        }

        static GameObject Solid(PrimitiveType type, Transform parent, string name, Vector3 at, Quaternion rot, Vector3 size, Material mat)
        {
            var go = GameObject.CreatePrimitive(type);
            go.name = name;
            Object.DestroyImmediate(go.GetComponent<Collider>());
            go.transform.SetParent(parent, false);
            go.transform.SetPositionAndRotation(at, rot);
            go.transform.localScale = size;
            var r = go.GetComponent<MeshRenderer>();
            r.sharedMaterial = mat;
            r.shadowCastingMode = ShadowCastingMode.Off;   // nothing here shades the tree
            return go;
        }

        static void Text(Transform parent, string name, string text, Vector3 at, Quaternion rot, float size, TextAnchor anchor)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            go.transform.SetPositionAndRotation(at, rot);
            var tm = go.AddComponent<TextMesh>();
            var font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
            tm.font = font;
            tm.fontSize = 96;
            tm.characterSize = size * 10f / 96f;   // a line `size` metres high
            tm.anchor = anchor;
            tm.alignment = TextAlignment.Left;
            tm.richText = false;
            tm.color = Color.black;
            tm.text = text;
            var r = go.GetComponent<MeshRenderer>();
            r.sharedMaterial = font.material;
            r.shadowCastingMode = ShadowCastingMode.Off;
        }

        /// <summary>What stands beside the tree for scale, as lab.ts laid it out.</summary>
        static void BuildScale(Overlay o)
        {
            var root = new GameObject(ScaleRoot).transform;
            var forward = V(o.forward).normalized;
            var face = Quaternion.LookRotation(forward, Vector3.up);
            var k = 0;
            foreach (var b in o.bars ?? new Bar[0])
            {
                Vector3 from = V(b.from), to = V(b.to), along = to - from;
                if (along.sqrMagnitude < 1e-12f) continue;
                // a slat: its flat side to the reader
                var rot = Quaternion.LookRotation(along.normalized, Mathf.Abs(Vector3.Dot(along.normalized, forward)) > 0.99f ? Vector3.up : -forward);
                Solid(PrimitiveType.Cube, root, "bar " + k++, (from + to) / 2f, rot, new Vector3(b.width, b.width * 0.3f, along.magnitude), ScaleMaterial(b.color));
            }
            foreach (var p in o.props ?? new ScaleProp[0])
            {
                var at = V(p.at);
                if (p.kind == "ball") { Solid(PrimitiveType.Sphere, root, "golf ball", at, Quaternion.identity, Vector3.one * p.size, ScaleMaterial("white")); continue; }
                // a person: legs, body, arms and head, `size` tall, facing the reader
                var body = new GameObject("person " + p.size.ToString("0.00", System.Globalization.CultureInfo.InvariantCulture) + " m").transform;
                body.SetParent(root, false);
                body.SetPositionAndRotation(at, face);
                var m = ScaleMaterial("figure");
                var u = p.size / 1.8f;
                void Limb(string n, float x, float y, float thick, float tall) =>
                    Solid(PrimitiveType.Capsule, body, n, body.TransformPoint(new Vector3(x, y, 0f) * u), face, new Vector3(thick, tall / 2f, thick) * u, m);
                Limb("leg", -0.10f, 0.44f, 0.15f, 0.90f);
                Limb("leg", 0.10f, 0.44f, 0.15f, 0.90f);
                Limb("body", 0f, 1.16f, 0.34f, 0.66f);
                Limb("arm", -0.24f, 1.08f, 0.10f, 0.70f);
                Limb("arm", 0.24f, 1.08f, 0.10f, 0.70f);
                Solid(PrimitiveType.Sphere, body, "head", body.TransformPoint(new Vector3(0f, 1.68f, 0f) * u), face, Vector3.one * 0.23f * u, m);
            }
            k = 0;
            foreach (var l in o.labels ?? new Label[0])
                Text(root, "label " + k++, l.text, V(l.at), face, l.size, l.anchor == "right" ? TextAnchor.MiddleRight : l.anchor == "center" ? TextAnchor.MiddleCenter : TextAnchor.MiddleLeft);
            var panel = o.panel;
            if (panel != null && panel.at != null && panel.at.Length == 3 && panel.keys != null)
            {
                var at = V(panel.at);
                var right = Vector3.Cross(Vector3.up, forward);
                Text(root, "numbers title", panel.title, at, face, panel.size * 1.15f, TextAnchor.UpperLeft);
                // two columns as two texts: every line of the one beside its line of the other
                var rows = at + Vector3.down * panel.size * 1.8f;
                Text(root, "numbers", string.Join("\n", panel.keys), rows, face, panel.size, TextAnchor.UpperLeft);
                Text(root, "numbers values", string.Join("\n", panel.values), rows + right * panel.valueOffset, face, panel.size, TextAnchor.UpperLeft);
            }
        }

        /// <summary>Imports what changed on disk and builds the one tree named by lab.json's build (its .tree.json) with
        /// the Tree Tool builder: materials and prefab beside it. Other trees in the project are left alone.</summary>
        [MenuItem("Tools/Tree Tool/Lab/Build tree")]
        public static void BuildTree()
        {
            var cfg = JsonUtility.FromJson<Config>(File.ReadAllText(ConfigPath));
            if (string.IsNullOrEmpty(cfg.build)) { Debug.LogError("[TreeLab] lab.json has no build"); return; }
            AssetDatabase.Refresh(ImportAssetOptions.ForceSynchronousImport);
            var type = System.Type.GetType("TreeTool.EditorTools.TreeToolBuilder, Assembly-CSharp-Editor");
            var build = type?.GetMethod("Build", System.Reflection.BindingFlags.Static | System.Reflection.BindingFlags.NonPublic);
            if (build == null) { Debug.LogError("[TreeLab] no TreeToolBuilder.Build"); return; }
            var prefab = (string)build.Invoke(null, new object[] { cfg.build });
            AssetDatabase.SaveAssets();
            Debug.Log($"[TreeLab] built {prefab}");
        }

        /// <summary>Writes outDir/probe.json: the placed tree's world bounds per drawn mesh and sub-mesh
        /// (sub-mesh 0 bark, 1 leaves), for placing cameras. The meshes need not be readable.</summary>
        [MenuItem("Tools/Tree Tool/Lab/Probe")]
        public static void ProbeTree()
        {
            var cfg = JsonUtility.FromJson<Config>(File.ReadAllText(ConfigPath));
            var root = GameObject.Find(TreeRoot);
            if (root == null) { Debug.LogError("[TreeLab] no tree placed"); return; }
            var parts = new List<string>();
            var ci = System.Globalization.CultureInfo.InvariantCulture;
            string F(Vector3 p) => string.Format(ci, "[{0},{1},{2}]", p.x, p.y, p.z);
            foreach (var mf in root.GetComponentsInChildren<MeshFilter>())
            {
                var mesh = mf.sharedMesh;
                if (mesh == null) continue;
                for (var sub = 0; sub < mesh.subMeshCount; sub++)
                {
                    var b = mesh.GetSubMesh(sub).bounds;
                    Vector3 lo = Vector3.one * 1e9f, hi = -lo;
                    for (var c = 0; c < 8; c++)
                    {
                        var corner = new Vector3((c & 1) != 0 ? 1 : -1, (c & 2) != 0 ? 1 : -1, (c & 4) != 0 ? 1 : -1);
                        var p = mf.transform.TransformPoint(b.center + Vector3.Scale(b.extents, corner));
                        lo = Vector3.Min(lo, p); hi = Vector3.Max(hi, p);
                    }
                    parts.Add($"{{\"mesh\":\"{mf.name}\",\"sub\":{sub},\"min\":{F(lo)},\"max\":{F(hi)}}}");
                }
            }
            Directory.CreateDirectory(cfg.outDir);
            File.WriteAllText(Path.Combine(cfg.outDir, "probe.json"), "[\n" + string.Join(",\n", parts) + "\n]\n");
            Debug.Log($"[TreeLab] probe to {cfg.outDir}: {parts.Count} parts");
        }

        [MenuItem("Tools/Tree Tool/Lab/Build lab scene")]
        public static void BuildScene()
        {
            if (!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return;
            Directory.CreateDirectory(Dir);
            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);

            // a sunny summer day like the reference: the sun is most of the light, the sky the rest; fixed exposure, no fog
            var profilePath = Dir + "/TreeLabVolume.asset";
            AssetDatabase.DeleteAsset(profilePath);
            var profile = ScriptableObject.CreateInstance<VolumeProfile>();
            AssetDatabase.CreateAsset(profile, profilePath);
            T Add<T>() where T : VolumeComponent { var c = profile.Add<T>(true); c.name = typeof(T).Name; AssetDatabase.AddObjectToAsset(c, profile); return c; }
            var env = Add<VisualEnvironment>();
            env.skyType.Override((int)SkyType.Gradient);
            env.skyAmbientMode.Override(SkyAmbientMode.Dynamic);
            var sky = Add<GradientSky>();
            sky.top.Override(new Color(0.72f, 0.78f, 0.88f));
            sky.middle.Override(new Color(0.86f, 0.88f, 0.91f));
            sky.bottom.Override(new Color(0.40f, 0.42f, 0.36f));
            sky.gradientDiffusion.Override(1.2f);
            sky.skyIntensityMode.Override(SkyIntensityMode.Multiplier); // the default, Exposure at EV 0, is about 1 nit: black
            sky.multiplier.Override(22600f);
            var exposure = Add<Exposure>();
            exposure.mode.Override(ExposureMode.Fixed);
            exposure.fixedExposure.Override(14.5f);
            // set here, not left to the project's defaults (the HDRP template has ACES, the GSPro base none)
            var tonemap = Add<Tonemapping>();
            tonemap.mode.Override(TonemappingMode.None);
            var fog = Add<Fog>();
            fog.enabled.Override(false);
            var shadows = Add<HDShadowSettings>();
            shadows.maxShadowDistance.Override(120f);
            EditorUtility.SetDirty(profile);

            var volume = new GameObject("TreeLab volume").AddComponent<Volume>();
            volume.isGlobal = true;
            volume.priority = 100f;
            volume.sharedProfile = profile;

            // a strong, warm, sharp sun from behind the main camera's left shoulder
            var sunGo = new GameObject("TreeLab sun");
            var sun = sunGo.AddComponent<Light>();
            sun.type = LightType.Directional;
            if (sunGo.GetComponent<HDAdditionalLightData>() == null) sunGo.AddComponent<HDAdditionalLightData>();
            sun.lightUnit = LightUnit.Lux;
            sun.intensity = 70000f;
            sun.shadows = LightShadows.Soft;
            sun.color = new Color(1f, 0.95f, 0.87f);   // a summer morning's sun, warmer than the sky
            sunGo.GetComponent<HDAdditionalLightData>().angularDiameter = 0.53f;
            sunGo.transform.rotation = Quaternion.Euler(55f, -40f, 0f);

            // ground
            var matPath = Dir + "/TreeLabGround.mat";
            var mat = AssetDatabase.LoadAssetAtPath<Material>(matPath);
            if (mat == null) { mat = new Material(Shader.Find("HDRP/Lit")); AssetDatabase.CreateAsset(mat, matPath); }
            mat.SetColor("_BaseColor", new Color(0.27f, 0.32f, 0.08f));   // the reference's mown grass under this sky
            mat.SetFloat("_Smoothness", 0.1f);
            EditorUtility.SetDirty(mat);
            var ground = GameObject.CreatePrimitive(PrimitiveType.Plane);
            ground.name = "TreeLab ground";
            ground.transform.localScale = new Vector3(60f, 1f, 60f);
            ground.GetComponent<MeshRenderer>().sharedMaterial = mat;

            EditorSceneManager.SaveScene(scene, ScenePath);
            AssetDatabase.SaveAssets();
            Debug.Log($"[TreeLab] built {ScenePath}");
        }

        [MenuItem("Tools/Tree Tool/Lab/Apply")]
        public static void Apply()
        {
            var scene = EditorSceneManager.GetActiveScene();
            if (scene.path != ScenePath) { Debug.LogError($"[TreeLab] open {ScenePath} first (now {scene.path})"); return; }
            var cfg = JsonUtility.FromJson<Config>(File.ReadAllText(ConfigPath));
            var old = GameObject.Find(TreeRoot);
            if (old != null) Object.DestroyImmediate(old);
            foreach (var t in Resources.FindObjectsOfTypeAll<Transform>())   // also one left switched off
                if (t != null && t.name == ScaleRoot && t.parent == null && t.gameObject.scene == scene) Object.DestroyImmediate(t.gameObject);
            if (cfg.empty) { EditorSceneManager.SaveScene(scene); Debug.Log("[TreeLab] no tree placed (empty)"); return; }
            var prefab = AssetDatabase.LoadAssetAtPath<GameObject>(cfg.prefab);
            if (prefab == null) { Debug.LogError($"[TreeLab] no prefab at {cfg.prefab}"); return; }
            var root = new GameObject(TreeRoot);
            var tree = (GameObject)PrefabUtility.InstantiatePrefab(prefab);
            PrefabUtility.UnpackPrefabInstance(tree, PrefabUnpackMode.Completely, InteractionMode.AutomatedAction);
            tree.transform.SetParent(root.transform, false);
            if (cfg.woodOnly)
                foreach (var r in tree.GetComponentsInChildren<MeshRenderer>(true))
                    r.sharedMaterials = new[] { r.sharedMaterials[0] };
            var group = tree.GetComponent<LODGroup>();
            if (group != null && cfg.lod >= 0)
            {
                // keep only the wanted level: ForceLOD does not hold in edit-mode renders
                var lods = group.GetLODs();
                for (var i = 0; i < lods.Length; i++)
                    foreach (var r in lods[i].renderers) if (r != null) r.enabled = i == cfg.lod;
                group.enabled = false;
            }
            if (cfg.leafProps != null && cfg.leafProps.Length > 0)
            {
                // a copy of the leaf material (sub-mesh 1) for this placement only; the built asset is not touched
                var copies = new Dictionary<Material, Material>();
                foreach (var r in tree.GetComponentsInChildren<MeshRenderer>(true))
                {
                    var mats = r.sharedMaterials;
                    if (mats.Length < 2 || mats[1] == null) continue;
                    if (!copies.TryGetValue(mats[1], out var copy))
                    {
                        copy = new Material(mats[1]) { name = mats[1].name + " (lab)" };
                        foreach (var p in cfg.leafProps)
                            if (p.vector != null && p.vector.Length == 4) copy.SetVector(p.name, new Vector4(p.vector[0], p.vector[1], p.vector[2], p.vector[3]));
                            else copy.SetFloat(p.name, p.value);
                        copies[mats[1]] = copy;
                    }
                    mats[1] = copy;
                    r.sharedMaterials = mats;
                }
            }
            if (cfg.still)
            {
                var stills = new Dictionary<Material, Material>();
                foreach (var r in tree.GetComponentsInChildren<MeshRenderer>(true))
                {
                    var mats = r.sharedMaterials;
                    for (var i = 0; i < mats.Length; i++)
                    {
                        if (mats[i] == null) continue;
                        if (!stills.TryGetValue(mats[i], out var copy))
                        {
                            copy = new Material(mats[i]) { name = mats[i].name + " (still)" };
                            copy.SetFloat("_WindStrength", 0f);
                            stills[mats[i]] = copy;
                        }
                        mats[i] = copy;
                    }
                    r.sharedMaterials = mats;
                }
            }
            if (!string.IsNullOrEmpty(cfg.motionVectors))
            {
                var mode = (MotionVectorGenerationMode)System.Enum.Parse(typeof(MotionVectorGenerationMode), cfg.motionVectors);
                foreach (var r in tree.GetComponentsInChildren<MeshRenderer>(true)) r.motionVectorGenerationMode = mode;
            }
            if (cfg.overlay != null && cfg.overlay.forward != null && cfg.overlay.forward.Length == 3) BuildScale(cfg.overlay);
            EditorSceneManager.SaveScene(scene);
            Debug.Log($"[TreeLab] placed {cfg.prefab} woodOnly={cfg.woodOnly} lod={cfg.lod}{(cfg.still ? " still" : "")}" +
                (cfg.leafProps != null && cfg.leafProps.Length > 0 ? $" leaf {string.Join(", ", System.Array.ConvertAll(cfg.leafProps, p => p.vector != null && p.vector.Length == 4 ? $"{p.name}=({string.Join(",", p.vector)})" : $"{p.name}={p.value}"))}" : "") +
                (string.IsNullOrEmpty(cfg.motionVectors) ? "" : $" motionVectors={cfg.motionVectors}"));
        }
    }
}
