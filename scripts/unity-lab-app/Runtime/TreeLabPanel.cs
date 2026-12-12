// Tree lab app: the panel in the app's own window (run-time UI Toolkit). Species, preset and seed, then the sliders
// as the generator's control list has them (packages/trees/controls.ts, delivered as data by the generator program:
// a new slider there appears here by itself), the lab's views, the tree's numbers and Save.
// A change is sent when the pointer is let go, never while a slider is dragged; the newest change wins.
// The rest of the window is the lab's view: drag turns it, shift-drag or right-drag lifts it, the wheel moves it
// nearer.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace TreeTool.LabApp
{
    [Serializable] class SpeciesInfo { public string id, name; public string[] presets; }
    [Serializable] class Control { public string path, label, hint; public float min, max, step; }
    [Serializable] class ControlGroup { public string title; public Control[] controls; }
    [Serializable] class ViewInfo { public string view, set, shot; public float fov; public float[] from, at; }
    [Serializable] class ControlList { public SpeciesInfo[] species; public ControlGroup[] groups; public ViewInfo[] views; }
    [Serializable] class PathValue { public string path; public float value; }
    [Serializable] class ValuesReply { public PathValue[] controls; }
    [Serializable] class SaveReply { public bool ok; public string error, folder; }

    public class TreeLabPanel : MonoBehaviour
    {
        const float Width = 380f;
        static readonly CultureInfo CI = CultureInfo.InvariantCulture;

        TreeLabApp app;
        UIDocument doc;
        ControlList list;
        DropdownField speciesField, presetField, viewField;
        IntegerField seedField;
        TextField nameField;
        Label status, saved;
        readonly Dictionary<string, Slider> sliders = new Dictionary<string, Slider>();
        readonly Dictionary<string, float> defaults = new Dictionary<string, float>();
        readonly Dictionary<string, float> steps = new Dictionary<string, float>();
        readonly HashSet<string> touched = new HashSet<string>();
        bool built, dirty, loading;

        public void Open(TreeLabApp app, PanelSettings settings)
        {
            this.app = app;
            doc = gameObject.AddComponent<UIDocument>();
            doc.panelSettings = settings;
            app.Shown += OnShown;
        }

        void Update()
        {
            if (!built && app.ControlsJson != null) Build();
            if (built && dirty && !Held() && !loading) { dirty = false; app.ShowLatest(RecipeJson()); status.text = "making the tree ..."; }
        }

        string Species => list.species[Mathf.Max(0, speciesField.index)].id;

        string RecipeJson()
        {
            var set = new List<string>();
            // only what was moved by hand: a preset's own value may lie off a slider's steps or outside its range
            foreach (var kv in sliders)
                if (touched.Contains(kv.Key) && defaults.TryGetValue(kv.Key, out var d) && Mathf.Abs(kv.Value.value - d) > steps[kv.Key] * 0.01f)
                    set.Add(TreeLabApp.Quote(kv.Key) + ":" + kv.Value.value.ToString("0.######", CI));
            return "{\"species\":" + TreeLabApp.Quote(Species) + ",\"preset\":" + TreeLabApp.Quote(presetField.value) + ",\"seed\":" + Mathf.Max(0, seedField.value) + ",\"set\":{" + string.Join(",", set) + "}}";
        }

        /// <summary>A slider or button is held: a control keeps the pointer for as long as it is pressed (the release
        /// goes to that control alone, so the panel's root never hears of it).</summary>
        bool Held()
        {
            var p = doc.rootVisualElement.panel;
            if (p == null) return false;
            if (p.GetCapturingElement(PointerId.mousePointerId) != null) return true;
            for (var i = 0; i < PointerId.touchPointerCount; i++) if (p.GetCapturingElement(PointerId.touchPointerIdBase + i) != null) return true;
            return false;
        }

        /// <summary>Presses the panel has seen (in /status: tells a panel that gets no pointer from one nobody has touched).</summary>
        public static int PointerDowns;

        void Build()
        {
            built = true;
            list = JsonUtility.FromJson<ControlList>(app.ControlsJson);
            var root = doc.rootVisualElement;
            root.style.flexDirection = FlexDirection.Row;
            root.StretchToParentSize();
            root.RegisterCallback<PointerDownEvent>(_ => PointerDowns++, TrickleDown.TrickleDown);

            // the lab's view: the window behind the panel
            var viewArea = new VisualElement { name = "view" };
            viewArea.style.flexGrow = 1;
            viewArea.pickingMode = PickingMode.Position;
            viewArea.style.backgroundColor = new Color(0f, 0f, 0f, 0.004f);   // something to hit: the event system passes over what draws nothing
            Vector2 last = default; var turning = false;
            viewArea.RegisterCallback<PointerDownEvent>(e => { turning = true; last = e.position; viewArea.CapturePointer(e.pointerId); });
            viewArea.RegisterCallback<PointerUpEvent>(e => { turning = false; viewArea.ReleasePointer(e.pointerId); });
            viewArea.RegisterCallback<PointerMoveEvent>(e =>
            {
                if (!turning) return;
                Vector2 now = e.position, d = now - last;
                last = now;
                if (e.shiftKey || e.pressedButtons == 2) app.viewAt += Vector3.up * d.y * app.viewDistance * 0.0015f;
                else { app.viewYaw += d.x * 0.3f; app.viewPitch = Mathf.Clamp(app.viewPitch + d.y * 0.3f, -89f, 89f); }
            });
            viewArea.RegisterCallback<WheelEvent>(e => app.viewDistance = Mathf.Clamp(app.viewDistance * (1f + e.delta.y * 0.08f), 0.3f, 400f));
            root.Add(viewArea);

            var panel = new ScrollView(ScrollViewMode.Vertical) { name = "panel" };
            panel.style.width = Width; panel.style.flexShrink = 0;
            panel.style.backgroundColor = new Color(0.13f, 0.14f, 0.16f, 0.96f);
            panel.style.paddingLeft = panel.style.paddingRight = 10; panel.style.paddingTop = 8;
            root.Add(panel);

            panel.RegisterCallback<GeometryChangedEvent>(_ => panel.Query<Label>().ForEach(l => { if (l.resolvedStyle.color.grayscale < 0.5f) l.style.color = new Color(0.86f, 0.88f, 0.9f); }));
            var title = new Label("Tree lab");
            title.style.fontSize = 18; title.style.unityFontStyleAndWeight = FontStyle.Bold; title.style.color = Color.white; title.style.marginBottom = 6;
            panel.Add(title);

            speciesField = new DropdownField("Species", list.species.Select(s => s.name).ToList(), Mathf.Max(0, Array.FindIndex(list.species, s => s.id == "park-broadleaf")));
            presetField = new DropdownField("Preset", new List<string>(), 0);
            seedField = new IntegerField("Seed") { value = 1, isDelayed = true };
            var another = new Button(() => { seedField.value = UnityEngine.Random.Range(1, 100000); }) { text = "Another" };
            var seedRow = new VisualElement();
            seedRow.style.flexDirection = FlexDirection.Row;
            seedField.style.flexGrow = 1;
            seedRow.Add(seedField); seedRow.Add(another);
            panel.Add(speciesField); panel.Add(presetField); panel.Add(seedRow);
            speciesField.RegisterValueChangedCallback(_ => { FillPresets(); LoadValues(); });
            presetField.RegisterValueChangedCallback(_ => LoadValues());
            seedField.RegisterValueChangedCallback(_ => dirty = true);

            viewField = new DropdownField("View", list.views.Select(v => v.view).ToList(), 0);
            viewField.RegisterValueChangedCallback(_ => Look());
            panel.Add(viewField);

            status = new Label("starting ...");
            status.style.whiteSpace = WhiteSpace.Normal; status.style.color = new Color(0.82f, 0.86f, 0.9f); status.style.fontSize = 11;
            status.style.marginTop = 6; status.style.marginBottom = 6;
            panel.Add(status);

            var first = true;
            foreach (var g in list.groups)
            {
                var fold = new Foldout { text = g.title, value = first };
                first = false;
                foreach (var c in g.controls)
                {
                    var s = new Slider(c.label, c.min, c.max) { showInputField = true, tooltip = c.hint };
                    var path = c.path; var step = c.step > 0 ? c.step : (c.max - c.min) / 100f;
                    steps[path] = step;
                    s.RegisterValueChangedCallback(e =>
                    {
                        if (loading) return;
                        var snapped = Mathf.Round(e.newValue / step) * step;
                        if (Mathf.Abs(snapped - e.newValue) > step * 0.001f) { s.SetValueWithoutNotify(snapped); }
                        touched.Add(path);
                        dirty = true;
                    });
                    sliders[path] = s;
                    fold.Add(s);
                }
                panel.Add(fold);
            }

            var reset = new Button(() => { loading = true; touched.Clear(); foreach (var kv in sliders) if (defaults.TryGetValue(kv.Key, out var d)) kv.Value.SetValueWithoutNotify(d); loading = false; dirty = true; }) { text = "Reset sliders" };
            panel.Add(reset);
            nameField = new TextField("Save as") { value = "" };
            var save = new Button(Save) { text = "Save tree" };
            saved = new Label("");
            saved.style.whiteSpace = WhiteSpace.Normal; saved.style.color = new Color(0.82f, 0.86f, 0.9f); saved.style.fontSize = 11; saved.style.marginBottom = 12;
            panel.Add(nameField); panel.Add(save); panel.Add(saved);

            FillPresets();
            Look();
            LoadValues();
        }

        void FillPresets()
        {
            var sp = list.species[Mathf.Max(0, speciesField.index)];
            presetField.choices = sp.presets.ToList();
            presetField.SetValueWithoutNotify(sp.presets.Length > 0 ? sp.presets[0] : "");
        }

        void Look()
        {
            var v = list.views[Mathf.Max(0, viewField.index)];
            app.LookFrom(new Vector3(v.from[0], v.from[1], v.from[2]), new Vector3(v.at[0], v.at[1], v.at[2]), v.fov);
        }

        /// <summary>The preset's own values onto the sliders (a species without a number leaves its slider greyed).</summary>
        void LoadValues()
        {
            loading = true;
            var recipe = "{\"species\":" + TreeLabApp.Quote(Species) + ",\"preset\":" + TreeLabApp.Quote(presetField.value) + ",\"seed\":" + Mathf.Max(0, seedField.value) + ",\"set\":{}}";
            app.Values(recipe, json =>
            {
                var v = JsonUtility.FromJson<ValuesReply>(json);
                defaults.Clear();
                touched.Clear();
                foreach (var c in v.controls ?? new PathValue[0]) defaults[c.path] = c.value;
                foreach (var kv in sliders)
                {
                    var has = defaults.TryGetValue(kv.Key, out var d);
                    kv.Value.SetEnabled(has);
                    if (has) kv.Value.SetValueWithoutNotify(d);
                }
                loading = false;
                dirty = true;
            });
        }

        void OnShown(ShowResult r)
        {
            if (status == null) return;
            if (!r.ok) { status.text = "error: " + r.error; return; }
            var ms = r.ms;
            status.text = string.Format(CI, "release to picture {0:0} ms: generator {1:0}, tangents {2:0}, pack + pipe {3:0}, wait {4:0}, textures {5:0}, meshes {6:0}, frame {7:0}\n{8}\nheight {9:0.0} m, {10:0.0} MB of mesh",
                ms.total, ms.generator, ms.tangents, ms.pack + ms.pipe, ms.wait, ms.textures + ms.materials, ms.meshes + ms.objects, ms.frame,
                string.Join("  ", (r.levels ?? new Level[0]).Select(l => $"{l.name} {l.total} ({l.wood} wood, {l.leaves} leaves)")), r.heightM, r.bytes / 1048576f);
        }

        void Save()
        {
            var name = string.IsNullOrWhiteSpace(nameField.value) ? Species.Replace('-', '_') : nameField.value.Trim();
            var folder = Path.Combine(Path.GetDirectoryName(Application.dataPath), "saved", name).Replace('\\', '/');
            saved.text = "saving ...";
            app.Save(RecipeJson(), folder, "", json =>
            {
                var r = JsonUtility.FromJson<SaveReply>(json);
                saved.text = r.ok ? "saved " + r.folder + "\ncopy " + folder + "/TreeTool into a Unity 6 HDRP project's Assets and run Tools > Tree Tool > Build trees" : "error: " + r.error;
            });
        }
    }
}
