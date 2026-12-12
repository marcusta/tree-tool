// Tree lab app: the lab scene as a program of its own. One component holds it together:
//   - it starts the generator program (scripts/lab-app/treegen.ts built into treegen.exe) and speaks to it over
//     stdin and stdout: a recipe in, the tree's mesh buffers out;
//   - it shows the tree in the lab scene (TreeLabCore, TreeLabMaterials) under a camera of the lab's kind, which the
//     window shows live;
//   - it answers a local HTTP API (127.0.0.1, default port 5194), which the panel (TreeLabPanel), the agent's command
//     (treegen show ...) and anything else use alike.
// No UnityEditor: runs in the editor's play mode and in a built player.
//
//   GET  /status      what is shown, the last times
//   GET  /controls    species with presets, slider groups, views (the generator's, as data)
//   POST /values      { recipe }: the recipe's value for every slider
//   POST /show        { recipe, size?, views?: [..], maxPx?, still?, outDir?, frame? }: the tree shown; with views, shot to
//                     outDir/<view>.png. Answers the tree's numbers (triangles per level, height), the pictures and
//                     the times in milliseconds. frame: the answer waits until the window has drawn the tree (what
//                     the panel does after a slider is let go), and ms.frame says how long that took.
//                     size { heightM?, crownWidthM?, branchesFromM? }: the tree fitted to those measures first
//                     (scripts/lab-app/size.ts); the answer's fit tells asked against built, and built the
//                     tree's measures either way. /save takes size too.
//   POST /look        { scale?, leaves?, wind?, lod? }: how the tree is shown from now on; only the fields given
//                     change. scale: the staff, the person, the lines and the numbers beside the tree (the lab's
//                     scale overlay); leaves false: the wood alone; wind false: still; lod: one level forced (-1 =
//                     by distance). Shots keep their own set's look and give this one back. The view `scale` (and
//                     `scale-bare`) on /show is the lab's scale picture: no perspective, all of it in the frame.
//   POST /screenshot  { file }: the window as it is, panel and all, as a PNG
//   POST /shoot       { views, maxPx?, still?, outDir }: pictures of what stands in the lab now
//   POST /prefab      {}: the built prefab the app was given to compare with, in the shown tree's place
//   GET  /print       what stands in the lab, as lines (meshes, LOD group, material values)
//   POST /save        { recipe, out, name? }: the tree exported for Unity 6 by the generator's own writers
//   POST /quit        {}
// A POST needs the header X-Tree-Lab (any value): a web page of another origin cannot send it.
//
// Command line: -treelab-port <n>, -treelab-gen <treegen.exe>, -treelab-textures <folder of species folders>.
using System;
using System.Collections;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Text;
using System.Threading;
using UnityEngine;
using UnityEngine.UIElements;
using Debug = UnityEngine.Debug;

namespace TreeTool.LabApp
{
    [Serializable] public class ShowMs { public float fit, generator, measure, tangents, pack, pipe, wait, textures, materials, meshes, objects, frame, picture, total; }
    [Serializable] public class ShowResult
    {
        public bool ok = true; public string error; public string name; public float heightM; public Level[] levels; public ShowMs ms = new ShowMs();
        public ShotOut[] pictures = new ShotOut[0]; public int bytes;
        /// <summary>With a size asked: asked against built, row by row (null rows: no size was asked). And the tree's measures.</summary>
        public Fit fit; public Built built;
    }
    [Serializable] class ApiRequest { public string[] views; public int maxPx; public bool still, frame; public string outDir, @out, name, file; }
    [Serializable] class SetsReply { public ShotSet[] sets; }
    /// <summary>How the tree is shown: what stands beside it for scale, its leaves, the wind, one level forced (-1: the
    /// level its distance gives).</summary>
    [Serializable] public class Look { public bool scale; public bool leaves = true; public bool wind = true; public int lod = -1; }
    [Serializable] class StatusReply { public bool ok = true; public string app = "tree lab", unity, tree, recipe, generator; public bool batchMode, focused; public int pointerDowns; public float startMs; public ShowMs last; public Level[] levels; public Fit fit; public Built built; public Look look; }

    public class TreeLabApp : MonoBehaviour
    {
        [Tooltip("Copies of these wear the tree's pictures and values (made by the app's scene builder from the Tree Tool shader graphs).")]
        public Material leavesTemplate, barkTemplate;
        public PanelSettings panelSettings;
        [Tooltip("Optional: a built tree to put in the shown tree's place (POST /prefab), for comparing the two.")]
        public GameObject comparePrefab;
        public int port = 5194;

        Process gen;
        readonly object genLock = new object();
        string genPath = "";
        HttpListener listener;
        int frames;
        readonly ConcurrentQueue<Action> mainQueue = new ConcurrentQueue<Action>();
        readonly BlockingCollection<Action> work = new BlockingCollection<Action>();
        TreeLabMaterials materials;
        Camera view;
        float startMs;

        // what is shown
        public string ShownRecipe { get; private set; } = "";
        public ShowResult Last { get; private set; }
        public string ControlsJson { get; private set; }
        public event Action<ShowResult> Shown;
        /// <summary>The look as it is now; changed with SetLook (the panel's switches and POST /look).</summary>
        public Look Look { get; private set; } = new Look();
        public event Action LookChanged;

        class ViewPose { public Vector3 at; public float yaw, pitch, distance; }
        ViewPose viewBeforeScale;
        /// <summary>The part of the window's width the panel leaves for the view (the panel sets it).</summary>
        public static float ViewShare = 1f;

        /// <summary>The window's camera square on to the scale with all of it in the part of the window the panel
        /// leaves; the view it had comes back when the scale is switched off.</summary>
        void FrameScale()
        {
            var f = TreeLabScale.Frame;
            if (f == null || view == null) return;
            viewBeforeScale = new ViewPose { at = viewAt, yaw = viewYaw, pitch = viewPitch, distance = viewDistance };
            var forward = TreeLabScale.Forward;
            var share = Mathf.Clamp(ViewShare, 0.3f, 1f);
            float tanV = Mathf.Tan(viewFov * 0.5f * Mathf.Deg2Rad), tanH = tanV * Mathf.Max(0.2f, view.aspect);
            var d = Mathf.Max(f.halfHeight * 1.06f / tanV, f.halfWidth * 1.06f / (tanH * share));
            // the middle of the scale in the middle of what the panel leaves
            var at = new Vector3(f.at[0], f.at[1], f.at[2]) + Vector3.Cross(Vector3.up, forward) * (1f - share) * d * tanH;
            LookFrom(at - forward * d, at, viewFov);
        }

        /// <summary>The look with the given fields changed (JSON: any of scale, leaves, wind, lod). Main thread.</summary>
        public string SetLook(string json)
        {
            var scale0 = Look.scale;
            if (!string.IsNullOrEmpty(json)) JsonUtility.FromJsonOverwrite(json, Look);
            if (Look.scale && !scale0) FrameScale();
            else if (!Look.scale && scale0 && viewBeforeScale != null) { var v = viewBeforeScale; viewBeforeScale = null; viewAt = v.at; viewYaw = v.yaw; viewPitch = v.pitch; viewDistance = v.distance; }
            var levels = Last != null && Last.levels != null ? Last.levels.Count(l => l.name.StartsWith("LOD")) : 0;
            if (Look.lod < -1 || (levels > 0 && Look.lod >= levels)) Look.lod = -1;
            TreeLabCore.Rest = new ShotSet { woodOnly = !Look.leaves, still = !Look.wind, lod = Look.lod };
            TreeLabCore.RestScale = Look.scale;
            TreeLabCore.ApplyRest();
            LookChanged?.Invoke();
            return "{\"ok\":true,\"look\":" + JsonUtility.ToJson(Look) + ",\"scaleBuilt\":" + (TreeLabScale.Built ? "true" : "false") + "}";
        }

        // the view: an orbit round a point
        public Vector3 viewAt = new Vector3(0f, 6f, 0f);
        public float viewYaw, viewPitch = 5f, viewDistance = 30f, viewFov = 40f;
        /// <summary>The level the window's camera draws now (TreeLabCore.LevelAt), -1 with no tree.</summary>
        public int ViewLevel => view != null ? TreeLabCore.LevelAt(view.transform.position, viewFov) : -1;

        static string Arg(string name)
        {
            var a = Environment.GetCommandLineArgs();
            var i = Array.IndexOf(a, name);
            return i >= 0 && i + 1 < a.Length ? a[i + 1] : null;
        }

        void Awake()
        {
            Application.runInBackground = true;
            if (int.TryParse(Arg("-treelab-port") ?? Environment.GetEnvironmentVariable("TREE_LAB_PORT"), out var p)) port = p;
            materials = new TreeLabMaterials(leavesTemplate, barkTemplate);
            var go = new GameObject("TreeLab view");
            go.transform.SetParent(transform, false);
            view = go.AddComponent<Camera>();
            TreeLabCore.SetUpCamera(view, 0.1f);
            new Thread(Work) { IsBackground = true, Name = "TreeLab work" }.Start();
            StartGenerator();
            StartListener();
            if (panelSettings != null && !Application.isBatchMode) gameObject.AddComponent<TreeLabPanel>().Open(this, panelSettings);
            startMs = Time.realtimeSinceStartup * 1000f;
        }

        void OnDestroy()
        {
            try { listener?.Stop(); listener?.Close(); } catch { /* closing */ }
            work.CompleteAdding();
            try { if (gen != null && !gen.HasExited) gen.Kill(); } catch { /* gone */ }
            TreeLabCore.Clear();
        }

        void Update()
        {
            // nothing is asked of the renderer before the window has drawn a few frames: a camera rendered into a
            // picture in the app's first frames finds HDRP's own targets without a size
            if (++frames > 4 && (Application.isBatchMode || Screen.width > 0))
                while (mainQueue.TryDequeue(out var a)) a();
            var rot = Quaternion.Euler(viewPitch, viewYaw, 0f);
            view.fieldOfView = viewFov;
            view.transform.position = viewAt - rot * Vector3.forward * viewDistance;
            view.transform.rotation = rot;
        }

        /// <summary>The view put where a lab shot's camera stands.</summary>
        public void LookFrom(Vector3 from, Vector3 at, float fov)
        {
            var d = at - from;
            viewAt = at; viewDistance = d.magnitude; viewFov = fov;
            var e = Quaternion.LookRotation(d.normalized, Vector3.up).eulerAngles;
            viewYaw = e.y; viewPitch = e.x > 180f ? e.x - 360f : e.x;
        }

        // ---- the generator program ----

        void StartGenerator()
        {
            var dir = Path.GetDirectoryName(Application.dataPath);
            var candidates = new[] { Arg("-treelab-gen"), Environment.GetEnvironmentVariable("TREE_LAB_GEN"), Path.Combine(dir, "treegen.exe"), Path.Combine(dir, "TreeLabApp", "treegen.exe") };
            genPath = candidates.FirstOrDefault(c => !string.IsNullOrEmpty(c) && File.Exists(c)) ?? "";
            if (genPath == "") { Debug.LogError("[TreeLab] no generator program: treegen.exe beside the app, or -treelab-gen <path>"); return; }
            var textures = Arg("-treelab-textures") ?? Environment.GetEnvironmentVariable("TREE_LAB_TEXTURES");
            if (string.IsNullOrEmpty(textures)) { var beside = Path.Combine(Path.GetDirectoryName(genPath), "models"); if (Directory.Exists(beside)) textures = beside; }
            var info = new ProcessStartInfo(genPath, "serve" + (string.IsNullOrEmpty(textures) ? "" : $" --textures \"{textures}\""))
            {
                UseShellExecute = false, CreateNoWindow = true, RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true,
            };
            gen = Process.Start(info);
            gen.ErrorDataReceived += (_, e) => { if (!string.IsNullOrEmpty(e.Data)) Debug.LogWarning("[treegen] " + e.Data); };
            gen.BeginErrorReadLine();
            // the control list is asked for once, off the main thread; the panel is built when it is here
            work.Add(() => { var json = Encoding.UTF8.GetString(Ask("{\"cmd\":\"controls\"}")); mainQueue.Enqueue(() => ControlsJson = json); });
        }

        /// <summary>One request to the generator, its answer's bytes. Any thread; one at a time.</summary>
        byte[] Ask(string requestJson)
        {
            lock (genLock)
            {
                if (gen == null || gen.HasExited) throw new Exception("the generator program is not running" + (genPath == "" ? " (no treegen.exe found)" : ""));
                var line = Encoding.UTF8.GetBytes(requestJson.Replace("\n", " ").Replace("\r", " ") + "\n");
                var to = gen.StandardInput.BaseStream;
                to.Write(line, 0, line.Length);
                to.Flush();
                var from = gen.StandardOutput.BaseStream;
                var head = ReadAll(from, 4);
                return ReadAll(from, BitConverter.ToInt32(head, 0));
            }
        }

        static byte[] ReadAll(Stream s, int n)
        {
            var b = new byte[n];
            for (var at = 0; at < n;) { var got = s.Read(b, at, n - at); if (got <= 0) throw new IOException("the generator program ended"); at += got; }
            return b;
        }

        static string ErrorOf(byte[] answer)
        {
            if (answer.Length > 0 && answer[0] == (byte)'{')
            {
                var text = Encoding.UTF8.GetString(answer);
                if (text.Contains("\"ok\":false")) return JsonUtility.FromJson<ShowResult>(text).error ?? text;
            }
            return null;
        }

        // ---- commands (any thread; each waits for its answer) ----

        void Work() { foreach (var job in work.GetConsumingEnumerable()) { try { job(); } catch (Exception e) { Debug.LogWarning("[TreeLab] " + e); } } }

        T OnMain<T>(Func<T> f)
        {
            T result = default; Exception error = null;
            using (var done = new ManualResetEventSlim())
            {
                mainQueue.Enqueue(() => { try { result = f(); } catch (Exception e) { error = e; } done.Set(); });
                done.Wait();
            }
            if (error != null) throw error;
            return result;
        }

        /// <summary>A recipe's tree shown, and shot when the request names views. requestJson: { recipe, views?, maxPx?, still?, outDir? }.
        /// Called off the main thread. Returns the answer as JSON.</summary>
        public string Show(string requestJson, bool waitForFrame = false)
        {
            var total = Stopwatch.StartNew();
            var req = JsonUtility.FromJson<ApiRequest>(requestJson);
            waitForFrame |= req.frame;
            var body = Ask(WithCmd("tree", requestJson));
            var err = ErrorOf(body);
            if (err != null) throw new Exception(err);
            var roundTrip = (float)total.Elapsed.TotalMilliseconds;
            var waited = Stopwatch.StartNew();
            string headerJson = null;
            var result = OnMain(() =>
            {
                var r = new ShowResult { bytes = body.Length };
                r.ms.wait = (float)waited.Elapsed.TotalMilliseconds;
                var sw = Stopwatch.StartNew();
                var head = TreeLabCore.ReadHeader(body, out var dataStart);
                headerJson = TreeLabCore.HeaderJson(body);
                r.name = head.name; r.heightM = head.heightM; r.levels = head.levels; r.fit = head.fit; r.built = head.built;
                r.ms.fit = head.ms.fit; r.ms.generator = head.ms.generator; r.ms.measure = head.ms.measure; r.ms.tangents = head.ms.tangents; r.ms.pack = head.ms.pack;
                r.ms.pipe = Mathf.Max(0f, roundTrip - head.ms.fit - head.ms.generator - head.ms.measure - head.ms.tangents - head.ms.pack);
                materials.Make(head.config, out var bark, out var leaves);
                r.ms.textures = materials.lastTextureMs;
                r.ms.materials = Lap(sw) - r.ms.textures;
                var meshes = TreeLabCore.BuildMeshes(body, head, dataStart);
                r.ms.meshes = Lap(sw);
                TreeLabCore.Place(head, meshes, bark, leaves);
                TreeLabScale.Build(head.overlay, head.scaleFrame);
                TreeLabCore.ApplyRest();
                r.ms.objects = Lap(sw);
                if (head.sets != null && head.sets.Length > 0)
                {
                    r.pictures = TreeLabCore.Shoot(head.sets, string.IsNullOrEmpty(req.outDir) ? Path.Combine(Application.temporaryCachePath, "pictures") : req.outDir).ToArray();
                    r.ms.picture = Lap(sw);
                }
                ShownRecipe = head.recipeText;
                return r;
            });
            if (waitForFrame)
            {
                // the time until the window has drawn the new tree
                var frame = Stopwatch.StartNew();
                using (var done = new ManualResetEventSlim())
                {
                    mainQueue.Enqueue(() => StartCoroutine(AfterFrame(() => done.Set())));
                    done.Wait(2000);
                }
                result.ms.frame = (float)frame.Elapsed.TotalMilliseconds;
            }
            result.ms.total = (float)total.Elapsed.TotalMilliseconds;
            mainQueue.Enqueue(() => { Last = result; Shown?.Invoke(result); });
            return "{\"ok\":true,\"result\":" + JsonUtility.ToJson(result) + ",\"tree\":" + headerJson + "}";
        }

        IEnumerator AfterFrame(Action then) { yield return new WaitForEndOfFrame(); then(); }

        static float Lap(Stopwatch sw) { var ms = (float)sw.Elapsed.TotalMilliseconds; sw.Restart(); return ms; }

        /// <summary>The panel's way in: the newest recipe wins, older ones not yet started are dropped.</summary>
        public void ShowLatest(string recipeJson, string sizeJson = null)
        {
            latest = recipeJson + (string.IsNullOrEmpty(sizeJson) ? "" : ",\"size\":" + sizeJson);
            work.Add(() =>
            {
                var mine = Interlocked.Exchange(ref latest, null);
                if (mine == null) return;
                try { Show("{\"recipe\":" + mine + "}", true); }
                catch (Exception e) { var r = new ShowResult { ok = false, error = e.Message }; mainQueue.Enqueue(() => { Last = r; Shown?.Invoke(r); }); }
            });
        }
        string latest;

        public void Values(string recipeJson, Action<string> then) =>
            work.Add(() => { var json = Encoding.UTF8.GetString(Ask("{\"cmd\":\"values\",\"recipe\":" + recipeJson + "}")); mainQueue.Enqueue(() => then(json)); });

        public void Save(string recipeJson, string sizeJson, string outDir, string name, Action<string> then) =>
            work.Add(() =>
            {
                string json;
                try { json = Encoding.UTF8.GetString(Ask("{\"cmd\":\"export\",\"recipe\":" + recipeJson + (string.IsNullOrEmpty(sizeJson) ? "" : ",\"size\":" + sizeJson) + ",\"out\":" + Quote(outDir) + ",\"name\":" + Quote(name) + "}")); }
                catch (Exception e) { json = "{\"ok\":false,\"error\":" + Quote(e.Message) + "}"; }
                mainQueue.Enqueue(() => then(json));
            });

        string Shoot(string requestJson)
        {
            var req = JsonUtility.FromJson<ApiRequest>(requestJson);
            var answer = Ask(WithCmd("sets", requestJson));
            var err = ErrorOf(answer);
            if (err != null) throw new Exception(err);
            var sets = JsonUtility.FromJson<SetsReply>(Encoding.UTF8.GetString(answer)).sets;
            var result = OnMain(() =>
            {
                var sw = Stopwatch.StartNew();
                var r = new ShowResult { pictures = TreeLabCore.Shoot(sets, req.outDir).ToArray() };
                r.ms.picture = r.ms.total = Lap(sw);
                return r;
            });
            return "{\"ok\":true,\"result\":" + JsonUtility.ToJson(result) + "}";
        }

        // ---- the API ----

        void StartListener()
        {
            try
            {
                listener = new HttpListener();
                listener.Prefixes.Add($"http://127.0.0.1:{port}/");
                listener.Start();
                var l = listener;
                new Thread(() => Accept(l)) { IsBackground = true, Name = "TreeLab API" }.Start();
            }
            catch (Exception e) { listener = null; Debug.LogError($"[TreeLab] no API on port {port}: {e.Message}"); }
        }

        void Accept(HttpListener l)
        {
            while (l.IsListening)
            {
                HttpListenerContext ctx;
                try { ctx = l.GetContext(); } catch { return; }
                try
                {
                    var origin = ctx.Request.Headers["Origin"];
                    var post = ctx.Request.HttpMethod == "POST";
                    if (origin != null || (post && ctx.Request.Headers["X-Tree-Lab"] == null)) { Send(ctx, 403, "{\"ok\":false,\"error\":\"not for this caller\"}"); continue; }
                    var text = "{}";
                    if (post)
                    {
                        var bytes = ReadAll(ctx.Request.InputStream, (int)ctx.Request.ContentLength64);
                        text = Encoding.UTF8.GetString(bytes);
                        if (!text.TrimStart().StartsWith("{")) throw new Exception("the body must be a JSON object");
                    }
                    var path = ctx.Request.Url.AbsolutePath.Trim('/');
                    var c = ctx;
                    work.Add(() =>
                    {
                        string json; var status = 200;
                        try { json = Route(path, text); }
                        catch (Exception e) { status = 500; json = "{\"ok\":false,\"error\":" + Quote(e.Message) + "}"; }
                        try { Send(c, status, json); } catch { /* the caller left */ }
                        if (path == "quit")
                        {
                            mainQueue.Enqueue(Application.Quit);
                            // the player has been seen to stay as a process after its shutdown was logged: it is not left to
                            new Thread(() => { Thread.Sleep(4000); if (!Application.isEditor) System.Diagnostics.Process.GetCurrentProcess().Kill(); }) { IsBackground = true, Name = "TreeLab quit" }.Start();
                        }
                    });
                }
                catch (Exception e) { try { Send(ctx, 400, "{\"ok\":false,\"error\":" + Quote(e.Message) + "}"); } catch { /* gone */ } }
            }
        }

        string Route(string path, string body)
        {
            switch (path)
            {
                case "status": return OnMain(() => JsonUtility.ToJson(new StatusReply
                {
                    unity = Application.unityVersion, batchMode = Application.isBatchMode, focused = Application.isFocused, pointerDowns = TreeLabPanel.PointerDowns, startMs = startMs, generator = genPath.Replace('\\', '/'),
                    tree = GameObject.Find(TreeLabCore.TreeRoot) is GameObject root && root.transform.childCount > 0 ? root.transform.GetChild(0).name : "",
                    recipe = ShownRecipe, last = Last?.ms, levels = Last?.levels, fit = Last?.fit, built = Last?.built, look = Look,
                }));
                case "controls": return Encoding.UTF8.GetString(Ask("{\"cmd\":\"controls\"}"));
                case "values": return Encoding.UTF8.GetString(Ask(WithCmd("values", body)));
                case "show": return Show(body);
                case "shoot": return Shoot(body);
                case "look": return OnMain(() => SetLook(body));
                case "save": return Encoding.UTF8.GetString(Ask(WithCmd("export", body)));
                case "prefab": return OnMain(() =>
                {
                    if (comparePrefab == null) throw new Exception("this app was given no built prefab to compare with");
                    TreeLabScale.Clear();
                    TreeLabCore.PlacePrefab(comparePrefab);
                    ShownRecipe = "";
                    return "{\"ok\":true,\"prefab\":" + Quote(comparePrefab.name) + "}";
                });
                case "print": return OnMain(() => "{\"ok\":true,\"lines\":[" + string.Join(",", TreeLabCore.Print().Select(Quote)) + "]}");
                case "screenshot":
                {
                    // the window as the person sees it, panel and all (nothing to capture without a window)
                    var file = JsonUtility.FromJson<ApiRequest>(body).file;
                    if (string.IsNullOrEmpty(file)) throw new Exception("screenshot needs file");
                    if (Application.isBatchMode) throw new Exception("no window to capture (-batchmode): use show with views");
                    if (File.Exists(file)) File.Delete(file);
                    Directory.CreateDirectory(Path.GetDirectoryName(file));
                    OnMain(() => { ScreenCapture.CaptureScreenshot(file); return 0; });
                    for (var i = 0; i < 100 && !File.Exists(file); i++) Thread.Sleep(50);
                    Thread.Sleep(100);
                    if (!File.Exists(file)) throw new Exception("the screenshot was not written");
                    return "{\"ok\":true,\"file\":" + Quote(file.Replace('\\', '/')) + "}";
                }
                case "quit": return "{\"ok\":true}";
                default: throw new Exception($"no /{path} here (status, controls, values, show, shoot, screenshot, prefab, print, save, quit)");
            }
        }

        /// <summary>A request body (a JSON object) as a request to the generator.</summary>
        static string WithCmd(string cmd, string body)
        {
            var rest = body.Trim().Substring(1).TrimStart();
            return "{\"cmd\":\"" + cmd + "\"" + (rest.StartsWith("}") ? "}" : "," + rest);
        }

        public static string Quote(string s) => "\"" + (s ?? "").Replace("\\", "\\\\").Replace("\"", "\\\"").Replace("\n", "\\n").Replace("\r", "") + "\"";

        static void Send(HttpListenerContext ctx, int status, string json)
        {
            var bytes = Encoding.UTF8.GetBytes(json);
            ctx.Response.StatusCode = status;
            ctx.Response.ContentType = "application/json";
            ctx.Response.ContentLength64 = bytes.Length;
            ctx.Response.OutputStream.Write(bytes, 0, bytes.Length);
            ctx.Response.Close();
        }
    }
}
