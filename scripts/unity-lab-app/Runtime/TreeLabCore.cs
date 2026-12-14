// Tree lab app, the part that shows and shoots: a tree from the generator's buffers placed in the lab scene as a
// built prefab would stand there (scripts/unity/Editor/TreeToolBuilder.cs SavePrefab), with materials made at run
// time (TreeLabMaterials.cs), and pictures from the lab's views (as scripts/unity-lab/Editor/TreeLab.cs Shoot).
// No UnityEditor: the same code runs in the editor's play mode and in a built player.
//
// The buffers are scripts/lab-link/tree.ts' ("TLL2", a JSON header, then per mesh positions, normals, tangents, uv,
// colours and indices); the header is scripts/lab-app/treegen.ts' (the tree's numbers, `config`: what its materials
// are made from, `sets`: the views to shoot).
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using Unity.Collections;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.HighDefinition;

namespace TreeTool.LabApp
{
    [Serializable] public class MeshInfo { public string name; public int vertices, bark, leaves, offset; }
    [Serializable] public class Level { public string name; public int total, wood, leaves; }
    [Serializable] public class Prop { public string name; public float value; public float[] vector; }
    [Serializable] public class Shot { public string name; public float[] from; public float[] at; public int width = 1050; public int height = 1330; public float fov = 40f;
        // above 0: no perspective, the picture this many metres from its middle to its top
        public float ortho; }
    [Serializable] public class ShotSet
    {
        public string name; public bool woodOnly; public int lod = -1; public float sunScale = 1f, skyScale = 1f; public bool sunShadows = true;
        public float near = 0.1f; public bool hideGround, still; public Prop[] leafProps, barkProps; public Shot[] shots;
        // the lab's height fog off for these shots (lab-sets.json fog: false)
        public bool noFog;
        // no bloom for these shots (lab-sets.json bloom: false): the default profile's bloom glows the sky over a dark crown
        public bool noBloom;
        // these shots draw what stands beside the tree for scale (TreeLabScale)
        public bool showScale;
        // these shots draw the kept tree too (the app's own compare picture)
        public bool showKept;
    }
    // scripts/unity/Editor/TreeToolBuilder.cs' TreeConfig, the pictures by full path
    [Serializable] public class LeafFiles { public string albedo, normal, rough, ao, trans; public float[] tint; public float sheen = -1; public float backFaceView = -1; public float crownShade = -1; public float underLift, safeView, worldFaceView; public float skyReflection = -1; public bool oneNormal; }
    [Serializable] public class BarkLook { public bool overrideRelief; public float[] tint; public float normalScale, parallax, ao, stemOcclusion, crownShade, crownBaseM; public float skyReflection = -1; }
    // the stem's lower part and the wood above it in tiling barks of their own; tiling: the bark shader's Lower and Upper Tiling (null or short = none)
    [Serializable] public class TilingBarkFiles { public string albedo, normal, rough, ao, height; public float[] tiling; }
    [Serializable] public class BarkFiles { public string albedo, normal, rough, ao, height; public BarkLook look; public TilingBarkFiles lower, upper; }
    [Serializable] public class TreeConfig { public string name; public float heightM, trunkRadiusM; public float[] lodEndM; public LeafFiles leaves; public BarkFiles bark; }
    // what stands beside the tree for scale (scripts/lab-scale.ts): forward is the way the reader looks
    [Serializable] public class ScaleBar { public float[] from, to; public float width; public string color; }
    [Serializable] public class ScaleLabel { public float[] at; public string text; public float size; public string anchor; }
    [Serializable] public class ScaleProp { public string kind; public float[] at; public float size; }
    [Serializable] public class ScalePanel { public float[] at; public float size; public string title; public string[] keys, values; public float valueOffset; }
    [Serializable] public class Overlay { public float[] forward; public ScaleBar[] bars; public ScaleLabel[] labels; public ScaleProp[] props; public ScalePanel panel; }
    // the room the overlay takes: its middle, half its width and half its height
    [Serializable] public class ScaleFrame { public float[] at; public float halfWidth, halfHeight; }
    [Serializable] public class GenMs { public float fit, generator, measure, tangents, pack; }
    /// <summary>Size first (scripts/lab-app/size.ts): one asked measure against the built tree, and the parameter the fit turned.</summary>
    [Serializable] public class FitRow { public string key, label, unit, param; public float asked, built, value; public bool given, pinned, atLimit, @fixed; }
    [Serializable] public class PathNumber { public string path; public float value; }
    [Serializable] public class Fit { public FitRow[] rows; public PathNumber[] derived; public int rounds; public float ms; }
    /// <summary>The tree's measures as its first level stands, metres.</summary>
    [Serializable] public class Built { public float heightM, crownWidthM, branchesFromM, lowestLeavesM, stemDiameterM; }
    [Serializable] public class TreeHeader
    {
        public string name, recipeText; public float heightM, trunkRadiusM; public float[] lodEndM; public MeshInfo[] meshes; public Level[] levels;
        public TreeConfig config; public ShotSet[] sets; public GenMs ms; public Fit fit; public Built built; public Overlay overlay; public ScaleFrame scaleFrame;
    }
    [Serializable] public class ShotOut { public string set, name, file; public int width, height, lod; public float screenHeight; }

    public static class TreeLabCore
    {
        public const string TreeRoot = "TreeLab tree";
        const float FovDeg = 60f;   // TreeToolBuilder's: the field of view lodEndM is given for

        // the placed tree's materials before a set's woodOnly / still / leafProps, by renderer
        static readonly Dictionary<int, Material[]> originals = new Dictionary<int, Material[]>();
        static readonly List<Material> setCopies = new List<Material>();
        static readonly List<UnityEngine.Object> own = new List<UnityEngine.Object>();   // the shown tree's meshes and materials

        public static TreeHeader ReadHeader(byte[] body, out int dataStart)
        {
            if (body.Length < 8 || body[0] != 'T' || body[1] != 'L' || body[2] != 'L' || body[3] != '2') throw new Exception("not a tree from the generator (no TLL2 head)");
            var headLength = BitConverter.ToInt32(body, 4);
            dataStart = 8 + headLength;
            return JsonUtility.FromJson<TreeHeader>(Encoding.UTF8.GetString(body, 8, headLength));
        }

        public static string HeaderJson(byte[] body) => Encoding.UTF8.GetString(body, 8, BitConverter.ToInt32(body, 4)).TrimEnd();

        public static Mesh[] BuildMeshes(byte[] body, TreeHeader head, int dataStart)
        {
            var meshes = new Mesh[head.meshes.Length];
            var data = new NativeArray<byte>(body, Allocator.Temp);
            try
            {
                for (var k = 0; k < meshes.Length; k++)
                {
                    var m = head.meshes[k];
                    var at = dataStart + m.offset;
                    int n = m.vertices;
                    var mesh = new Mesh { name = m.name, indexFormat = IndexFormat.UInt32 };
                    mesh.SetVertices(data.GetSubArray(at, n * 12).Reinterpret<Vector3>(1)); at += n * 12;
                    mesh.SetNormals(data.GetSubArray(at, n * 12).Reinterpret<Vector3>(1)); at += n * 12;
                    mesh.SetTangents(data.GetSubArray(at, n * 16).Reinterpret<Vector4>(1)); at += n * 16;   // the importer's Mikk tangents, made by the generator program
                    mesh.SetUVs(0, data.GetSubArray(at, n * 8).Reinterpret<Vector2>(1)); at += n * 8;
                    mesh.SetColors(data.GetSubArray(at, n * 4).Reinterpret<Color32>(1)); at += n * 4;
                    mesh.subMeshCount = 2;
                    mesh.SetIndices(data.GetSubArray(at, m.bark * 4).Reinterpret<int>(1), MeshTopology.Triangles, 0, false); at += m.bark * 4;
                    mesh.SetIndices(data.GetSubArray(at, m.leaves * 4).Reinterpret<int>(1), MeshTopology.Triangles, 1, false);
                    mesh.RecalculateBounds();
                    mesh.UploadMeshData(true);   // as an imported mesh that is not readable
                    meshes[k] = mesh;
                }
            }
            finally { data.Dispose(); }
            return meshes;
        }

        /// <summary>The meshes under "TreeLab tree" as TreeToolBuilder.SavePrefab sets a prefab up: an LOD group over
        /// LOD0..n with no shadows of their own, and the shadow crown drawn into the shadow maps only.</summary>
        public static GameObject Place(TreeHeader head, Mesh[] meshes, Material bark, Material leaves)
        {
            Clear();
            own.AddRange(meshes);
            own.Add(bark); own.Add(leaves);
            var root = new GameObject(TreeRoot);
            var tree = new GameObject(head.name);
            tree.transform.SetParent(root.transform, false);
            var levels = head.lodEndM.Select(_ => new List<Renderer>()).ToArray();
            var materials = new[] { bark, leaves };
            foreach (var mesh in meshes)
            {
                var go = new GameObject(mesh.name);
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
            // a built tree's group is the importer's, measured over its levels before the builder sets the distances:
            // the same here, or the group's size is 1 and every level ends early
            var group = tree.AddComponent<LODGroup>();
            group.SetLODs(levels.Select((rs, i) => new LOD(1f / (i + 2), rs.ToArray())).ToArray());
            group.RecalculateBounds();
            var tan = Mathf.Tan(FovDeg * 0.5f * Mathf.Deg2Rad);
            group.SetLODs(levels.Select((rs, i) => new LOD(Mathf.Clamp(group.size / (2f * head.lodEndM[i] * tan), 0.001f, 0.99f), rs.ToArray()) { fadeTransitionWidth = 0.2f }).ToArray());
            group.fadeMode = LODFadeMode.CrossFade;
            group.animateCrossFading = true;
            return root;
        }

        /// <summary>A built prefab in the shown tree's place (to compare the two under the same camera).</summary>
        public static GameObject PlacePrefab(GameObject prefab)
        {
            Clear();
            var root = new GameObject(TreeRoot);
            var tree = UnityEngine.Object.Instantiate(prefab, root.transform, false);
            tree.name = prefab.name;
            return root;
        }

        /// <summary>The placed tree gone, with the meshes and materials that were made for it.</summary>
        public static void Clear()
        {
            foreach (var c in setCopies) if (c != null) UnityEngine.Object.Destroy(c);
            setCopies.Clear();
            originals.Clear();
            var old = GameObject.Find(TreeRoot);
            if (old != null) { old.name = TreeRoot + " (gone)"; old.SetActive(false); UnityEngine.Object.Destroy(old); }
            foreach (var o in own) if (o != null) UnityEngine.Object.Destroy(o);
            own.Clear();
        }

        static void Put(Material m, Prop[] props)
        {
            foreach (var p in props ?? new Prop[0])
                if (p.vector != null && p.vector.Length == 4) m.SetVector(p.name, new Vector4(p.vector[0], p.vector[1], p.vector[2], p.vector[3]));
                else m.SetFloat(p.name, p.value);
        }

        /// <summary>woodOnly, lod, still and leafProps on the placed tree, as TreeLab.Apply puts them on a placed prefab;
        /// a set with none of them gives the tree back as it was placed.</summary>
        public static void ApplySet(GameObject root, ShotSet set)
        {
            foreach (var c in setCopies) if (c != null) UnityEngine.Object.Destroy(c);
            setCopies.Clear();
            var copies = new Dictionary<Material, Material>();
            Material Copy(Material m, string tag, Action<Material> change)
            {
                if (m == null) return null;
                if (!copies.TryGetValue(m, out var copy))
                {
                    copy = new Material(m) { name = $"{m.name} ({tag})" };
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
                if (set.barkProps != null && set.barkProps.Length > 0 && mats.Length > 0) mats[0] = Copy(mats[0], "lab", m => Put(m, set.barkProps));
                if (set.still) for (var i = 0; i < mats.Length; i++) mats[i] = Copy(mats[i], "still", m => m.SetFloat("_WindStrength", 0f));
                r.sharedMaterials = set.woodOnly ? new[] { mats[0] } : mats;
            }
            var group = root.GetComponentInChildren<LODGroup>(true);
            if (group == null) return;
            var lods = group.GetLODs();
            for (var i = 0; i < lods.Length; i++)
                foreach (var r in lods[i].renderers) if (r != null) r.enabled = set.lod < 0 || i == set.lod;
            group.enabled = set.lod < 0;
        }

        static Vector3 V(float[] a) => new Vector3(a[0], a[1], a[2]);

        /// <summary>How the tree stands between shots: the app's own look (leaves, wind, one level forced, the scale
        /// beside it). Shots put their set's look on it and give it back like this.</summary>
        public static ShotSet Rest = new ShotSet();
        public static bool RestScale;
        public static void ApplyRest()
        {
            var root = GameObject.Find(TreeRoot);
            if (root != null) ApplySet(root, Rest);
            TreeLabScale.Show(RestScale);
            ApplyKept(Rest);
            StandKept();
        }

        // ---- the kept tree: a copy of a tree that was shown, standing beside the one shown now ----

        public const string KeptRoot = "TreeLab kept";
        static GameObject kept;
        static readonly List<UnityEngine.Object> keptOwn = new List<UnityEngine.Object>();   // its own meshes and materials
        static readonly Dictionary<MeshRenderer, Material[]> keptMaterials = new Dictionary<MeshRenderer, Material[]>();
        static readonly Dictionary<Material, float> keptWind = new Dictionary<Material, float>();
        static Vector3 forward = Vector3.forward;

        public static bool HasKept => kept != null;
        /// <summary>The way the reader of the scale looks (the last scale's; the kept tree stands across it).</summary>
        public static Vector3 Forward { get { if (TreeLabScale.Built) forward = TreeLabScale.Forward; return forward; } }
        public static Vector3 Right => Vector3.Cross(Vector3.up, Forward);

        /// <summary>The meshes under a root as one box (the meshes' own boxes: a renderer switched off has none).</summary>
        static bool BoxOf(GameObject root, out Bounds box)
        {
            box = default; var any = false;
            foreach (var f in root.GetComponentsInChildren<MeshFilter>(true))
            {
                if (f.sharedMesh == null) continue;
                var t = f.transform; var m = f.sharedMesh.bounds;
                var b = new Bounds(t.TransformPoint(m.center), Vector3.Scale(m.size, t.lossyScale));
                if (any) box.Encapsulate(b); else box = b;
                any = true;
            }
            return any;
        }

        /// <summary>The shown tree kept: a copy that takes over the tree's meshes (they are not readable, so a copy of
        /// one would be empty; the shown tree goes on drawing them until the next one comes) and has materials of its
        /// own, so the next tree's coming does not take it away. It stands to the left of the shown tree (of the scale too, while that is on) under its
        /// label, and wears the app's look. One at a time: the one kept before goes.</summary>
        public static void Keep(string label)
        {
            var root = GameObject.Find(TreeRoot);
            if (root == null || root.transform.childCount == 0) throw new Exception("no tree to keep");
            DropKept();
            ApplySet(root, new ShotSet());   // as it was placed: none of a look's copies in the copy
            kept = UnityEngine.Object.Instantiate(root);
            kept.name = KeptRoot;
            var copies = new Dictionary<UnityEngine.Object, UnityEngine.Object>();
            T Own<T>(T o) where T : UnityEngine.Object
            {
                if (o == null) return null;
                if (!copies.TryGetValue(o, out var c)) { copies[o] = c = UnityEngine.Object.Instantiate(o); c.name = o.name; keptOwn.Add(c); }
                return (T)c;
            }
            foreach (var f in kept.GetComponentsInChildren<MeshFilter>(true))
                if (f.sharedMesh != null && own.Remove(f.sharedMesh)) keptOwn.Add(f.sharedMesh);
            foreach (var r in kept.GetComponentsInChildren<MeshRenderer>(true))
            {
                var mats = r.sharedMaterials.Select(Own).ToArray();
                r.sharedMaterials = mats;
                if (mats.Length > 0) keptMaterials[r] = mats;
                foreach (var m in mats) if (m != null && m.HasProperty("_WindStrength")) keptWind[m] = m.GetFloat("_WindStrength");
            }
            // a fade that plays over time starts from nothing under a camera that renders a still picture
            foreach (var g in kept.GetComponentsInChildren<LODGroup>(true)) g.animateCrossFading = false;
            if (BoxOf(kept, out var box) && !string.IsNullOrEmpty(label))
            {
                var size = Mathf.Max(0.08f, box.size.y * 0.03f);
                TreeLabScale.Text(kept.transform, "kept label", label, new Vector3(box.center.x, box.max.y + size * 1.4f, box.center.z), Quaternion.LookRotation(Forward, Vector3.up), size, TextAnchor.MiddleCenter);
            }
            ApplyRest();
        }

        public static void DropKept()
        {
            if (kept != null) { kept.SetActive(false); UnityEngine.Object.Destroy(kept); }
            kept = null;
            // a mesh the shown tree still draws is its own again
            var root = GameObject.Find(TreeRoot);
            var drawn = new HashSet<UnityEngine.Object>(root != null ? root.GetComponentsInChildren<MeshFilter>(true).Select(f => (UnityEngine.Object)f.sharedMesh) : new UnityEngine.Object[0]);
            foreach (var o in keptOwn)
                if (o == null) continue;
                else if (drawn.Contains(o)) own.Add(o);
                else UnityEngine.Object.Destroy(o);
            keptOwn.Clear(); keptMaterials.Clear(); keptWind.Clear();
        }

        /// <summary>A set's look on the kept tree: the wood alone, still, one level.</summary>
        static void ApplyKept(ShotSet set)
        {
            if (kept == null) return;
            foreach (var kv in keptMaterials) if (kv.Key != null) kv.Key.sharedMaterials = set.woodOnly ? new[] { kv.Value[0] } : kv.Value;
            foreach (var kv in keptWind) if (kv.Key != null) kv.Key.SetFloat("_WindStrength", set.still ? 0f : kv.Value);
            var group = kept.GetComponentInChildren<LODGroup>(true);
            if (group == null) return;
            var lods = group.GetLODs();
            var one = set.lod >= 0 && set.lod < lods.Length;
            for (var i = 0; i < lods.Length; i++)
                foreach (var r in lods[i].renderers) if (r != null) r.enabled = !one || i == set.lod;
            group.enabled = !one;
        }

        /// <summary>The kept tree a metre to the left of the shown tree, and of the scale while that is drawn.</summary>
        static void StandKept()
        {
            if (kept == null) return;
            var right = Right;
            var left = 0f;
            var root = GameObject.Find(TreeRoot);
            if (root != null && BoxOf(root, out var shown)) left = Vector3.Dot(shown.center, right) - (Mathf.Abs(right.x) * shown.extents.x + Mathf.Abs(right.z) * shown.extents.z);
            var f = TreeLabScale.Frame;
            if (TreeLabScale.Shown && f != null) left = Mathf.Min(left, Vector3.Dot(V(f.at), right) - f.halfWidth);
            kept.transform.position = Vector3.zero;
            if (!BoxOf(kept, out var box)) return;
            var half = Mathf.Abs(right.x) * box.extents.x + Mathf.Abs(right.z) * box.extents.z;
            kept.transform.position = right * (left - 1f - half - Vector3.Dot(box.center, right));
        }

        /// <summary>The room the shown tree takes seen along Forward, with the kept tree and the scale when asked for:
        /// its middle, half its width and half its height.</summary>
        public static bool Room(bool scale, bool withKept, out Vector3 at, out float halfWidth, out float halfHeight)
        {
            var right = Right;
            float s0 = float.MaxValue, s1 = float.MinValue, y0 = float.MaxValue, y1 = float.MinValue;
            void Add(float s, float half, float lo, float hi) { s0 = Mathf.Min(s0, s - half); s1 = Mathf.Max(s1, s + half); y0 = Mathf.Min(y0, lo); y1 = Mathf.Max(y1, hi); }
            void AddBox(Bounds b, float over) => Add(Vector3.Dot(b.center, right), Mathf.Abs(right.x) * b.extents.x + Mathf.Abs(right.z) * b.extents.z, b.min.y, b.max.y + over);
            var root = GameObject.Find(TreeRoot);
            if (root != null && BoxOf(root, out var shown)) AddBox(shown, 0f);
            if (withKept && kept != null && BoxOf(kept, out var k)) AddBox(k, k.size.y * 0.09f);   // its label over it
            var f = TreeLabScale.Frame;
            if (scale && f != null) Add(Vector3.Dot(V(f.at), right), f.halfWidth, f.at[1] - f.halfHeight, f.at[1] + f.halfHeight);
            at = default; halfWidth = halfHeight = 0f;
            if (s0 > s1) return false;
            at = right * ((s0 + s1) / 2f) + Vector3.up * ((y0 + y1) / 2f);
            halfWidth = (s1 - s0) / 2f; halfHeight = (y1 - y0) / 2f;
            return true;
        }

        /// <summary>The shown tree's box; false with no tree.</summary>
        public static bool TreeBox(out Bounds box) { box = default; var root = GameObject.Find(TreeRoot); return root != null && BoxOf(root, out box); }

        /// <summary>The shown tree and the kept one side by side in one picture without perspective, to `file`.</summary>
        public static ShotOut ComparePicture(string file, int maxPx)
        {
            if (kept == null) throw new Exception("no tree is kept: keep one first");
            TreeLabScale.Show(false);   // the two trees a metre apart, whatever stands between them in the window
            StandKept();
            if (!Room(false, true, out var at, out var halfWidth, out var halfHeight)) throw new Exception("no tree placed");
            halfWidth *= 1.05f; halfHeight *= 1.08f;
            var px = maxPx > 0 ? maxPx : 1600;
            var aspect = Mathf.Clamp(halfWidth / halfHeight, 0.5f, 3f);
            int width = aspect >= 1f ? px : Mathf.RoundToInt(px * aspect), height = aspect >= 1f ? Mathf.RoundToInt(px / aspect) : px;
            var half = Mathf.Max(halfHeight, halfWidth / ((float)width / height));
            var from = at - Forward * 90f;
            var dir = Path.GetDirectoryName(Path.GetFullPath(file));
            var set = new ShotSet { name = "compare", showKept = true, still = true, woodOnly = Rest.woodOnly, lod = Mathf.Max(0, Rest.lod),   // the nearest level unless one is forced
                shots = new[] { new Shot { name = "both", from = new[] { from.x, from.y, from.z }, at = new[] { at.x, at.y, at.z }, width = width, height = height, fov = 30f, ortho = half } } };
            var shot = Shoot(new[] { set }, dir)[0];
            var target = Path.GetFullPath(file).Replace('\\', '/');
            if (!string.Equals(Path.GetFullPath(shot.file), Path.GetFullPath(file), StringComparison.OrdinalIgnoreCase)) { File.Delete(target); File.Move(shot.file, target); shot.file = target; }
            return shot;
        }

        /// <summary>Pictures of one size as one sheet, row by row from the top left, each with its number in its top
        /// left corner (the seed gallery's sheet).</summary>
        public static void Sheet(string[] files, int[] numbers, int columns, string file)
        {
            if (files.Length == 0) throw new Exception("no pictures for a sheet");
            var cells = files.Select(f => { var t = new Texture2D(2, 2, TextureFormat.RGB24, false); t.LoadImage(File.ReadAllBytes(f)); return t; }).ToArray();
            int w = cells[0].width, h = cells[0].height, rows = (cells.Length + columns - 1) / columns;
            var sheet = new Texture2D(columns * w, rows * h, TextureFormat.RGB24, false);
            sheet.SetPixels32(Enumerable.Repeat(new Color32(30, 32, 36, 255), sheet.width * sheet.height).ToArray());
            // digits of 3 by 5 dots
            var digits = new[] { "111101101101111", "010110010010111", "111001111100111", "111001111001111", "101101111001001", "111100111001111", "111100111101111", "111001001001001", "111101111101111", "111101111001111" };
            var dot = Mathf.Max(2, h / 90);
            for (var i = 0; i < cells.Length; i++)
            {
                if (cells[i].width != w || cells[i].height != h) continue;
                int x0 = i % columns * w, y0 = (rows - 1 - i / columns) * h;
                var px = cells[i].GetPixels32();
                var text = numbers[i].ToString();
                int boxW = (text.Length * 4 + 1) * dot, boxH = 7 * dot;
                for (var y = 0; y < boxH; y++) for (var x = 0; x < boxW && x < w; x++) px[(h - 1 - y) * w + x] = new Color32(0, 0, 0, 255);
                for (var c = 0; c < text.Length; c++)
                    for (var dy = 0; dy < 5; dy++) for (var dx = 0; dx < 3; dx++)
                        if (digits[text[c] - '0'][dy * 3 + dx] == '1')
                            for (var yy = 0; yy < dot; yy++) for (var xx = 0; xx < dot; xx++)
                            {
                                int x = (1 + c * 4 + dx) * dot + xx, y = (1 + dy) * dot + yy;
                                if (x < w && y < h) px[(h - 1 - y) * w + x] = new Color32(255, 255, 255, 255);
                            }
                sheet.SetPixels32(x0, y0, w, h, px);
            }
            sheet.Apply();
            Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(file)));
            File.WriteAllBytes(file, sheet.EncodeToPNG());
            foreach (var t in cells) UnityEngine.Object.Destroy(t);
            UnityEngine.Object.Destroy(sheet);
        }

        /// <summary>The level a camera at `from` draws, as the LOD group picks it (a forced level: that one).</summary>
        public static int LevelAt(Vector3 from, float fov)
        {
            var group = GameObject.Find(TreeRoot)?.GetComponentInChildren<LODGroup>(true);
            if (group == null) return -1;
            if (!group.enabled) return Rest.lod;
            var dist = Vector3.Distance(from, group.transform.TransformPoint(group.localReferencePoint));
            var height = group.size * Mathf.Abs(group.transform.lossyScale.y) / (2f * dist * Mathf.Tan(fov * 0.5f * Mathf.Deg2Rad)) * QualitySettings.lodBias;
            var lods = group.GetLODs();
            for (var i = 0; i < lods.Length; i++) if (height >= lods[i].screenRelativeTransitionHeight) return i;
            return lods.Length;
        }

        /// <summary>The lab's camera as TreeLab.Shoot sets it up (also the app's own view).</summary>
        public static void SetUpCamera(Camera cam, float near)
        {
            var hd = cam.GetComponent<HDAdditionalCameraData>() ?? cam.gameObject.AddComponent<HDAdditionalCameraData>();
            hd.antialiasing = HDAdditionalCameraData.AntialiasingMode.SubpixelMorphologicalAntiAliasing;
            cam.nearClipPlane = near > 0f ? near : 0.1f;
            cam.farClipPlane = 2000f;
        }

        /// <summary>Every shot of every set to outDir/<set>-<shot>.png, as TreeLab.Shoot renders them: a camera of the
        /// lab's own, twelve frames for the sky and its ambient light, the picture read back.</summary>
        public static List<ShotOut> Shoot(ShotSet[] sets, string outDir)
        {
            var outs = new List<ShotOut>();
            if (sets == null || sets.Length == 0) return outs;
            if (string.IsNullOrEmpty(outDir)) throw new Exception("shots need outDir");
            var root = GameObject.Find(TreeRoot);
            if (root == null) throw new Exception("no tree placed");
            Directory.CreateDirectory(outDir);
            var go = new GameObject("TreeLab camera");
            var sun = GameObject.Find("TreeLab sun")?.GetComponent<Light>();
            var vol = GameObject.Find("TreeLab volume")?.GetComponent<Volume>();
            GradientSky sky = null;
            if (vol != null) vol.sharedProfile.TryGet(out sky);
            UnityEngine.Rendering.HighDefinition.Fog fog = null;
            if (vol != null) vol.sharedProfile.TryGet(out fog);
            var fog0 = fog != null && fog.enabled.value;
            // bloom comes from HDRP's default profile; an override of the lab's own, held only while a set asks for none
            UnityEngine.Rendering.HighDefinition.Bloom bloom = null;
            var bloomAdded = false;
            if (vol != null && sets.Any(x => x.noBloom) && !vol.sharedProfile.TryGet(out bloom)) { bloom = vol.sharedProfile.Add<UnityEngine.Rendering.HighDefinition.Bloom>(false); bloomAdded = true; }
            var bloomOverride0 = bloom != null && bloom.intensity.overrideState;
            var bloomIntensity0 = bloom != null ? bloom.intensity.value : 0f;
            var shadows0 = sun != null ? sun.shadows : LightShadows.Soft;
            float sun0 = sun != null ? sun.intensity : 0f, sky0 = sky != null ? sky.multiplier.value : 0f;
            var ground = GameObject.Find("TreeLab ground")?.GetComponent<MeshRenderer>();
            var ground0 = ground != null && ground.enabled;
            var group = root.GetComponentInChildren<LODGroup>(true);
            var animated = group != null && group.animateCrossFading;
            try
            {
                var cam = go.AddComponent<Camera>();
                cam.enabled = false;   // drawn by Render() only
                // an animated cross-fade starts from nothing when a still camera jumps to another level
                if (animated) group.animateCrossFading = false;
                foreach (var set in sets)
                {
                    ApplySet(root, set);
                    TreeLabScale.Show(set.showScale);
                    if (kept != null) { kept.SetActive(set.showKept); if (set.showKept) ApplyKept(set); }
                    if (ground != null) ground.enabled = ground0 && !set.hideGround;
                    if (sun != null) { sun.intensity = sun0 * set.sunScale; sun.shadows = set.sunShadows ? shadows0 : LightShadows.None; }
                    if (sky != null) sky.multiplier.value = sky0 * set.skyScale;
                    if (fog != null) fog.enabled.value = fog0 && !set.noFog;
                    if (bloom != null) { bloom.intensity.overrideState = set.noBloom || bloomOverride0; bloom.intensity.value = set.noBloom ? 0f : bloomIntensity0; }
                    SetUpCamera(cam, set.near);
                    foreach (var s in set.shots)
                    {
                        var info = new ShotOut { set = set.name, name = $"{set.name}-{s.name}", width = s.width, height = s.height, lod = set.lod };
                        if (group != null && group.enabled)
                        {
                            var dist = Vector3.Distance(V(s.from), group.transform.TransformPoint(group.localReferencePoint));
                            var size = group.size * Mathf.Abs(group.transform.lossyScale.y);
                            info.screenHeight = size / (2f * dist * Mathf.Tan(s.fov * 0.5f * Mathf.Deg2Rad)) * QualitySettings.lodBias;
                            var lods = group.GetLODs();
                            info.lod = lods.Length;
                            for (var i = 0; i < lods.Length; i++) if (info.screenHeight >= lods[i].screenRelativeTransitionHeight) { info.lod = i; break; }
                        }
                        var rt = new RenderTexture(s.width, s.height, 24, RenderTextureFormat.ARGB32, RenderTextureReadWrite.sRGB) { antiAliasing = 1 };
                        cam.targetTexture = rt;
                        cam.fieldOfView = s.fov;
                        cam.orthographic = s.ortho > 0f;
                        if (s.ortho > 0f) cam.orthographicSize = s.ortho;
                        go.transform.position = V(s.from);
                        go.transform.LookAt(V(s.at));
                        for (var i = 0; i < 12; i++) cam.Render();
                        var prev = RenderTexture.active;
                        RenderTexture.active = rt;
                        var tex = new Texture2D(s.width, s.height, TextureFormat.RGB24, false);
                        tex.ReadPixels(new Rect(0, 0, s.width, s.height), 0, 0);
                        tex.Apply();
                        RenderTexture.active = prev;
                        info.file = Path.Combine(outDir, info.name + ".png").Replace('\\', '/');
                        File.WriteAllBytes(info.file, tex.EncodeToPNG());
                        UnityEngine.Object.Destroy(tex);
                        cam.targetTexture = null;
                        rt.Release();
                        UnityEngine.Object.Destroy(rt);
                        outs.Add(info);
                    }
                }
            }
            finally
            {
                UnityEngine.Object.Destroy(go);
                if (animated && group != null) group.animateCrossFading = true;
                if (sun != null) { sun.intensity = sun0; sun.shadows = shadows0; }
                if (sky != null) sky.multiplier.value = sky0;
                if (fog != null) fog.enabled.value = fog0;
                if (bloom != null) { bloom.intensity.overrideState = bloomOverride0; bloom.intensity.value = bloomIntensity0; if (bloomAdded) vol.sharedProfile.Remove<UnityEngine.Rendering.HighDefinition.Bloom>(); }
                if (ground != null) ground.enabled = ground0;
                if (kept != null) kept.SetActive(true);
                ApplyRest();
            }
            return outs;
        }

        /// <summary>A cut-out picture as the GPU holds it: per mip level, the part of it over the cut-off and its mean
        /// colour (drawn into a target of the level's size and read back, so a compressed picture can be read too).</summary>
        public static string MipCoverage(Texture2D t, float reference)
        {
            var ci = System.Globalization.CultureInfo.InvariantCulture;
            var parts = new List<string>();
            for (int mip = 0, w = t.width, h = t.height; mip < 7 && w >= 8 && h >= 8; mip++, w /= 2, h /= 2)
            {
                var rt = RenderTexture.GetTemporary(w, h, 0, RenderTextureFormat.ARGB32, RenderTextureReadWrite.Linear);
                Graphics.Blit(t, rt);
                var prev = RenderTexture.active;
                RenderTexture.active = rt;
                var o = new Texture2D(w, h, TextureFormat.RGBA32, false, true);
                o.ReadPixels(new Rect(0, 0, w, h), 0, 0);
                RenderTexture.active = prev;
                RenderTexture.ReleaseTemporary(rt);
                var px = o.GetPixels32();
                UnityEngine.Object.Destroy(o);
                long over = 0, r = 0, g = 0, b = 0, a = 0;
                foreach (var c in px) { if (c.a > reference * 255f) { over++; r += c.r; g += c.g; b += c.b; } a += c.a; }
                parts.Add(string.Format(ci, "mip{0} {1}x{2} over={3:0.0000} alpha={4:0.0} rgb={5:0},{6:0},{7:0}", mip, w, h, over / (double)px.Length, a / (double)px.Length, over > 0 ? r / (double)over : 0, over > 0 ? g / (double)over : 0, over > 0 ? b / (double)over : 0));
            }
            return $"{t.format} mips={t.mipmapCount} aniso={t.anisoLevel} filter={t.filterMode} wrap={t.wrapMode} | " + string.Join(" | ", parts);
        }

        /// <summary>What stands in the lab, as text: meshes (attributes, triangles, bounds), the LOD group and every
        /// material value. Two trees that are the same give the same lines (texture names apart).</summary>
        public static string[] Print()
        {
            var root = GameObject.Find(TreeRoot);
            var lines = new List<string>();
            if (root == null) return lines.ToArray();
            var ci = System.Globalization.CultureInfo.InvariantCulture;
            var group = root.GetComponentInChildren<LODGroup>(true);
            if (group != null) lines.Add(string.Format(ci, "lod size={0:0.####} transitions={1} fade={2}{3}", group.size, string.Join(",", group.GetLODs().Select(l => l.screenRelativeTransitionHeight.ToString("0.#####", ci))), group.fadeMode, group.animateCrossFading ? " animated" : ""));
            var mats = new List<Material>();
            foreach (var mf in root.GetComponentsInChildren<MeshFilter>(true))
            {
                var mesh = mf.sharedMesh;
                var r = mf.GetComponent<MeshRenderer>();
                if (mesh == null || r == null) continue;
                var b = mesh.bounds;
                lines.Add(string.Format(ci, "mesh {0} vertices={1} triangles={2} min={3:0.###},{4:0.###},{5:0.###} max={6:0.###},{7:0.###},{8:0.###} shadows={9} motion={10} attributes={11}",
                    mf.name, mesh.vertexCount, string.Join("+", Enumerable.Range(0, mesh.subMeshCount).Select(i => (mesh.GetSubMesh(i).indexCount / 3).ToString())),
                    b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z, r.shadowCastingMode, r.motionVectorGenerationMode,
                    string.Join(" ", mesh.GetVertexAttributes().Where(a => a.attribute != VertexAttribute.TexCoord1 && a.attribute != VertexAttribute.TexCoord2).Select(a => $"{a.attribute}:{a.format}x{a.dimension}"))));
                foreach (var m in r.sharedMaterials) if (m != null && !mats.Contains(m)) mats.Add(m);
            }
            foreach (var m in mats)
            {
                var s = m.shader;
                var values = new List<string>();
                for (var i = 0; i < s.GetPropertyCount(); i++)
                {
                    var n = s.GetPropertyName(i);
                    switch (s.GetPropertyType(i))
                    {
                        case ShaderPropertyType.Texture: { var t = m.GetTexture(n); values.Add($"{n}={(t != null ? $"{t.width}x{t.height}" : "none")}"); break; }
                        case ShaderPropertyType.Color: case ShaderPropertyType.Vector: { var v = m.GetVector(n); values.Add(string.Format(ci, "{0}={1:0.####},{2:0.####},{3:0.####},{4:0.####}", n, v.x, v.y, v.z, v.w)); break; }
                        default: values.Add(string.Format(ci, "{0}={1:0.####}", n, m.GetFloat(n))); break;
                    }
                }
                if (m.name.Contains("Leaves") && m.GetTexture("_BaseColorMap") is Texture2D atlas) lines.Add("atlas " + MipCoverage(atlas, 0.4f));
                lines.Add($"material {(m.name.Contains("Bark") ? "bark" : m.name.Contains("Leaves") ? "leaves" : m.name)} shader={s.name} keywords={string.Join(" ", m.shaderKeywords.OrderBy(k => k))} instancing={m.enableInstancing} queue={m.renderQueue} {string.Join(" ", values)}");
            }
            return lines.ToArray();
        }
    }
}
