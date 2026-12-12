// Tree lab link: the receiver in the Unity 6 tree lab for scripts/lab-link (the tree-tool page and its agent command).
// It takes a tree as mesh buffers over localhost, shows it in the lab scene with the leaf and bark materials a built
// tree of its species has, and shoots it with the lab's own Shoot (TreeLab.cs), so the picture is the lab's light and
// camera. No FBX import per change.
//
//   GET  /status   the project, the open scene, the placed tree
//   POST /open     opens the lab scene when another scene is open
//   POST /show     body: the buffers scripts/lab-link/tree.ts packs ("TLL2", header JSON, per mesh positions, normals,
//                  tangents, uv, colours, indices). Builds <name>_LOD0..n and <name>_Shadow under "TreeLab tree" as
//                  TreeToolBuilder.SavePrefab sets a built tree up (LOD group, shadow-only crown), with copies of the
//                  materials named in the header and the header's values put on them; then shoots the header's sets.
//   POST /shoot    body: JSON { outDir, sets }: shoots whatever stands under "TreeLab tree" (a built prefab the lab
//                  placed, or a shown tree) with the same code, for a picture beside a picture.
// Every answer is JSON: milliseconds per step, the shots with their files, and `print`: what stands in the lab
// (meshes with their vertex attributes and bounds, the LOD group, every material value), for telling a shown tree from
// a built one.
//
// A set is a shot set of scripts/lab-sets.json with its shots: { name, woodOnly, lod, sunScale, skyScale, sunShadows,
// near, hideGround, still, leafProps, shots: [{ name, from, at, width, height, fov }] }. woodOnly, lod, still and
// leafProps are put on the placed tree as TreeLab.Apply does it; the rest goes to TreeLab.Shoot through lab.json.
//
// The listener answers 127.0.0.1 only and wants the header X-Tree-Lab-Link, which a web page of another origin cannot
// send. Port 5192, or the environment variable TREE_LAB_LINK_PORT. Installed as Assets/TreeToolLab/Editor/TreeLabLink.cs
// by scripts/lab-link/start.ts; it starts with the editor and after every script reload.
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Text;
using System.Threading;
using Unity.Collections;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using Debug = UnityEngine.Debug;

namespace TreeTool.Lab
{
    [InitializeOnLoad]
    public static class TreeLabLink
    {
        const int DefaultPort = 5192;
        const string Dir = "Assets/TreeToolLab";
        const string ScenePath = Dir + "/TreeLab.unity";
        const string ConfigPath = Dir + "/lab.json";
        const string TreeRoot = "TreeLab tree";
        const float FovDeg = 60f;   // TreeToolBuilder's: the field of view lodEndM is given for

        [Serializable] class MeshInfo { public string name; public int vertices, bark, leaves, offset; }
        [Serializable] class Prop { public string name; public float value; public float[] vector; }
        [Serializable] class Mat { public string asset; public Prop[] props; }
        [Serializable] class Shot { public string name; public float[] from; public float[] at; public int width = 1050; public int height = 1330; public float fov = 40f; }
        [Serializable] class ShotSet
        {
            public string name; public bool woodOnly; public int lod = -1; public float sunScale = 1f, skyScale = 1f; public bool sunShadows = true;
            public float near = 0.1f; public bool hideGround, still; public Prop[] leafProps; public Shot[] shots;
        }
        [Serializable] class Request
        {
            public string name; public float heightM, trunkRadiusM; public float[] lodEndM; public MeshInfo[] meshes;
            public Mat bark, leaves; public string outDir; public ShotSet[] sets;
        }
        // lab.json as TreeLab.Shoot reads it
        [Serializable] class LabConfig
        {
            public string prefab = "", build = ""; public bool empty, woodOnly; public int lod = -1; public string outDir;
            public float sunScale = 1f, skyScale = 1f; public bool sunShadows = true; public float near = 0.1f; public bool hideGround, still; public Shot[] shots;
        }
        [Serializable] class ShotInfo { public string name; public int lod = -1; public float screenHeight; }
        [Serializable] class ShotLog { public ShotInfo[] shots; public float lodBias; }

        [Serializable] class ShotOut { public string set, name, file; public int width, height, lod; public float screenHeight; }
        [Serializable] class MeshPrint { public string name, attributes, shadows, motion; public bool enabled; public int vertices; public int[] triangles; public float[] min, max; }
        [Serializable] class MatPrint { public string name, shader; public string[] values; }
        [Serializable] class Print { public string tree; public float lodSize; public float[] lodTransitions; public string lodFade; public MeshPrint[] meshes; public MatPrint[] materials; }
        [Serializable] class Ms { public float wait, read, meshes, objects, shoot, total; }
        [Serializable] class Reply
        {
            public bool ok = true; public string error; public string project, scene, unity, tree;
            public Ms ms = new Ms(); public ShotOut[] shots = new ShotOut[0]; public Print print;
        }

        class Job { public HttpListenerContext ctx; public string path; public byte[] body; public Stopwatch waited; }

        static HttpListener listener;
        static readonly ConcurrentQueue<Job> jobs = new ConcurrentQueue<Job>();
        // the placed tree's materials before a set's woodOnly / still / leafProps, by renderer
        static readonly Dictionary<int, Material[]> originals = new Dictionary<int, Material[]>();
        static readonly List<Material> setCopies = new List<Material>();

        static TreeLabLink()
        {
            Start();
            EditorApplication.update += Pump;
            AssemblyReloadEvents.beforeAssemblyReload += Stop;
            EditorApplication.quitting += Stop;
        }

        static int Port => int.TryParse(Environment.GetEnvironmentVariable("TREE_LAB_LINK_PORT"), out var p) ? p : DefaultPort;

        static void Start()
        {
            try
            {
                listener = new HttpListener();
                listener.Prefixes.Add($"http://127.0.0.1:{Port}/");
                listener.Start();
                var l = listener;
                new Thread(() => Accept(l)) { IsBackground = true, Name = "TreeLabLink" }.Start();
            }
            catch (Exception e) { listener = null; Debug.LogWarning($"[TreeLabLink] no listener on port {Port}: {e.Message}"); }
        }

        static void Stop()
        {
            try { listener?.Stop(); listener?.Close(); } catch { /* closing */ }
            listener = null;
        }

        static void Accept(HttpListener l)
        {
            while (l.IsListening)
            {
                HttpListenerContext ctx;
                try { ctx = l.GetContext(); } catch { return; }
                try
                {
                    var origin = ctx.Request.Headers["Origin"];
                    var post = ctx.Request.HttpMethod == "POST";
                    if ((origin != null && !origin.StartsWith("http://localhost") && !origin.StartsWith("http://127.0.0.1")) || (post && ctx.Request.Headers["X-Tree-Lab-Link"] == null))
                    { Send(ctx, 403, "{\"ok\":false,\"error\":\"not for this caller\"}"); continue; }
                    var body = new byte[0];
                    if (post)
                    {
                        body = new byte[ctx.Request.ContentLength64];
                        for (var at = 0; at < body.Length;) { var n = ctx.Request.InputStream.Read(body, at, body.Length - at); if (n <= 0) throw new IOException("the request ended early"); at += n; }
                    }
                    jobs.Enqueue(new Job { ctx = ctx, path = ctx.Request.Url.AbsolutePath, body = body, waited = Stopwatch.StartNew() });
                }
                catch (Exception e) { try { Send(ctx, 400, "{\"ok\":false,\"error\":" + Quote(e.Message) + "}"); } catch { /* gone */ } }
            }
        }

        static string Quote(string s) => "\"" + s.Replace("\\", "\\\\").Replace("\"", "\\\"").Replace("\n", "\\n").Replace("\r", "") + "\"";

        static void Send(HttpListenerContext ctx, int status, string json)
        {
            var bytes = Encoding.UTF8.GetBytes(json);
            ctx.Response.StatusCode = status;
            ctx.Response.ContentType = "application/json";
            ctx.Response.ContentLength64 = bytes.Length;
            ctx.Response.OutputStream.Write(bytes, 0, bytes.Length);
            ctx.Response.Close();
        }

        static void Pump()
        {
            if (!jobs.TryDequeue(out var job)) return;
            var reply = new Reply { project = Path.GetFileName(Path.GetDirectoryName(Application.dataPath)), unity = Application.unityVersion };
            var total = Stopwatch.StartNew();
            reply.ms.wait = (float)job.waited.Elapsed.TotalMilliseconds;
            try
            {
                if (EditorApplication.isCompiling || EditorApplication.isUpdating) throw new Exception("Unity is compiling or importing: try again in a moment");
                if (job.path == "/show") Show(job.body, reply);
                else if (job.path == "/shoot") ShootOnly(JsonUtility.FromJson<Request>(Encoding.UTF8.GetString(job.body)), reply);
                else if (job.path == "/open") EnsureScene();
                else if (job.path != "/status") throw new Exception($"no {job.path} here (status, open, show, shoot)");
                reply.scene = EditorSceneManager.GetActiveScene().path;
                var root = GameObject.Find(TreeRoot);
                reply.tree = root != null && root.transform.childCount > 0 ? root.transform.GetChild(0).name : null;
            }
            catch (Exception e)
            {
                reply.ok = false;
                reply.error = (e is System.Reflection.TargetInvocationException t && t.InnerException != null ? t.InnerException : e).Message;
                Debug.LogWarning($"[TreeLabLink] {job.path}: {e}");
            }
            reply.ms.total = (float)total.Elapsed.TotalMilliseconds;
            try { Send(job.ctx, reply.ok ? 200 : 500, JsonUtility.ToJson(reply)); } catch { /* the caller left */ }
        }

        // ---- a tree from buffers ----

        static void Show(byte[] body, Reply reply)
        {
            var sw = Stopwatch.StartNew();
            if (body.Length < 8 || body[0] != 'T' || body[1] != 'L' || body[2] != 'L' || body[3] != '2') throw new Exception("not a tree from scripts/lab-link as it is now (no TLL2 head)");
            var headLength = BitConverter.ToInt32(body, 4);
            var req = JsonUtility.FromJson<Request>(Encoding.UTF8.GetString(body, 8, headLength));
            EnsureScene();
            var bark = CopyMaterial(req.bark);
            var leaves = CopyMaterial(req.leaves);
            reply.ms.read = Lap(sw);

            var meshes = new Mesh[req.meshes.Length];
            var data = new NativeArray<byte>(body, Allocator.Temp);
            try
            {
                for (var k = 0; k < meshes.Length; k++)
                {
                    var m = req.meshes[k];
                    var at = 8 + headLength + m.offset;
                    int n = m.vertices;
                    var mesh = new Mesh { name = m.name, indexFormat = IndexFormat.UInt32, hideFlags = HideFlags.DontSave };
                    mesh.SetVertices(data.GetSubArray(at, n * 12).Reinterpret<Vector3>(1)); at += n * 12;
                    mesh.SetNormals(data.GetSubArray(at, n * 12).Reinterpret<Vector3>(1)); at += n * 12;
                    mesh.SetTangents(data.GetSubArray(at, n * 16).Reinterpret<Vector4>(1)); at += n * 16;   // the importer's Mikk tangents, made by the sender
                    mesh.SetUVs(0, data.GetSubArray(at, n * 8).Reinterpret<Vector2>(1)); at += n * 8;
                    mesh.SetColors(data.GetSubArray(at, n * 4).Reinterpret<Color32>(1)); at += n * 4;
                    mesh.subMeshCount = 2;
                    mesh.SetIndices(data.GetSubArray(at, m.bark * 4).Reinterpret<int>(1), MeshTopology.Triangles, 0, false); at += m.bark * 4;
                    mesh.SetIndices(data.GetSubArray(at, m.leaves * 4).Reinterpret<int>(1), MeshTopology.Triangles, 1, false);
                    mesh.RecalculateBounds();
                    meshes[k] = mesh;
                }
            }
            finally { data.Dispose(); }
            reply.ms.meshes = Lap(sw);

            // as TreeToolBuilder.SavePrefab: an LOD group over LOD0..n with no shadows of their own, and the shadow crown
            Clear();
            var root = new GameObject(TreeRoot) { hideFlags = HideFlags.DontSave };
            var tree = new GameObject(req.name) { hideFlags = HideFlags.DontSave };
            tree.transform.SetParent(root.transform, false);
            var levels = req.lodEndM.Select(_ => new List<Renderer>()).ToArray();
            var materials = new[] { bark, leaves };
            foreach (var mesh in meshes)
            {
                var go = new GameObject(mesh.name) { hideFlags = HideFlags.DontSave };
                go.transform.SetParent(tree.transform, false);
                go.AddComponent<MeshFilter>().sharedMesh = mesh;
                var r = go.AddComponent<MeshRenderer>();
                r.sharedMaterials = materials;
                if (mesh.name.EndsWith("_Shadow"))
                {
                    r.shadowCastingMode = ShadowCastingMode.ShadowsOnly;
                    r.motionVectorGenerationMode = MotionVectorGenerationMode.Camera;
                    continue;
                }
                var k = int.Parse(mesh.name.Substring(mesh.name.LastIndexOf("_LOD", StringComparison.Ordinal) + 4));
                r.shadowCastingMode = ShadowCastingMode.Off;
                r.motionVectorGenerationMode = k <= 1 ? MotionVectorGenerationMode.Object : MotionVectorGenerationMode.Camera;
                if (k < levels.Length) levels[k].Add(r);
            }
            // a built tree's group is the importer's (it makes one for meshes named _LOD<k>), measured over its levels
            // before the builder sets the distances: the same here, or the group's size is 1 and every level ends early
            var group = tree.AddComponent<LODGroup>();
            group.SetLODs(levels.Select((rs, i) => new LOD(1f / (i + 2), rs.ToArray())).ToArray());
            group.RecalculateBounds();
            var tan = Mathf.Tan(FovDeg * 0.5f * Mathf.Deg2Rad);
            group.SetLODs(levels.Select((rs, i) => new LOD(Mathf.Clamp(group.size / (2f * req.lodEndM[i] * tan), 0.001f, 0.99f), rs.ToArray()) { fadeTransitionWidth = 0.2f }).ToArray());
            group.fadeMode = LODFadeMode.CrossFade;
            group.animateCrossFading = true;
            reply.ms.objects = Lap(sw);

            Shoot(req, reply);
            reply.ms.shoot = Lap(sw);
            reply.print = PrintOf();
        }

        static void ShootOnly(Request req, Reply reply)
        {
            var sw = Stopwatch.StartNew();
            EnsureScene();
            Shoot(req, reply);
            reply.ms.shoot = Lap(sw);
            reply.print = PrintOf();
        }

        static float Lap(Stopwatch sw) { var ms = (float)sw.Elapsed.TotalMilliseconds; sw.Restart(); return ms; }

        static void EnsureScene()
        {
            var scene = EditorSceneManager.GetActiveScene();
            if (scene.path == ScenePath) return;
            if (scene.isDirty && !string.IsNullOrEmpty(scene.path)) throw new Exception($"open {ScenePath} first (the open scene {scene.path} has unsaved changes)");
            EditorSceneManager.OpenScene(ScenePath, OpenSceneMode.Single);
        }

        static Material CopyMaterial(Mat m)
        {
            var from = m == null || string.IsNullOrEmpty(m.asset) ? null : AssetDatabase.LoadAssetAtPath<Material>(m.asset);
            if (from == null) throw new Exception($"no material at {m?.asset}: the species' materials are not built in this project yet");
            var copy = new Material(from) { name = from.name, hideFlags = HideFlags.DontSave };
            Put(copy, m.props);
            return copy;
        }

        static void Put(Material m, Prop[] props)
        {
            foreach (var p in props ?? new Prop[0])
                if (p.vector != null && p.vector.Length == 4) m.SetVector(p.name, new Vector4(p.vector[0], p.vector[1], p.vector[2], p.vector[3]));
                else m.SetFloat(p.name, p.value);
        }

        /// <summary>The placed tree gone, with the meshes and materials that are not assets (a shown tree's own).</summary>
        static void Clear()
        {
            foreach (var c in setCopies) if (c != null) UnityEngine.Object.DestroyImmediate(c);
            setCopies.Clear();
            originals.Clear();
            var old = GameObject.Find(TreeRoot);
            if (old == null) return;
            var loose = new HashSet<UnityEngine.Object>();
            foreach (var mf in old.GetComponentsInChildren<MeshFilter>(true)) if (mf.sharedMesh != null && !AssetDatabase.Contains(mf.sharedMesh)) loose.Add(mf.sharedMesh);
            foreach (var r in old.GetComponentsInChildren<MeshRenderer>(true)) foreach (var m in r.sharedMaterials) if (m != null && !AssetDatabase.Contains(m)) loose.Add(m);
            UnityEngine.Object.DestroyImmediate(old);
            foreach (var o in loose) UnityEngine.Object.DestroyImmediate(o);
        }

        // ---- shots ----

        static void Shoot(Request req, Reply reply)
        {
            if (req.sets == null || req.sets.Length == 0) return;
            if (string.IsNullOrEmpty(req.outDir)) throw new Exception("shots need outDir");
            var shoot = Type.GetType("TreeTool.Lab.TreeLab, Assembly-CSharp-Editor")?.GetMethod("Shoot", System.Reflection.BindingFlags.Static | System.Reflection.BindingFlags.Public);
            if (shoot == null) throw new Exception("no TreeTool.Lab.TreeLab.Shoot in this project (Assets/TreeToolLab/Editor/TreeLab.cs)");
            var root = GameObject.Find(TreeRoot);
            if (root == null) throw new Exception("no tree placed");
            var before = File.Exists(ConfigPath) ? File.ReadAllText(ConfigPath) : null;
            var outs = new List<ShotOut>();
            try
            {
                foreach (var set in req.sets)
                {
                    ApplySet(root, set);
                    var shots = set.shots.Select(s => new Shot { name = $"{set.name}-{s.name}", from = s.from, at = s.at, width = s.width, height = s.height, fov = s.fov }).ToArray();
                    File.WriteAllText(ConfigPath, JsonUtility.ToJson(new LabConfig { woodOnly = set.woodOnly, lod = set.lod, outDir = req.outDir, sunScale = set.sunScale, skyScale = set.skyScale,
                        sunShadows = set.sunShadows, near = set.near, hideGround = set.hideGround, still = set.still, shots = shots }, true));
                    shoot.Invoke(null, null);
                    var logPath = Path.Combine(req.outDir, "shots.json");
                    var log = File.Exists(logPath) ? JsonUtility.FromJson<ShotLog>(File.ReadAllText(logPath)) : null;
                    foreach (var s in shots)
                    {
                        var info = log?.shots?.FirstOrDefault(x => x.name == s.name);
                        var file = Path.Combine(req.outDir, s.name + ".png").Replace('\\', '/');
                        if (!File.Exists(file)) throw new Exception($"the lab's Shoot wrote no {file}");
                        outs.Add(new ShotOut { set = set.name, name = s.name, file = file, width = s.width, height = s.height, lod = set.lod >= 0 ? set.lod : info?.lod ?? -1, screenHeight = info?.screenHeight ?? 0f });
                    }
                }
            }
            finally
            {
                // lab.json is the lab's own: left as it was
                if (before != null) File.WriteAllText(ConfigPath, before);
                ApplySet(root, new ShotSet());
            }
            reply.shots = outs.ToArray();
        }

        /// <summary>woodOnly, lod, still and leafProps on the placed tree, as TreeLab.Apply puts them on a placed prefab;
        /// a set with none of them gives the tree back as it was placed.</summary>
        static void ApplySet(GameObject root, ShotSet set)
        {
            foreach (var c in setCopies) if (c != null) UnityEngine.Object.DestroyImmediate(c);
            setCopies.Clear();
            var copies = new Dictionary<Material, Material>();
            Material Copy(Material m, string tag, Action<Material> change)
            {
                if (m == null) return null;
                if (!copies.TryGetValue(m, out var copy))
                {
                    copy = new Material(m) { name = $"{m.name} ({tag})", hideFlags = HideFlags.DontSave };
                    change(copy);
                    copies[m] = copy;
                    setCopies.Add(copy);
                }
                return copy;
            }
            foreach (var r in root.GetComponentsInChildren<MeshRenderer>(true))
            {
                if (!originals.TryGetValue(r.GetInstanceID(), out var mats)) originals[r.GetInstanceID()] = mats = r.sharedMaterials;
                mats = (Material[])mats.Clone();
                if (set.leafProps != null && set.leafProps.Length > 0 && mats.Length > 1) mats[1] = Copy(mats[1], "lab", m => Put(m, set.leafProps));
                if (set.still) for (var i = 0; i < mats.Length; i++) mats[i] = Copy(mats[i], "still", m => m.SetFloat("_WindStrength", 0f));
                r.sharedMaterials = set.woodOnly ? new[] { mats[0] } : mats;
            }
            var group = root.GetComponentInChildren<LODGroup>(true);
            if (group == null) return;
            // one level alone: ForceLOD does not hold in edit-mode renders (TreeLab.Apply)
            var lods = group.GetLODs();
            for (var i = 0; i < lods.Length; i++)
                foreach (var r in lods[i].renderers) if (r != null) r.enabled = set.lod < 0 || i == set.lod;
            group.enabled = set.lod < 0;
        }

        // ---- what stands in the lab ----

        static Print PrintOf()
        {
            var root = GameObject.Find(TreeRoot);
            if (root == null) return null;
            var ci = System.Globalization.CultureInfo.InvariantCulture;
            var print = new Print { tree = root.transform.childCount > 0 ? root.transform.GetChild(0).name : "" };
            var group = root.GetComponentInChildren<LODGroup>(true);
            if (group != null)
            {
                print.lodSize = group.size;
                print.lodTransitions = group.GetLODs().Select(l => l.screenRelativeTransitionHeight).ToArray();
                print.lodFade = $"{group.fadeMode}{(group.animateCrossFading ? " animated" : "")}";
            }
            var meshes = new List<MeshPrint>();
            var mats = new List<Material>();
            foreach (var mf in root.GetComponentsInChildren<MeshFilter>(true))
            {
                var mesh = mf.sharedMesh;
                var r = mf.GetComponent<MeshRenderer>();
                if (mesh == null || r == null) continue;
                var b = mesh.bounds;
                meshes.Add(new MeshPrint
                {
                    name = mf.name, enabled = r.enabled, shadows = r.shadowCastingMode.ToString(), motion = r.motionVectorGenerationMode.ToString(), vertices = mesh.vertexCount,
                    triangles = Enumerable.Range(0, mesh.subMeshCount).Select(i => mesh.GetSubMesh(i).indexCount / 3).ToArray(),
                    min = new[] { b.min.x, b.min.y, b.min.z }, max = new[] { b.max.x, b.max.y, b.max.z },
                    attributes = string.Join(" ", mesh.GetVertexAttributes().Select(a => $"{a.attribute}:{a.format}x{a.dimension}")),
                });
                foreach (var m in r.sharedMaterials) if (m != null && !mats.Contains(m)) mats.Add(m);
            }
            print.meshes = meshes.ToArray();
            print.materials = mats.Select(m =>
            {
                var values = new List<string>();
                var s = m.shader;
                for (var i = 0; i < s.GetPropertyCount(); i++)
                {
                    var n = s.GetPropertyName(i);
                    switch (s.GetPropertyType(i))
                    {
                        case ShaderPropertyType.Texture: { var t = m.GetTexture(n); values.Add($"{n}={(t != null ? t.name : "")}"); break; }
                        case ShaderPropertyType.Color: case ShaderPropertyType.Vector: { var v = m.GetVector(n); values.Add(string.Format(ci, "{0}={1:0.####},{2:0.####},{3:0.####},{4:0.####}", n, v.x, v.y, v.z, v.w)); break; }
                        default: values.Add(string.Format(ci, "{0}={1:0.####}", n, m.GetFloat(n))); break;
                    }
                }
                values.Add($"keywords={string.Join(" ", m.shaderKeywords.OrderBy(k => k))}");
                values.Add($"instancing={m.enableInstancing}");
                return new MatPrint { name = m.name, shader = s.name, values = values.ToArray() };
            }).ToArray();
            return print;
        }
    }
}
