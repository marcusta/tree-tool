using System.Collections.Generic;
// Tree lab: a scene of its own for judging one tree in fixed, even light (an overcast gradient sky, a weak high sun,
// fixed exposure), so that a course scene is never touched and every round is shot in the same light.
//
//   Tools/Tree Tool/Lab/Build lab scene   (re)writes Assets/TreeToolLab/TreeLab.unity and opens it
//   Tools/Tree Tool/Lab/Apply             places the tree named in Assets/TreeToolLab/lab.json at the origin
//
// lab.json: { "prefab": "Assets/.../x.prefab", "woodOnly": true, "lod": 0 }
//   woodOnly keeps the bark sub-mesh only (sub-mesh 0); lod forces one LOD level (-1 = normal LOD switching).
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

        [System.Serializable] class Shot { public string name; public float[] from; public float[] at; public int width = 1050; public int height = 1330; public float fov = 40f; }
        [System.Serializable] class Config { public string prefab; public bool woodOnly; public int lod = -1; public string outDir; public Shot[] shots;
            // for finding where a look comes from: the sun and the sky's light scaled for these shots only
            public float sunScale = 1f, skyScale = 1f; public bool sunShadows = true;
            // above 0: each shot also timed over this many frames (wall clock, the GPU waited for each frame)
            public int timeFrames = 0; }

        static Vector3 V(float[] a) => new Vector3(a[0], a[1], a[2]);

        /// <summary>Renders every shot in lab.json with a camera of the lab's own (not the Scene view) to outDir/name.png.</summary>
        [MenuItem("Tools/Tree Tool/Lab/Shoot")]
        public static void Shoot()
        {
            var cfg = JsonUtility.FromJson<Config>(File.ReadAllText(ConfigPath));
            Directory.CreateDirectory(cfg.outDir);
            var go = new GameObject("TreeLab camera") { hideFlags = HideFlags.HideAndDontSave };
            var sun = GameObject.Find("TreeLab sun")?.GetComponent<Light>();
            var vol = GameObject.Find("TreeLab volume")?.GetComponent<Volume>();
            GradientSky sky = null;
            if (vol != null) vol.sharedProfile.TryGet(out sky);
            var shadows0 = sun != null ? sun.shadows : LightShadows.Soft;
            float sun0 = sun != null ? sun.intensity : 0f, sky0 = sky != null ? sky.multiplier.value : 0f;
            try
            {
                if (sun != null) { sun.intensity = sun0 * cfg.sunScale; if (!cfg.sunShadows) sun.shadows = LightShadows.None; }
                if (sky != null) sky.multiplier.value = sky0 * cfg.skyScale;
                var cam = go.AddComponent<Camera>();
                var hd = go.AddComponent<HDAdditionalCameraData>();
                hd.antialiasing = HDAdditionalCameraData.AntialiasingMode.SubpixelMorphologicalAntiAliasing;
                cam.nearClipPlane = 0.1f;
                cam.farClipPlane = 2000f;
                foreach (var s in cfg.shots)
                {
                    var rt = new RenderTexture(s.width, s.height, 24, RenderTextureFormat.ARGB32, RenderTextureReadWrite.sRGB) { antiAliasing = 1 };
                    cam.targetTexture = rt;
                    cam.fieldOfView = s.fov;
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
                Debug.Log($"[TreeLab] shot {cfg.shots.Length} to {cfg.outDir}");
            }
            finally
            {
                Object.DestroyImmediate(go);
                if (sun != null) { sun.intensity = sun0; sun.shadows = shadows0; }
                if (sky != null) sky.multiplier.value = sky0;
            }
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
            EditorSceneManager.SaveScene(scene);
            Debug.Log($"[TreeLab] placed {cfg.prefab} woodOnly={cfg.woodOnly} lod={cfg.lod}");
        }
    }
}
