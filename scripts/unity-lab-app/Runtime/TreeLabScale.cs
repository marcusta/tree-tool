// What stands beside the tree for scale, drawn at run time: the lab's overlay (scripts/lab-scale.ts lays it out,
// scripts/lab-app/scale.ts sends it with every tree) as "TreeLab scale": a staff in bands, a person 1.80 m tall,
// lines with labels, a bar as wide as the crown and a panel of numbers. The run-time twin of BuildScale in
// scripts/unity-lab/Editor/TreeLab.cs: the same solids and texts, made without the editor (the solids' meshes and the
// font are Unity's built-in ones, the materials copies of the lab ground's material).
// The app shows it while its Scale switch is on; shots draw it only for a set with showScale.
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace TreeTool.LabApp
{
    public static class TreeLabScale
    {
        public const string Root = "TreeLab scale";
        static GameObject root;
        static readonly Dictionary<string, Material> materials = new Dictionary<string, Material>();
        static readonly Dictionary<string, Mesh> meshes = new Dictionary<string, Mesh>();
        static Font font;

        public static bool Built => root != null;
        /// <summary>The room the built overlay takes and the way its reader looks (null with none).</summary>
        public static ScaleFrame Frame { get; private set; }
        public static Vector3 Forward { get; private set; }
        public static bool Shown => root != null && root.activeSelf;
        public static void Show(bool on) { if (root != null && root.activeSelf != on) root.SetActive(on); }
        public static void Clear() { if (root != null) Object.Destroy(root); root = null; Frame = null; }

        static Vector3 V(float[] a) => new Vector3(a[0], a[1], a[2]);

        static Material ScaleMaterial(string color)
        {
            if (materials.TryGetValue(color, out var mat) && mat != null) return mat;
            var ground = GameObject.Find("TreeLab ground")?.GetComponent<MeshRenderer>();
            if (ground == null || ground.sharedMaterial == null) throw new System.Exception("no lab ground to copy a material from");
            mat = new Material(ground.sharedMaterial) { name = "TreeLab scale " + color };
            Color c;
            switch (color)
            {
                case "red": c = new Color(0.72f, 0.07f, 0.05f); break;
                case "white": c = new Color(0.88f, 0.88f, 0.85f); break;
                case "yellow": c = new Color(0.95f, 0.72f, 0.04f); break;
                case "figure": c = new Color(0.20f, 0.27f, 0.42f); break;
                default: c = new Color(0.03f, 0.03f, 0.03f); break;
            }
            if (mat.HasProperty("_BaseColorMap")) mat.SetTexture("_BaseColorMap", null);
            mat.SetColor("_BaseColor", c);
            mat.SetFloat("_Smoothness", 0.1f);
            materials[color] = mat;
            return mat;
        }

        static Mesh BuiltIn(string name)
        {
            if (!meshes.TryGetValue(name, out var mesh) || mesh == null) meshes[name] = mesh = Resources.GetBuiltinResource<Mesh>(name + ".fbx");
            return mesh;
        }

        static GameObject Solid(string mesh, Transform parent, string name, Vector3 at, Quaternion rot, Vector3 size, Material mat)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            go.transform.SetPositionAndRotation(at, rot);
            go.transform.localScale = size;
            go.AddComponent<MeshFilter>().sharedMesh = BuiltIn(mesh);
            var r = go.AddComponent<MeshRenderer>();
            r.sharedMaterial = mat;
            r.shadowCastingMode = ShadowCastingMode.Off;   // nothing here shades the tree
            return go;
        }

        internal static void Text(Transform parent, string name, string text, Vector3 at, Quaternion rot, float size, TextAnchor anchor)
        {
            if (font == null) font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            go.transform.SetPositionAndRotation(at, rot);
            var tm = go.AddComponent<TextMesh>();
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

        /// <summary>The overlay as objects, in place of the one that stood there; hidden until Show(true).</summary>
        public static void Build(Overlay o, ScaleFrame frame = null)
        {
            Clear();
            if (o == null || o.forward == null || o.forward.Length != 3) return;
            Frame = frame != null && frame.at != null && frame.at.Length == 3 ? frame : null;
            Forward = V(o.forward).normalized;
            root = new GameObject(Root);
            var t = root.transform;
            var forward = V(o.forward).normalized;
            var face = Quaternion.LookRotation(forward, Vector3.up);
            var k = 0;
            foreach (var b in o.bars ?? new ScaleBar[0])
            {
                Vector3 from = V(b.from), to = V(b.to), along = to - from;
                if (along.sqrMagnitude < 1e-12f) continue;
                // a slat: its flat side to the reader
                var rot = Quaternion.LookRotation(along.normalized, Mathf.Abs(Vector3.Dot(along.normalized, forward)) > 0.99f ? Vector3.up : -forward);
                Solid("Cube", t, "bar " + k++, (from + to) / 2f, rot, new Vector3(b.width, b.width * 0.3f, along.magnitude), ScaleMaterial(b.color));
            }
            foreach (var p in o.props ?? new ScaleProp[0])
            {
                var at = V(p.at);
                if (p.kind == "ball") { Solid("Sphere", t, "golf ball", at, Quaternion.identity, Vector3.one * p.size, ScaleMaterial("white")); continue; }
                // a person: legs, body, arms and head, `size` tall, facing the reader
                var body = new GameObject("person").transform;
                body.SetParent(t, false);
                body.SetPositionAndRotation(at, face);
                var m = ScaleMaterial("figure");
                var u = p.size / 1.8f;
                void Limb(string n, float x, float y, float thick, float tall) =>
                    Solid("Capsule", body, n, body.TransformPoint(new Vector3(x, y, 0f) * u), face, new Vector3(thick, tall / 2f, thick) * u, m);
                Limb("leg", -0.10f, 0.44f, 0.15f, 0.90f);
                Limb("leg", 0.10f, 0.44f, 0.15f, 0.90f);
                Limb("body", 0f, 1.16f, 0.34f, 0.66f);
                Limb("arm", -0.24f, 1.08f, 0.10f, 0.70f);
                Limb("arm", 0.24f, 1.08f, 0.10f, 0.70f);
                Solid("Sphere", body, "head", body.TransformPoint(new Vector3(0f, 1.68f, 0f) * u), face, Vector3.one * 0.23f * u, m);
            }
            k = 0;
            foreach (var l in o.labels ?? new ScaleLabel[0])
                Text(t, "label " + k++, l.text, V(l.at), face, l.size, l.anchor == "right" ? TextAnchor.MiddleRight : l.anchor == "center" ? TextAnchor.MiddleCenter : TextAnchor.MiddleLeft);
            var panel = o.panel;
            if (panel != null && panel.at != null && panel.at.Length == 3 && panel.keys != null)
            {
                var at = V(panel.at);
                var right = Vector3.Cross(Vector3.up, forward);
                Text(t, "numbers title", panel.title, at, face, panel.size * 1.15f, TextAnchor.UpperLeft);
                // two columns as two texts: every line of the one beside its line of the other
                var rows = at + Vector3.down * panel.size * 1.8f;
                Text(t, "numbers", string.Join("\n", panel.keys), rows, face, panel.size, TextAnchor.UpperLeft);
                Text(t, "numbers values", string.Join("\n", panel.values), rows + right * panel.valueOffset, face, panel.size, TextAnchor.UpperLeft);
            }
            root.SetActive(false);
        }
    }
}
