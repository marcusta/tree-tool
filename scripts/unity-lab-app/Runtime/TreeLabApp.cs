// Tree lab app: the lab scene as a program of its own. One component holds it together:
//   - it starts the generator program (scripts/lab-app/treegen.ts built into treegen.exe) and speaks to it over
//     stdin and stdout: a recipe in, the tree's mesh buffers out;
//   - it shows the tree in the lab scene (TreeLabCore, TreeLabMaterials) under a camera of the lab's kind, which the
//     window shows live;
//   - it answers a local HTTP API (127.0.0.1, default port 5194), which the panel (TreeLabPanel), the agent's command
//     (treegen show ...) and anything else use alike.
// No UnityEditor: runs in the editor's play mode and in a built player.
//
//   GET  /status      what is shown, the last times, where the window's camera stands (view)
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
//   POST /gallery     { recipe, size?, seeds? | from?, count?, px?, dir?, columns? }: the recipe at many seeds (12 from
//                     the given one unless told), a small picture of each in dir as seed-<n>.png and all of them on
//                     one sheet, seeds.png, each with its seed in its corner. Every seed is shown in turn; the last
//                     one stays shown.
//   POST /keep        { name? } keeps the shown tree: a copy stands to its left under that label while other trees
//                     are shown, and wears the same look. { drop: true } takes it away. One at a time.
//   POST /compare     { file, maxPx? }: the kept tree and the shown one side by side in one picture, no perspective.
//   POST /panel       { name }: one of the panel's buttons pressed (another, gallery, gallery-next,
//                     gallery-earlier, gallery-close, keep, swap, drop, frame): the window set up for the person at it, without a mouse.
//   POST /view        { from?, turn?, height?: low|level|high|top, distance? } or { eye: [x,y,z], at: [x,y,z], fov? }
//                     (a camera at eye looking at at, in metres, the tree's foot at 0): the window's camera stood round the
//                     tree and turned to its middle. from: the side it stands on, one of eight 45 degrees apart
//                     (front, front-right, right, back-right, back, back-left, left, front-left; front: where the
//                     scale's reader stands); turn: degrees round the tree to the right (45, -45), to the next whole
//                     step of that size; height: low = a person's eye, 1.7 m over the ground, level = the
//                     middle's height, high = 35 degrees above it, top = straight over it; distance: metres from the
//                     camera to the tree's middle. What is left out stays as it is. {}: nothing moved. The answer
//                     tells where the camera stands, and in words (name: "front-right, low, 30.0 m").
//   POST /input       { x?, y?, dx?, dy?, wheel?, left?, right?, middle?, keys?: ["W", "LeftShift"], text? }: a mouse and a
//                     keyboard state handed to the app's own input (window pixels from the bottom left), as if the
//                     person held them, until the next one; nothing of the machine's own pointer is touched. For
//                     checking the view's handling without a hand on the mouse.
//   POST /screenshot  { file, bare? }: the window as it is, panel and all, as a PNG; bare: the window's camera alone over
//                     the whole window, without the panel (a picture from where /view stood the camera)
//   POST /shoot       { views, maxPx?, still?, outDir }: pictures of what stands in the lab now;
//                     or { eye: [x,y,z], at: [x,y,z], fov?, widthPx?, heightPx?, name?, outDir? }: one picture from that
//                     camera (as /view's), rendered like the shots, so it works without a window (-batchmode); the
//                     tree in the app's own look (/look), written to outDir/camera-<name>.png
//   POST /prefab      {}: the built prefab the app was given to compare with, in the shown tree's place
//   GET  /print       what stands in the lab, as lines (meshes, LOD group, material values)
//   GET  /build       whether this build is behind (asked now): the commit its generator is from, which of the
//                     generator's files changed in the repo since, the species whose pictures differ from the library's,
//                     and `line` in words with the command that brings it up to date. /status carries the last answer
//                     as `build` (asked again every 20 s).
//   POST /reload      {}: the generator program started again from treegen.exe and the shown tree built again: what
//                     build.ts --refresh asks of a running app after it has put a new generator and pictures beside it.
//                     The panel keeps the sliders it started with: newControls says there are others now (a restart shows them).
//   POST /save        { recipe, out, name? }: the tree exported for Unity 6 by the generator's own writers
//   POST /quit        {}
// A POST needs the header X-Tree-Lab (any value): a web page of another origin cannot send it.
//
// Command line: -treelab-port <n>, -treelab-gen <treegen(.exe)>, -treelab-textures <folder of species folders>.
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
    [Serializable] public class AboutGenerator { public string commit; public bool stale; public string[] changed; }
    [Serializable] public class AboutPictures { public bool stale; public string[] differ; }
    [Serializable] public class About { public bool ok, stale; public string line, error; public AboutGenerator generator; public AboutPictures pictures; }
    [Serializable] public class ShowMs { public float fit, generator, measure, tangents, pack, pipe, wait, textures, materials, meshes, objects, frame, picture, total; }
    [Serializable] public class ShowResult
    {
        public bool ok = true; public string error; public string name; public float heightM; public Level[] levels; public ShowMs ms = new ShowMs();
        public ShotOut[] pictures = new ShotOut[0]; public int bytes;
        /// <summary>With a size asked: asked against built, row by row (null rows: no size was asked). And the tree's measures.</summary>
        public Fit fit; public Built built;
    }
    [Serializable] class ApiRequest { public string[] views; public int maxPx; public bool still, frame, drop, bare; public string outDir, @out, name, file, from, height; public float distance, turn, fov; public float[] eye, at; public int widthPx, heightPx; }
    [Serializable] class GalleryRequest { public int[] seeds; public int count = 12, from = 1, px = 260, columns = 6; public string dir; }
    [Serializable] class ShowReply { public ShowResult result; }
    /// <summary>One seed of the gallery: its picture and what the tree measured.</summary>
    [Serializable] public class SeedPicture { public int seed; public string file; public int width, height; public float heightM, crownWidthM; public int lod0; public float ms; }
    [Serializable] class GalleryReply { public bool ok = true; public int[] seeds; public int columns; public string sheet; public SeedPicture[] pictures; public float ms; }
    /// <summary>The kept tree: its recipe, its label and what it measured.</summary>
    [Serializable] public class KeptInfo { public string recipe, label, name; public float heightM; public Built built; public Level[] levels; }
    [Serializable] class SetsReply { public ShotSet[] sets; }
    /// <summary>How the tree is shown: what stands beside it for scale, its leaves, the wind, one level forced (-1: the
    /// level its distance gives).</summary>
    [Serializable] public class Look { public bool scale; public bool leaves = true; public bool wind = true; public int lod = -1; }
    [Serializable] class StatusReply { public bool ok = true; public string app = "tree lab", unity, tree, recipe, generator; public bool batchMode, focused; public int pointerDowns; public float startMs; public ShowMs last; public Level[] levels; public Fit fit; public Built built; public Look look; public KeptInfo kept; public ViewNow view; }
    [Serializable] class ViewNow { public string name, side, height; public Vector3 from, at; public float yaw, pitch, distance, treeDistance, heightM; public bool aimed, flying; }

    public class TreeLabApp : MonoBehaviour
    {
        [Tooltip("Copies of these wear the tree's pictures and values (made by the app's scene builder from the Tree Tool shader graphs).")]
        public Material leavesTemplate, barkTemplate;
        public PanelSettings panelSettings;
        [Tooltip("The panel's look (Runtime/TreeLab.uss).")]
        public StyleSheet panelStyle;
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

        /// <summary>The generator's `about` (null until it answers): whether this build is behind the repo and the picture
        /// library. BuildShort: a few words for the panel; BuildLine: the whole of it, with the command that helps.</summary>
        public string BuildJson { get; private set; }
        public bool BuildStale { get; private set; }
        public string BuildShort { get; private set; } = "";
        public string BuildLine { get; private set; } = "";
        /// <summary>A /reload brought sliders the panel does not have (it builds them once): a restart shows them.</summary>
        public bool NewControls { get; private set; }
        public event Action BuildChanged;
        float nextAbout;
        bool aboutAsked;
        public event Action<ShowResult> Shown;
        /// <summary>The look as it is now; changed with SetLook (the panel's switches and POST /look).</summary>
        public Look Look { get; private set; } = new Look();
        public event Action LookChanged;

        /// <summary>The kept tree (null: none); changed with Keep and DropKept (the panel's buttons and POST /keep).</summary>
        public KeptInfo Kept { get; private set; }
        public event Action KeptChanged;
        /// <summary>The panel's buttons by name (the panel fills it in): POST /panel presses one.</summary>
        public readonly Dictionary<string, Action> PanelButtons = new Dictionary<string, Action>();

        /// <summary>The shown tree kept beside the trees to come, the view on both. Main thread.</summary>
        public KeptInfo Keep(string label)
        {
            if (string.IsNullOrEmpty(label))
            {
                // the shown recipe's preset and seed
                var preset = System.Text.RegularExpressions.Regex.Match(ShownRecipe ?? "", "\"preset\"\\s*:\\s*\"([^\"]*)\"");
                var seed = System.Text.RegularExpressions.Regex.Match(ShownRecipe ?? "", "\"seed\"\\s*:\\s*(\\d+)");
                label = "kept" + (preset.Success ? ": " + preset.Groups[1].Value + (seed.Success ? " seed " + seed.Groups[1].Value : "") : "");
            }
            TreeLabCore.Keep(label);
            Kept = new KeptInfo { recipe = ShownRecipe, label = label, name = Last?.name, heightM = Last != null ? Last.heightM : 0f, built = Last?.built, levels = Last?.levels };
            FrameAll(false);
            KeptChanged?.Invoke();
            return Kept;
        }

        public void DropKept()
        {
            TreeLabCore.DropKept();
            Kept = null;
            KeptChanged?.Invoke();
        }

        int galleryRun;
        /// <summary>A gallery under way stops before its next seed.</summary>
        public void CancelGallery() => Interlocked.Increment(ref galleryRun);

        /// <summary>One recipe at many seeds, a small picture of each. requestJson: { recipe, size?, seeds? | from?, count?,
        /// px?, dir?, columns? }. Every seed is shown in turn (the last one stays); `each` hears of every picture as it
        /// is there. Called off the main thread.</summary>
        public string Gallery(string requestJson, Action<SeedPicture> each = null)
        {
            var total = Stopwatch.StartNew();
            var req = JsonUtility.FromJson<GalleryRequest>(requestJson);
            var seeds = req.seeds != null && req.seeds.Length > 0 ? req.seeds : Enumerable.Range(Mathf.Max(0, req.from), Mathf.Clamp(req.count, 1, 48)).ToArray();
            var dir = (string.IsNullOrEmpty(req.dir) ? Path.Combine(Application.temporaryCachePath, "gallery") : req.dir).Replace('\\', '/');
            Directory.CreateDirectory(dir);
            var open = requestJson.Trim();
            open = open.Substring(0, open.LastIndexOf('}')).TrimEnd();
            if (!open.EndsWith("{")) open += ",";
            var run = Interlocked.Increment(ref galleryRun);
            var pictures = new List<SeedPicture>();
            foreach (var seed in seeds)
            {
                if (galleryRun != run) break;
                var sw = Stopwatch.StartNew();
                var sub = dir + "/seed-" + seed;
                var shown = JsonUtility.FromJson<ShowReply>(Show(open + "\"seed\":" + seed + ",\"views\":[\"form-front\"],\"maxPx\":" + Mathf.Clamp(req.px, 64, 1024) + ",\"outDir\":" + Quote(sub) + ",\"still\":true}")).result;
                if (shown.pictures.Length == 0) throw new Exception("the view form-front gave no picture");
                var file = dir + "/seed-" + seed + ".png";
                File.Delete(file);
                File.Move(shown.pictures[0].file, file);
                try { Directory.Delete(sub); } catch (IOException) { }
                var p = new SeedPicture { seed = seed, file = file, width = shown.pictures[0].width, height = shown.pictures[0].height, heightM = shown.heightM,
                    crownWidthM = shown.built != null ? shown.built.crownWidthM : 0f, lod0 = shown.levels?.FirstOrDefault(l => l.name == "LOD0")?.total ?? 0, ms = (float)sw.Elapsed.TotalMilliseconds };
                pictures.Add(p);
                each?.Invoke(p);
            }
            var reply = new GalleryReply { seeds = pictures.Select(p => p.seed).ToArray(), columns = Mathf.Clamp(req.columns, 1, 12), pictures = pictures.ToArray() };
            if (pictures.Count > 0)
            {
                reply.sheet = dir + "/seeds.png";
                OnMain(() => { TreeLabCore.Sheet(reply.pictures.Select(p => p.file).ToArray(), reply.seeds, reply.columns, reply.sheet); return 0; });
            }
            reply.ms = (float)total.Elapsed.TotalMilliseconds;
            return JsonUtility.ToJson(reply);
        }

        /// <summary>The panel's way in to the gallery: on the worker, each picture handed over on the main thread as a
        /// texture (the receiver's to destroy), `done` at the end (false: stopped early or failed).</summary>
        public void GalleryLatest(string recipeJson, string sizeJson, int from, int count, Action<SeedPicture, Texture2D> each, Action<bool, string> done)
        {
            var body = "{\"recipe\":" + recipeJson + (string.IsNullOrEmpty(sizeJson) ? "" : ",\"size\":" + sizeJson) + ",\"from\":" + from + ",\"count\":" + count + "}";
            work.Add(() =>
            {
                var got = 0; string error = null;
                try
                {
                    Gallery(body, p => { got++; mainQueue.Enqueue(() => { var t = new Texture2D(2, 2, TextureFormat.RGB24, false); t.LoadImage(File.ReadAllBytes(p.file)); each(p, t); }); });
                }
                catch (Exception e) { error = e.Message; }
                mainQueue.Enqueue(() => done(error == null && got == count, error));
            });
        }

        class ViewPose { public Vector3 at; public float yaw, pitch, distance; }
        ViewPose viewBeforeScale;
        /// <summary>The part of the window the view is drawn in, as the camera's viewport (the panel sets it to the
        /// space its bars and side panel leave).</summary>
        public static Rect ViewRect = new Rect(0f, 0f, 1f, 1f);

        /// <summary>The window's camera square on to the tree, the scale while it is on and the kept tree, all of it
        /// in view. remember: the view it had comes back when the scale is switched
        /// off.</summary>
        void FrameAll(bool remember)
        {
            if (view == null || !TreeLabCore.Room(Look.scale, true, out var middle, out var halfWidth, out var halfHeight)) return;
            if (remember) viewBeforeScale = new ViewPose { at = viewAt, yaw = viewYaw, pitch = viewPitch, distance = viewDistance };
            var forward = TreeLabCore.Forward;
            float tanV = Mathf.Tan(viewFov * 0.5f * Mathf.Deg2Rad), tanH = tanV * Mathf.Max(0.2f, view.aspect);
            var d = Mathf.Max(halfHeight * 1.06f / tanV, halfWidth * 1.06f / tanH);
            LookFrom(middle - forward * d, middle, viewFov);
        }

        /// <summary>The look with the given fields changed (JSON: any of scale, leaves, wind, lod). Main thread.</summary>
        public string SetLook(string json)
        {
            var scale0 = Look.scale;
            if (!string.IsNullOrEmpty(json)) JsonUtility.FromJsonOverwrite(json, Look);
            if (Look.scale && !scale0 && TreeLabScale.Frame != null) { TreeLabCore.RestScale = true; TreeLabCore.ApplyRest(); FrameAll(true); }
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
            if (Time.unscaledTime > nextAbout && !aboutAsked) { nextAbout = Time.unscaledTime + 20f; AskAbout(); }
            var rot = Quaternion.Euler(viewPitch, viewYaw, 0f);
            if (view.rect != ViewRect) view.rect = ViewRect;
            view.fieldOfView = viewFov;
            view.transform.position = viewAt - rot * Vector3.forward * viewDistance;
            view.transform.rotation = rot;
        }

        /// <summary>Where the window's camera stands.</summary>
        public Vector3 ViewFrom => viewAt - Quaternion.Euler(viewPitch, viewYaw, 0f) * Vector3.forward * viewDistance;

        /// <summary>Where the camera stands, seen from the tree's middle: degrees round it from the front (90: the
        /// right side), degrees over the middle, metres off.</summary>
        public void StandingNow(out float sideDeg, out float over, out float distance) => Standing(out sideDeg, out over, out distance);

        /// <summary>The camera turned where it stands (degrees): the point it orbits swings with it.</summary>
        public void TurnInPlace(float yaw, float pitch)
        {
            var from = ViewFrom;
            viewYaw += yaw; viewPitch = Mathf.Clamp(viewPitch + pitch, -89f, 89f);
            viewAt = from + Quaternion.Euler(viewPitch, viewYaw, 0f) * Vector3.forward * viewDistance;
        }

        /// <summary>The camera moved, metres: x to its right, z the way it looks, y straight up. It stays over the ground.</summary>
        public void Fly(Vector3 by)
        {
            var d = Quaternion.Euler(viewPitch, viewYaw, 0f) * new Vector3(by.x, 0f, by.z) + Vector3.up * by.y;
            d.y = Mathf.Max(d.y, 0.05f - ViewFrom.y);
            viewAt += d;
        }

        /// <summary>The view slid in its own plane, as shares of the distance to the point it orbits.</summary>
        public void Pan(float right, float up)
        {
            var rot = Quaternion.Euler(viewPitch, viewYaw, 0f);
            viewAt += (rot * Vector3.right * right + rot * Vector3.up * up) * viewDistance;
        }

        /// <summary>After flying: the point the view orbits put at the tree's depth along the line of sight, so a
        /// drag turns round what is looked at.</summary>
        public void OrbitAtTree()
        {
            if (!TreeLabCore.TreeBox(out var box)) return;
            Vector3 from = ViewFrom, middle = box.center;
            var forward = Quaternion.Euler(viewPitch, viewYaw, 0f) * Vector3.forward;
            viewDistance = Mathf.Clamp(Vector3.Dot(middle - from, forward), 1f, 400f);
            viewAt = from + forward * viewDistance;
        }

        /// <summary>The middle of the shown tree (of its box); the point the view orbits with no tree.</summary>
        public Vector3 TreeMiddle => TreeLabCore.TreeBox(out var box) ? box.center : viewAt;
        /// <summary>Metres from the window's camera to the tree's middle.</summary>
        public float TreeDistance => (ViewFrom - TreeMiddle).magnitude;
        /// <summary>The window's camera over the ground, metres.</summary>
        public float ViewHeight => ViewFrom.y;

        public const float EyeHeight = 1.7f;
        /// <summary>The eight sides to stand on, 45 degrees apart, the way a turn to the right goes.</summary>
        public static readonly string[] Sides = { "front", "front-right", "right", "back-right", "back", "back-left", "left", "front-left" };
        public static readonly string[] Heights = { "low", "level", "high", "top" };

        // the compass angle of the front: where the scale's reader stands, seen from the tree
        static float FrontAz { get { var f = TreeLabCore.Forward; return Mathf.Atan2(-f.x, -f.z) * Mathf.Rad2Deg; } }

        /// <summary>Where the camera stands, seen from the tree's middle: degrees round it from the front (90: the
        /// right side), degrees over the middle, metres off.</summary>
        void Standing(out float sideDeg, out float over, out float d)
        {
            var off = ViewFrom - TreeMiddle;
            d = off.magnitude;
            var az = new Vector2(off.x, off.z).magnitude > 0.01f * Mathf.Max(1f, d) ? Mathf.Atan2(off.x, off.z) * Mathf.Rad2Deg : FrontAz;
            sideDeg = Mathf.Repeat(FrontAz - az, 360f);
            over = Mathf.Asin(Mathf.Clamp(off.y / Mathf.Max(d, 0.001f), -1f, 1f)) * Mathf.Rad2Deg;
        }

        // the angle over the middle that puts the camera at a person's eye
        float LowOver(float d) => Mathf.Asin(Mathf.Clamp((EyeHeight - TreeMiddle.y) / d, -0.98f, 0.98f)) * Mathf.Rad2Deg;

        /// <summary>The camera stood round the tree and turned to its middle. side: one of Sides, as the scale's
        /// reader sees the tree; height: low (a person's eye), level (the middle's height), high (35 degrees above
        /// the middle) or top; distance: metres to the middle; turn: degrees round the tree to the right (minus: to
        /// the left), to the next whole step of that size. Empty or 0: as it stands now.</summary>
        public void StandAround(string side, string height, float distance, float turn = 0f)
        {
            if (!string.IsNullOrEmpty(side) && Array.IndexOf(Sides, side) < 0) throw new Exception($"no side '{side}' ({string.Join(", ", Sides)})");
            if (!string.IsNullOrEmpty(height) && Array.IndexOf(Heights, height) < 0) throw new Exception($"no height '{height}' ({string.Join(", ", Heights)})");
            Standing(out var sideDeg, out var over, out var was);
            var middle = TreeMiddle;
            var d = Mathf.Clamp(distance > 0f ? distance : was, 0.5f, 400f);
            if (!string.IsNullOrEmpty(side)) sideDeg = 45f * Array.IndexOf(Sides, side);
            if (turn != 0f)
            {
                // from between two steps, to the one ahead
                float step = Mathf.Abs(turn), at = sideDeg / step;
                sideDeg = step * (Mathf.Abs(at - Mathf.Round(at)) < 0.02f ? Mathf.Round(at) + Mathf.Sign(turn) : turn > 0f ? Mathf.Ceil(at) : Mathf.Floor(at));
            }
            switch (height)
            {
                case "low": over = LowOver(d); break;
                case "level": over = 0f; break;
                case "high": over = 35f; break;
                case "top": over = 89f; break;
            }
            // no nearer the ground than a hand's width: the angle over the middle gives way, the distance stays
            over = Mathf.Max(over, Mathf.Asin(Mathf.Clamp((0.05f - middle.y) / d, -1f, 1f)) * Mathf.Rad2Deg);
            LookFrom(middle + Quaternion.Euler(-over, FrontAz - sideDeg, 0f) * Vector3.forward * d, middle, viewFov);
            viewBeforeScale = null;
        }

        /// <summary>One height up or down (low, level, high, top); from between two, to the next that way.</summary>
        public void StepHeight(int dir)
        {
            var now = Array.IndexOf(Heights, HeightNow);
            if (now >= 0) { var to = Mathf.Clamp(now + dir, 0, Heights.Length - 1); if (to != now) StandAround(null, Heights[to], 0f); return; }
            Standing(out _, out var over, out var d);
            var overs = new[] { LowOver(d), 0f, 35f, 89f };
            if (dir > 0) { for (var i = 0; i < overs.Length; i++) if (overs[i] > over + 0.5f) { StandAround(null, Heights[i], 0f); return; } }
            else for (var i = overs.Length - 1; i >= 0; i--) if (overs[i] < over - 0.5f) { StandAround(null, Heights[i], 0f); return; }
        }

        /// <summary>The camera looks at the tree's middle (within two degrees): the names below say what is seen.</summary>
        public bool Aimed { get { var to = TreeMiddle - ViewFrom; return to.sqrMagnitude < 1e-4f || Vector3.Angle(Quaternion.Euler(viewPitch, viewYaw, 0f) * Vector3.forward, to) < 2f; } }
        /// <summary>The side the camera stands on when it is one of the eight (within a degree and a half), else "".</summary>
        public string SideNow { get { Standing(out var s, out var over, out _); var k = Mathf.RoundToInt(s / 45f); return over < 87f && Mathf.Abs(s - k * 45f) < 1.5f ? Sides[k % 8] : ""; } }
        /// <summary>The height the camera stands at when it is one of the four, else "".</summary>
        public string HeightNow { get { Standing(out _, out var over, out _); return over > 87f ? "top" : Mathf.Abs(ViewFrom.y - EyeHeight) < 0.06f ? "low" : Mathf.Abs(over) < 1f ? "level" : Mathf.Abs(over - 35f) < 1f ? "high" : ""; } }

        /// <summary>Where the camera stands, in words: "front-right, low, 30.0 m"; off a step, the nearest side and
        /// the degrees past it ("front +12°") and the degrees over or under the middle; "free" in front when it
        /// does not look at the tree.</summary>
        public string ViewName()
        {
            Standing(out var s, out var over, out var d);
            var k = Mathf.RoundToInt(s / 45f); var past = s - k * 45f;
            var side = over > 87f ? "" : Sides[k % 8] + (Mathf.Abs(past) < 1.5f ? "" : (past > 0f ? " +" : " \u2212") + Mathf.Abs(past).ToString("0") + "\u00b0") + ", ";
            var height = HeightNow;
            if (height == "") height = Mathf.Abs(over).ToString("0") + "\u00b0 " + (over >= 0f ? "above" : "below");
            return (Aimed ? "" : "free, ") + side + height + ", " + d.ToString("0.0", System.Globalization.CultureInfo.InvariantCulture) + " m";
        }

        string ViewJson() => JsonUtility.ToJson(NowView());
        ViewNow NowView() => new ViewNow { name = ViewName(), side = SideNow, height = HeightNow, aimed = Aimed, from = ViewFrom, at = viewAt, yaw = viewYaw, pitch = viewPitch, distance = viewDistance, treeDistance = TreeDistance, heightM = ViewHeight, flying = Flying };

        /// <summary>The window's camera back square on to all that stands in the lab.</summary>
        public void FrameView() { viewBeforeScale = null; FrameAll(false); }

        /// <summary>The window is being flown (the panel says so; /status tells it on).</summary>
        public bool Flying;

        /// <summary>The view put where a lab shot's camera stands.</summary>
        public void LookFrom(Vector3 from, Vector3 at, float fov)
        {
            var d = at - from;
            viewAt = at; viewDistance = d.magnitude; viewFov = fov;
            var e = Quaternion.LookRotation(d.normalized, Vector3.up).eulerAngles;
            viewYaw = e.y; viewPitch = e.x > 180f ? e.x - 360f : e.x;
        }

        // ---- the generator program ----

        /// <summary>The folder the app's files lie in: beside TreeLab.exe, beside TreeLab.app on a Mac (its data folder is
        /// TreeLab.app/Contents), the project folder in the editor.</summary>
        public static string AppFolder
        {
            get
            {
                var dir = Path.GetDirectoryName(Application.dataPath);
                return Application.platform == RuntimePlatform.OSXPlayer ? Path.GetDirectoryName(dir) : dir;
            }
        }

        void StartGenerator(bool again = false)
        {
            var dir = AppFolder;
            var genName = Application.platform == RuntimePlatform.WindowsPlayer || Application.platform == RuntimePlatform.WindowsEditor ? "treegen.exe" : "treegen";
            var candidates = new[] { Arg("-treelab-gen"), Environment.GetEnvironmentVariable("TREE_LAB_GEN"), Path.Combine(dir, genName), Path.Combine(dir, "TreeLabApp", genName) };
            genPath = candidates.FirstOrDefault(c => !string.IsNullOrEmpty(c) && File.Exists(c)) ?? "";
            if (genPath == "") { Debug.LogError($"[TreeLab] no generator program: {genName} beside the app, or -treelab-gen <path>"); return; }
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
            if (!again) work.Add(() => { var json = Encoding.UTF8.GetString(Ask("{\"cmd\":\"controls\"}")); mainQueue.Enqueue(() => ControlsJson = json); });
        }

        /// <summary>The generator asked whether this build is behind, off the main thread.</summary>
        void AskAbout()
        {
            aboutAsked = true;
            work.Add(() => { var json = AboutNow(); mainQueue.Enqueue(() => { aboutAsked = false; SetAbout(json); }); });
        }

        string AboutNow()
        {
            try { return Encoding.UTF8.GetString(Ask("{\"cmd\":\"about\"}")); }
            catch (Exception e) { return "{\"ok\":false,\"error\":" + Quote(e.Message) + "}"; }
        }

        void SetAbout(string json)
        {
            About a = null;
            try { a = JsonUtility.FromJson<About>(json); } catch { /* not JSON */ }
            if (a == null || !a.ok)
            {
                // a generator from before `about`, or none running
                var old = a != null && (a.error ?? "").Contains("No command 'about'");
                BuildStale = old;
                BuildShort = old ? "Out of date: generator" : "";
                BuildLine = old ? "This lab build's generator is older than the check for an out-of-date build: bring it up to date with bun scripts/lab-app/build.ts --refresh --out <this folder> (in the tree-tool repo)." : (a?.error ?? "");
            }
            else
            {
                BuildStale = a.stale;
                var what = new List<string>();
                if (a.generator != null && a.generator.stale) what.Add("generator");
                if (a.pictures != null && a.pictures.stale) what.Add("pictures: " + string.Join(", ", a.pictures.differ));
                BuildShort = a.stale ? "Out of date: " + string.Join("; ", what) : "Generator " + a.generator?.commit;
                BuildLine = a.line;
            }
            if (NewControls) { BuildShort += (BuildShort == "" ? "" : " · ") + "new sliders: restart"; BuildLine += " New sliders came with the last reload: restart the app to see them."; }
            BuildJson = json;
            BuildChanged?.Invoke();
        }

        /// <summary>The generator started again from its file (build.ts --refresh has put a new one there) and the shown
        /// tree built again with it and with the pictures as they are now. Off the main thread.</summary>
        string Reload()
        {
            var before = ControlsJson;
            lock (genLock)
            {
                try { if (gen != null && !gen.HasExited) { gen.Kill(); gen.WaitForExit(5000); } } catch { /* gone */ }
                gen = null;
                StartGenerator(true);
            }
            var controls = Encoding.UTF8.GetString(Ask("{\"cmd\":\"controls\"}"));
            if (before != null && controls != before) NewControls = true;
            string error = null;
            var recipe = OnMain(() => ShownRecipe);
            if (!string.IsNullOrEmpty(recipe)) { try { Show("{\"recipe\":" + recipe + "}"); } catch (Exception e) { error = e.Message; } }
            var about = AboutNow();
            OnMain(() => { SetAbout(about); return 0; });
            return "{\"ok\":true,\"reshown\":" + (!string.IsNullOrEmpty(recipe) && error == null ? "true" : "false") + (error != null ? ",\"error\":" + Quote(error) : "") +
                ",\"newControls\":" + (NewControls ? "true" : "false") + ",\"build\":" + about + "}";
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
            if (req.eye != null && req.eye.Length == 3 && req.at != null && req.at.Length == 3) return ShootFrom(req);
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

        /// <summary>One picture from a camera of the caller's own (eye, at, fov), rendered like the lab's shots, so it
        /// works without a window (-batchmode). The tree wears the app's own look (/look), the kept tree beside it.</summary>
        string ShootFrom(ApiRequest req)
        {
            var result = OnMain(() =>
            {
                var sw = Stopwatch.StartNew();
                var set = JsonUtility.FromJson<ShotSet>(JsonUtility.ToJson(TreeLabCore.Rest));
                set.name = "camera";
                set.showScale = TreeLabCore.RestScale;
                set.showKept = true;
                set.shots = new[] { new Shot {
                    name = string.IsNullOrEmpty(req.name) ? "view" : req.name,
                    from = req.eye, at = req.at,
                    fov = req.fov > 0f ? req.fov : viewFov,
                    width = req.widthPx > 0 ? req.widthPx : 1050, height = req.heightPx > 0 ? req.heightPx : 1330 } };
                var r = new ShowResult { pictures = TreeLabCore.Shoot(new[] { set }, string.IsNullOrEmpty(req.outDir) ? Path.Combine(Application.temporaryCachePath, "pictures") : req.outDir).ToArray() };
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
                case "status": return OnMain(() => WithBuild(JsonUtility.ToJson(new StatusReply
                {
                    unity = Application.unityVersion, batchMode = Application.isBatchMode, focused = Application.isFocused, pointerDowns = TreeLabPanel.PointerDowns, startMs = startMs, generator = genPath.Replace('\\', '/'),
                    tree = GameObject.Find(TreeLabCore.TreeRoot) is GameObject root && root.transform.childCount > 0 ? root.transform.GetChild(0).name : "",
                    recipe = ShownRecipe, last = Last?.ms, levels = Last?.levels, fit = Last?.fit, built = Last?.built, look = Look, kept = Kept,
                    view = NowView(),
                })));
                case "build": { var json = AboutNow(); OnMain(() => { SetAbout(json); return 0; }); return json; }
                case "reload": return Reload();
                case "controls": return Encoding.UTF8.GetString(Ask("{\"cmd\":\"controls\"}"));
                case "values": return Encoding.UTF8.GetString(Ask(WithCmd("values", body)));
                case "show": return Show(body);
                case "shoot": return Shoot(body);
                case "look": return OnMain(() => SetLook(body));
                case "gallery": return Gallery(body);
                case "panel": return OnMain(() =>
                {
                    var press = JsonUtility.FromJson<ApiRequest>(body).name;
                    if (PanelButtons.Count == 0) throw new Exception("this app runs without its panel");
                    if (string.IsNullOrEmpty(press) || !PanelButtons.TryGetValue(press, out var act)) throw new Exception($"no panel button '{press}' ({string.Join(", ", PanelButtons.Keys)})");
                    act();
                    return "{\"ok\":true,\"pressed\":" + Quote(press) + "}";
                });
                case "view": return OnMain(() =>
                {
                    var req = JsonUtility.FromJson<ApiRequest>(body);
                    if (req.eye != null && req.eye.Length == 3 && req.at != null && req.at.Length == 3)
                        LookFrom(new Vector3(req.eye[0], req.eye[1], req.eye[2]), new Vector3(req.at[0], req.at[1], req.at[2]), req.fov > 0f ? req.fov : viewFov);
                    else if (!string.IsNullOrEmpty(req.from) || !string.IsNullOrEmpty(req.height) || req.distance > 0f || req.turn != 0f) StandAround(req.from, req.height, req.distance, req.turn);
                    return "{\"ok\":true,\"view\":" + ViewJson() + "}";
                });
                case "input": return OnMain(() =>
                {
                    if (PanelButtons.Count == 0) throw new Exception("this app runs without its panel");
                    return "{\"ok\":true,\"fed\":" + Quote(TreeLabInput.Feed(body)) + "}";
                });
                case "keep": return OnMain(() =>
                {
                    var req = JsonUtility.FromJson<ApiRequest>(body);
                    if (req.drop) DropKept(); else Keep(req.name);
                    return "{\"ok\":true,\"kept\":" + (Kept != null ? JsonUtility.ToJson(Kept) : "null") + "}";
                });
                case "compare": return OnMain(() =>
                {
                    var req = JsonUtility.FromJson<ApiRequest>(body);
                    if (string.IsNullOrEmpty(req.file)) throw new Exception("compare needs file");
                    var shot = TreeLabCore.ComparePicture(req.file, req.maxPx);
                    return "{\"ok\":true,\"picture\":" + JsonUtility.ToJson(shot) + ",\"left\":" + Quote(Kept?.recipe) + ",\"right\":" + Quote(ShownRecipe) + "}";
                });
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
                    var shotReq = JsonUtility.FromJson<ApiRequest>(body);
                    var file = shotReq.file;
                    if (string.IsNullOrEmpty(file)) throw new Exception("screenshot needs file");
                    if (Application.isBatchMode) throw new Exception("no window to capture (-batchmode): use show with views");
                    if (File.Exists(file)) File.Delete(file);
                    Directory.CreateDirectory(Path.GetDirectoryName(file));
                    UIDocument ui = null; var rect = ViewRect;
                    if (shotReq.bare)
                    {
                        // the panel hidden and the camera over the whole window for a few frames
                        OnMain(() => { ui = FindAnyObjectByType<UIDocument>(); if (ui != null) ui.rootVisualElement.style.display = DisplayStyle.None; ViewRect = new Rect(0f, 0f, 1f, 1f); return 0; });
                        Thread.Sleep(200);
                    }
                    OnMain(() => { ScreenCapture.CaptureScreenshot(file); return 0; });
                    for (var i = 0; i < 100 && !File.Exists(file); i++) Thread.Sleep(50);
                    Thread.Sleep(100);
                    if (shotReq.bare) OnMain(() => { ViewRect = rect; if (ui != null) ui.rootVisualElement.style.display = DisplayStyle.Flex; return 0; });
                    if (!File.Exists(file)) throw new Exception("the screenshot was not written");
                    return "{\"ok\":true,\"file\":" + Quote(file.Replace('\\', '/')) + "}";
                }
                case "quit": return "{\"ok\":true}";
                default: throw new Exception($"no /{path} here (status, build, reload, controls, values, show, shoot, look, gallery, keep, compare, panel, view, input, screenshot, prefab, print, save, quit)");
            }
        }

        /// <summary>The status with the last `about` in it as `build`.</summary>
        string WithBuild(string status) => BuildJson == null ? status : status.Substring(0, status.LastIndexOf('}')) + ",\"build\":" + BuildJson + "}";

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
