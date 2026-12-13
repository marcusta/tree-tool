// Tree lab app: the panel in the app's own window (run-time UI Toolkit, looked after by Runtime/TreeLab.uss).
//
//   top bar     species, preset, seed (New seed), Seed gallery; how the last build went; Save tree
//   view        the camera draws only here (TreeLabApp.ViewRect). Over it: the look as chips (Scale, Leaves, Wind,
//               the detail level) and Keep with the kept tree's card (Swap, Drop); Keys and Frame; the view compass:
//               eight sides round the tree, four heights, the distance with steps and a field, where the camera stands
//               in words, and the lab's fixed shots
//   gallery     twelve seeds of the tree on the sliders as a strip under the view; a click takes that seed
//   side panel  a search over the sliders; Size (the measures to ask for, the fit's lines) and the generator's
//               groups of sliders (packages/trees/controls.ts, delivered as data: a new slider appears here by
//               itself), each group a card that opens and says how many of its sliders are changed
//   status bar  every level's triangles, wood and leaves, the level drawn now in bold, the nearest against a budget;
//               Details: the build's times
//   save        a dialog: name, folder (Browse), what is written, a warning before a saved tree is replaced
//
// A slider row: name, slider, value (typed or dragged), unit, reset. Blue: moved by hand (it wins over the fit);
// green: set by the size fit; a size in blue is asked for, its cross lets go of it. A change is sent when the pointer
// is let go, never while a slider is dragged; the newest change wins.
// In the view: drag turns round the tree, the wheel moves nearer, middle-drag slides, shift-drag lifts; the right
// button held flies (W A S D, Q E, Shift, the wheel sets the speed); arrows step 45 degrees round and a height up or
// down; F frames. Hints show when the pointer rests on a control (Unity's own tooltips do not show in a player).
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading;
using UnityEngine;
using UnityEngine.UIElements;

namespace TreeTool.LabApp
{
    [Serializable] class SpeciesInfo { public string id, name; public string[] presets; public bool available; public string[] missing; }
    [Serializable] class Control { public string path, label, hint; public float min, max, step; }
    [Serializable] class ControlGroup { public string title; public Control[] controls; }
    [Serializable] class ViewInfo { public string view, set, shot; public float fov; public float[] from, at; }
    [Serializable] class Question { public string key, label, unit, hint, param; public float min, max, step; }
    [Serializable] class ControlList { public string pictures; public SpeciesInfo[] species; public ControlGroup[] groups; public Question[] questions; public ViewInfo[] views; }
    [Serializable] class PathValue { public string path; public float value; }
    [Serializable] class KeyValue { public string key; public float value; }
    [Serializable] class ValuesReply { public PathValue[] controls; public KeyValue[] sizes; }
    [Serializable] class SaveReply { public bool ok; public string error, folder; }

    enum IconKind { Chevron, Close, Reset, Dice, Grid, Save, Keys, Search, Frame, Folder }

    /// <summary>A small line drawing in the text's colour (the default font has no icons).</summary>
    class TreeLabIcon : VisualElement
    {
        readonly IconKind kind;

        public TreeLabIcon(IconKind kind, float size = 14f)
        {
            this.kind = kind;
            AddToClassList("tl-icon");
            style.width = size; style.height = size;
            pickingMode = PickingMode.Ignore;
            generateVisualContent += Draw;
        }

        void Draw(MeshGenerationContext ctx)
        {
            float w = contentRect.width, h = contentRect.height;
            if (w <= 0f || h <= 0f) return;
            var p = ctx.painter2D;
            var c = resolvedStyle.color;
            p.strokeColor = c; p.fillColor = c;
            p.lineWidth = Mathf.Max(1.3f, w / 11f);
            p.lineCap = LineCap.Round; p.lineJoin = LineJoin.Round;
            Vector2 P(float x, float y) => new Vector2(x * w, y * h);
            void Line(params Vector2[] pts) { p.BeginPath(); p.MoveTo(pts[0]); for (var i = 1; i < pts.Length; i++) p.LineTo(pts[i]); p.Stroke(); }
            void Dot(float x, float y, float r) { p.BeginPath(); p.Arc(P(x, y), r * w, Angle.Degrees(0f), Angle.Degrees(360f)); p.Fill(); }
            switch (kind)
            {
                case IconKind.Chevron: Line(P(0.38f, 0.2f), P(0.68f, 0.5f), P(0.38f, 0.8f)); break;
                case IconKind.Close: Line(P(0.25f, 0.25f), P(0.75f, 0.75f)); Line(P(0.75f, 0.25f), P(0.25f, 0.75f)); break;
                case IconKind.Reset:
                    p.BeginPath(); p.Arc(P(0.5f, 0.52f), 0.31f * w, Angle.Degrees(210f), Angle.Degrees(480f)); p.Stroke();
                    Line(P(0.13f, 0.2f), P(0.21f, 0.42f), P(0.43f, 0.36f));
                    break;
                case IconKind.Dice:
                    Line(P(0.15f, 0.15f), P(0.85f, 0.15f), P(0.85f, 0.85f), P(0.15f, 0.85f), P(0.15f, 0.15f));
                    Dot(0.34f, 0.34f, 0.07f); Dot(0.5f, 0.5f, 0.07f); Dot(0.66f, 0.66f, 0.07f);
                    break;
                case IconKind.Grid:
                    foreach (var (x, y) in new[] { (0.12f, 0.12f), (0.56f, 0.12f), (0.12f, 0.56f), (0.56f, 0.56f) })
                        Line(P(x, y), P(x + 0.32f, y), P(x + 0.32f, y + 0.32f), P(x, y + 0.32f), P(x, y));
                    break;
                case IconKind.Save:
                    Line(P(0.5f, 0.1f), P(0.5f, 0.62f)); Line(P(0.28f, 0.42f), P(0.5f, 0.64f), P(0.72f, 0.42f));
                    Line(P(0.14f, 0.66f), P(0.14f, 0.88f), P(0.86f, 0.88f), P(0.86f, 0.66f));
                    break;
                case IconKind.Keys:
                    Line(P(0.06f, 0.25f), P(0.94f, 0.25f), P(0.94f, 0.78f), P(0.06f, 0.78f), P(0.06f, 0.25f));
                    Dot(0.25f, 0.42f, 0.05f); Dot(0.42f, 0.42f, 0.05f); Dot(0.58f, 0.42f, 0.05f); Dot(0.75f, 0.42f, 0.05f);
                    Line(P(0.3f, 0.62f), P(0.7f, 0.62f));
                    break;
                case IconKind.Search:
                    p.BeginPath(); p.Arc(P(0.42f, 0.42f), 0.27f * w, Angle.Degrees(0f), Angle.Degrees(360f)); p.Stroke();
                    Line(P(0.62f, 0.62f), P(0.88f, 0.88f));
                    break;
                case IconKind.Frame:
                    Line(P(0.12f, 0.36f), P(0.12f, 0.12f), P(0.36f, 0.12f)); Line(P(0.64f, 0.12f), P(0.88f, 0.12f), P(0.88f, 0.36f));
                    Line(P(0.88f, 0.64f), P(0.88f, 0.88f), P(0.64f, 0.88f)); Line(P(0.36f, 0.88f), P(0.12f, 0.88f), P(0.12f, 0.64f));
                    break;
                case IconKind.Folder:
                    Line(P(0.08f, 0.22f), P(0.4f, 0.22f), P(0.5f, 0.34f), P(0.92f, 0.34f), P(0.92f, 0.82f), P(0.08f, 0.82f), P(0.08f, 0.22f));
                    break;
            }
        }
    }

    public class TreeLabPanel : MonoBehaviour
    {
        static readonly CultureInfo CI = CultureInfo.InvariantCulture;
        const string BudgetKey = "treelab.budget", FlySpeedKey = "treelab.flySpeed", UiScaleKey = "treelab.uiScale";
        const string SaveFolderKey = "treelab.saveFolder", OpenAfterKey = "treelab.openAfterSave", OpenKey = "treelab.open.";
        const int GalleryCount = 12;
        static readonly float[] DistanceSteps = { 10f, 30f, 60f, 120f, 150f };
        static readonly float[] UiScales = { 0.8f, 1f, 1.25f, 1.5f, 1.75f };

        TreeLabApp app;
        UIDocument doc;
        ControlList list;
        SpeciesInfo[] leftOut = new SpeciesInfo[0];
        bool built, dirty, loading, marksDirty;

        /// <summary>One slider of the panel: a size question or a generator parameter.</summary>
        class Row
        {
            public string key, label;
            public float step;
            public VisualElement el;
            public Label name;
            public Slider slider;
            public FloatField field;
            public Group group;
            public bool question;
            public float Value => slider.value;
            public void Set(float v) { slider.SetValueWithoutNotify(v); field.SetValueWithoutNotify(slider.value); }
        }

        class Group
        {
            public string title;
            public VisualElement box, body;
            public Label pill;
            public Button reset;
            public TreeLabIcon chevron;
            public bool open;
            public readonly List<Row> rows = new List<Row>();
        }

        readonly List<Group> groups = new List<Group>();
        readonly Dictionary<string, Row> sliders = new Dictionary<string, Row>();
        readonly Dictionary<string, Row> questions = new Dictionary<string, Row>();
        readonly Dictionary<string, float> defaults = new Dictionary<string, float>();
        readonly HashSet<string> touched = new HashSet<string>();
        readonly HashSet<string> asked = new HashSet<string>();
        HashSet<string> derivedShown = new HashSet<string>();

        // top bar
        DropdownField speciesField, presetField;
        IntegerField seedField;
        VisualElement stateBox, stateDot;
        Label stateText;
        enum State { Busy, Ok, Error }
        State state = State.Busy;

        // the view and what lies over it
        VisualElement root, viewArea, keysSheet, detailsSheet, keptCard, compass, modal;
        Button scaleChip, leavesChip, windChip, swapButton;
        DropdownField levelField, shotField;
        Label keptLabel, whereName, whereCamera, compassFront, details, tip;
        FloatField distanceField;
        readonly Dictionary<string, Button> sideDots = new Dictionary<string, Button>();
        readonly Dictionary<string, Button> heightButtons = new Dictionary<string, Button>();
        readonly List<Button> distanceButtons = new List<Button>();
        readonly List<Button> scaleButtons = new List<Button>();
        float compassSide, compassOver;
        bool compassAimed;
        Vector3 shotFrom;
        bool flying, flyLocked;
        Vector2 flyFrom;
        float flySpeed, nextViewCheck, nextLevelCheck;

        // the side panel
        TextField searchField;
        Label fitLabel;

        // the status bar
        VisualElement levelsRow;
        IntegerField budgetField;
        Label overLabel;
        readonly List<VisualElement> levelEls = new List<VisualElement>();
        Level[] shownLevels = new Level[0];
        float shownHeight;

        // the gallery
        VisualElement gallery, galleryCells;
        Label galleryTitle;
        readonly List<Texture2D> galleryTextures = new List<Texture2D>();
        readonly Dictionary<int, VisualElement> galleryThumbs = new Dictionary<int, VisualElement>();
        int galleryFrom, galleryRun;

        // keep and compare
        /// <summary>What the panel asks for: the tree on its sliders, to put back later.</summary>
        class PanelState { public int species; public string preset; public int seed; public Dictionary<string, float> touched, asked; }
        PanelState keptState;
        Dictionary<string, float> pendingTouched;

        // the save dialog
        TextField saveName, saveFolder;
        Label saveWhat, saveWarn, saveMsg;
        Toggle openAfter;
        Button saveOk, saveCancel, saveOpen, browseButton;
        bool saving;
        string savedFolder;
        volatile string browsed;

        // the hint under the pointer
        VisualElement tipOwner;
        Vector2 tipAt;
        float tipSince;
        bool tipShown;

        /// <summary>Presses the panel has seen (in /status: tells a panel that gets no pointer from one nobody has touched).</summary>
        public static int PointerDowns;

        public void Open(TreeLabApp app, PanelSettings settings)
        {
            this.app = app;
            doc = gameObject.AddComponent<UIDocument>();
            doc.panelSettings = settings;
            ApplyUiScale();
            app.Shown += OnShown;
        }

        /// <summary>The panel as large on the screen as the screen's own scaling says (a 4K screen at 150 % shows it half
        /// as large again), times the size picked under Keys.</summary>
        void ApplyUiScale()
        {
            var s = doc.panelSettings;
            if (s == null) return;
            s.scaleMode = PanelScaleMode.ConstantPhysicalSize;
            s.fallbackDpi = 96f;
            s.referenceDpi = 96f / Mathf.Clamp(PlayerPrefs.GetFloat(UiScaleKey, 1f), 0.5f, 3f);
        }

        // ---- every frame ----

        void Update()
        {
            if (!built && app.ControlsJson != null) Build();
            if (!built) return;
            if (dirty && !Held() && !loading)
            {
                dirty = false;
                app.CancelGallery();
                app.ShowLatest(RecipeJson(), SizeJson());
                SetState(State.Busy, "Building the tree ...");
                MarkSeed();
            }
            if (marksDirty) { marksDirty = false; UpdateMarks(); }
            if (browsed != null) { var b = browsed; browsed = null; browseButton.SetEnabled(true); if (b != "") { saveFolder.value = b; CheckSave(); } }
            if (state == State.Busy) stateDot.style.opacity = 0.35f + 0.65f * Mathf.Abs(Mathf.Sin(Time.unscaledTime * 4f));
            TipStep();

            if (Time.unscaledTime > nextLevelCheck)
            {
                // the level the window draws now, in bold in the status bar
                nextLevelCheck = Time.unscaledTime + 0.25f;
                var drawn = app.ViewLevel;
                for (var i = 0; i < levelEls.Count; i++) levelEls[i].EnableInClassList("tl-level--drawn", i == drawn);
            }

            var modalOpen = modal.style.display == DisplayStyle.Flex;
            if (flying) FlyStep();
            else if (!modalOpen && TreeLabInput.FramePressed && !Typing()) app.FrameView();
            else if (!modalOpen && TreeLabInput.Arrows is var arrows && arrows != Vector2.zero && (Focused == null || Focused == viewArea))
            {
                // the arrows are a slider's while it has the keys
                if (arrows.x != 0f) app.StandAround(null, null, 0f, 45f * arrows.x);
                if (arrows.y != 0f) app.StepHeight((int)arrows.y);
            }

            if (Time.unscaledTime > nextViewCheck)
            {
                nextViewCheck = Time.unscaledTime + 0.1f;
                ShowWhere();
            }
        }

        /// <summary>Where the camera stands: the compass, the lit height, the distance, in words.</summary>
        void ShowWhere()
        {
            app.StandingNow(out var side, out var over, out var d);
            var aimed = app.Aimed;
            if (Mathf.Abs(side - compassSide) > 0.05f || Mathf.Abs(over - compassOver) > 0.05f || aimed != compassAimed) { compassSide = side; compassOver = over; compassAimed = aimed; compass.MarkDirtyRepaint(); }
            string sideNow = aimed ? app.SideNow : "", heightNow = aimed ? app.HeightNow : "";
            foreach (var kv in sideDots) kv.Value.EnableInClassList("tl-dot--on", kv.Key == sideNow);
            foreach (var kv in heightButtons) kv.Value.EnableInClassList("tl-seg--on", kv.Key == heightNow);
            var dist = app.TreeDistance;
            if (!Within(distanceField)) distanceField.SetValueWithoutNotify(Mathf.Round(dist * 10f) / 10f);
            for (var i = 0; i < distanceButtons.Count; i++) distanceButtons[i].EnableInClassList("tl-seg--on", aimed && Mathf.Abs(dist - DistanceSteps[i]) < 0.05f);
            var name = app.ViewName();
            whereName.text = char.ToUpperInvariant(name[0]) + name.Substring(1);
            whereCamera.text = "Camera " + app.ViewHeight.ToString("0.0", CI) + " m over the ground" + (flying ? ", flying at " + flySpeed.ToString("0.#", CI) + " m/s" : "");
            // a lab shot's name stays while the camera stands where it put it
            if (shotField.index > 0 && (app.ViewFrom - shotFrom).sqrMagnitude > 1e-4f) shotField.SetValueWithoutNotify(shotField.choices[0]);
        }

        // ---- the view flown: the right button held ----

        VisualElement Focused => root.focusController?.focusedElement as VisualElement;
        bool Within(VisualElement e) { for (var f = Focused; f != null; f = f.parent) if (f == e) return true; return false; }
        /// <summary>A text field has the keys.</summary>
        bool Typing() { for (var f = Focused; f != null; f = f.parent) if (f.ClassListContains("unity-base-text-field")) return true; return false; }

        void StartFly()
        {
            flying = app.Flying = true;
            // the pointer stays where it was pressed (not for a state handed in over /input)
            flyLocked = !TreeLabInput.Fed;
            if (flyLocked) { flyFrom = TreeLabInput.Position; UnityEngine.Cursor.lockState = CursorLockMode.Locked; UnityEngine.Cursor.visible = false; }
            HideTip();
        }

        void StopFly()
        {
            flying = app.Flying = false;
            if (flyLocked) { UnityEngine.Cursor.lockState = CursorLockMode.None; UnityEngine.Cursor.visible = true; TreeLabInput.Warp(flyFrom); }
            PlayerPrefs.SetFloat(FlySpeedKey, flySpeed);
            app.OrbitAtTree();
        }

        void FlyStep()
        {
            if (!TreeLabInput.Right) { StopFly(); return; }
            var turn = TreeLabInput.Delta * 0.12f;
            app.TurnInPlace(turn.x, -turn.y);
            var wheel = TreeLabInput.Wheel;
            if (wheel != 0f) flySpeed = Mathf.Clamp(flySpeed * (wheel > 0f ? 1.25f : 0.8f), 0.5f, 100f);
            var move = TreeLabInput.Move;
            if (move != Vector3.zero) app.Fly(move.normalized * flySpeed * (TreeLabInput.Fast ? 4f : 1f) * Time.unscaledDeltaTime);
        }

        // ---- small builders ----

        static VisualElement El(string classes, VisualElement parent = null)
        {
            var e = new VisualElement();
            foreach (var c in classes.Split(' ')) if (c != "") e.AddToClassList(c);
            parent?.Add(e);
            return e;
        }

        static Label Text(string text, string classes, VisualElement parent)
        {
            var l = new Label(text);
            foreach (var c in classes.Split(' ')) if (c != "") l.AddToClassList(c);
            parent?.Add(l);
            return l;
        }

        static Button Btn(string text, Action act, string classes, VisualElement parent, string hint = null, IconKind? icon = null, float iconSize = 14f)
        {
            var b = new Button(act) { tooltip = hint ?? "" };
            foreach (var c in classes.Split(' ')) if (c != "") b.AddToClassList(c);
            if (icon.HasValue)
            {
                b.AddToClassList("tl-iconbutton");
                b.Add(new TreeLabIcon(icon.Value, iconSize));
                if (!string.IsNullOrEmpty(text)) { var l = new Label(text) { pickingMode = PickingMode.Ignore }; b.Add(l); }
                else b.Q<TreeLabIcon>().style.marginRight = 0;
            }
            else b.text = text;
            parent?.Add(b);
            return b;
        }

        /// <summary>A press or a turn of the wheel on this stays here: it does not turn the view.</summary>
        static void Shield(VisualElement e)
        {
            e.RegisterCallback<PointerDownEvent>(ev => ev.StopPropagation());
            e.RegisterCallback<WheelEvent>(ev => ev.StopPropagation());
        }

        static string Fmt(float step)
        {
            var d = 0;
            while (d < 4 && Mathf.Abs(step * Mathf.Pow(10f, d) - Mathf.Round(step * Mathf.Pow(10f, d))) > 1e-3f) d++;
            return d == 0 ? "0" : "0." + new string('#', d);
        }

        static string UnitOf(string path)
        {
            var last = path.Substring(path.LastIndexOf('.') + 1);
            if (last.EndsWith("perM") || last.EndsWith("PerM")) return "/m";
            if (last.EndsWith("Deg")) return "°";
            if (last.EndsWith("M")) return "m";
            return "";
        }

        static string Count(int n) => n.ToString("N0", CI).Replace(",", " ");

        // ---- building the panel ----

        void Build()
        {
            built = true;
            list = JsonUtility.FromJson<ControlList>(app.ControlsJson);
            // only the species whose bark and leaf pictures are here (treegen looks at the files): the others cannot be drawn
            leftOut = list.species.Where(sp => !sp.available).ToArray();
            list.species = list.species.Where(sp => sp.available).ToArray();
            root = doc.rootVisualElement;
            root.StretchToParentSize();
            // on the panel's own root: the dropdown menus open there, beside this document
            var top = root.panel.visualTree;
            top.AddToClassList("tl");
            if (app.panelStyle != null && !top.styleSheets.Contains(app.panelStyle)) top.styleSheets.Add(app.panelStyle);
            root.AddToClassList("tl-root");
            root.RegisterCallback<PointerDownEvent>(_ => { PointerDowns++; HideTip(); }, TrickleDown.TrickleDown);
            root.RegisterCallback<KeyDownEvent>(OnKey, TrickleDown.TrickleDown);
            flySpeed = Mathf.Clamp(PlayerPrefs.GetFloat(FlySpeedKey, 6f), 0.5f, 100f);

            BuildTopBar();
            var middle = El("tl-middle", root);
            var viewCol = El("tl-viewcol", middle);
            BuildView(viewCol);
            BuildGallery(viewCol);
            BuildSide(middle);
            BuildStatusBar();
            BuildSaveDialog();
            BuildTip();

            app.LookChanged += OnLook;
            app.KeptChanged += OnKept;
            OnLook();
            OnKept();
            app.PanelButtons["another"] = NewSeed;
            app.PanelButtons["gallery"] = () => OpenGallery(seedField.value);
            app.PanelButtons["gallery-next"] = () => OpenGallery(galleryFrom + GalleryCount);
            app.PanelButtons["gallery-earlier"] = () => OpenGallery(Mathf.Max(1, galleryFrom - GalleryCount));
            app.PanelButtons["gallery-close"] = CloseGallery;
            app.PanelButtons["keep"] = KeepNow;
            app.PanelButtons["swap"] = Swap;
            app.PanelButtons["drop"] = () => app.DropKept();
            app.PanelButtons["frame"] = () => app.FrameView();
            app.PanelButtons["keys"] = () => ShowHide(keysSheet);
            app.PanelButtons["details"] = () => ShowHide(detailsSheet);
            app.PanelButtons["save"] = OpenSave;
            app.PanelButtons["save-now"] = DoSave;
            app.PanelButtons["save-close"] = CloseSave;

            if (list.species.Length == 0)
            {
                SetState(State.Error, "No species has its pictures here", "Looked for the bark and leaf pictures in " + list.pictures);
                return;
            }
            FillPresets();
            ApplyShot();
            LoadValues();
        }

        void BuildTopBar()
        {
            var bar = El("tl-bar tl-top", root);
            Text("Tree lab", "tl-brand", bar);
            speciesField = new DropdownField(list.species.Select(s => s.name).ToList(), list.species.Length == 0 ? -1 : Mathf.Max(0, Array.FindIndex(list.species, s => s.id == "park-broadleaf")))
            {
                tooltip = "The species whose bark and leaf pictures are here" + (leftOut.Length == 0 ? "" :
                    ". Left out, their pictures missing: " + string.Join(", ", leftOut.Select(s => s.name)) + " (looked for in " + list.pictures + ")"),
            };
            speciesField.style.width = 180;
            bar.Add(speciesField);
            presetField = new DropdownField(new List<string>(), 0) { tooltip = "The species' preset: a starting point for every slider" };
            presetField.style.width = 170;
            bar.Add(presetField);
            Text("Seed", "tl-label-2", bar).style.marginRight = 4;
            seedField = new IntegerField { value = 1, isDelayed = true, tooltip = "The same seed gives the same tree; another seed, another tree of the same kind" };
            seedField.style.width = 76;
            bar.Add(seedField);
            Btn("New seed", NewSeed, "", bar, "A seed picked by chance", IconKind.Dice);
            Btn("Seed gallery", () => OpenGallery(seedField.value), "", bar, "Twelve seeds of this tree as small pictures under the view; click one to take its seed", IconKind.Grid);
            El("tl-spacer", bar);
            stateBox = El("tl-state", bar);
            stateDot = El("tl-state-dot", stateBox);
            stateText = Text("Starting ...", "", stateBox);
            stateBox.style.marginRight = 14;
            Btn("Save tree ...", OpenSave, "tl-primary", bar, "Write the tree for Unity 6: FBX, textures, shader graphs and its recipe (Ctrl+S)", IconKind.Save);
            speciesField.RegisterValueChangedCallback(_ => { FillPresets(); LoadValues(); });
            presetField.RegisterValueChangedCallback(_ => LoadValues());
            seedField.RegisterValueChangedCallback(_ => dirty = true);
        }

        void NewSeed() => seedField.value = UnityEngine.Random.Range(1, 100000);

        void SetState(State s, string text, string hint = null)
        {
            state = s;
            stateBox.EnableInClassList("tl-state--busy", s == State.Busy);
            stateBox.EnableInClassList("tl-state--error", s == State.Error);
            stateDot.style.opacity = 1f;
            stateText.text = text;
            stateBox.tooltip = hint ?? "";
        }

        void BuildView(VisualElement parent)
        {
            viewArea = El("tl-view", parent);
            viewArea.name = "view";
            viewArea.pickingMode = PickingMode.Position;
            viewArea.focusable = true;   // a press in the view takes the keys from the fields: W A S D are the view's then
            Vector2 last = default; var turning = false;
            viewArea.RegisterCallback<PointerDownEvent>(e =>
            {
                viewArea.Focus();
                if (e.button == 1) { if (!flying) StartFly(); return; }
                if (flying) return;
                turning = true; last = e.position; viewArea.CapturePointer(e.pointerId);
            });
            viewArea.RegisterCallback<PointerUpEvent>(e => { if (e.button == 1) return; turning = false; viewArea.ReleasePointer(e.pointerId); });
            viewArea.RegisterCallback<PointerMoveEvent>(e =>
            {
                if (!turning || flying) return;
                Vector2 now = e.position, d = now - last;
                last = now;
                if ((e.pressedButtons & 4) != 0) app.Pan(-d.x * 0.0015f, d.y * 0.0015f);
                else if (e.shiftKey) app.viewAt += Vector3.up * d.y * app.viewDistance * 0.0015f;
                else { app.viewYaw += d.x * 0.3f; app.viewPitch = Mathf.Clamp(app.viewPitch + d.y * 0.3f, -89f, 89f); }
            });
            viewArea.RegisterCallback<WheelEvent>(e => { if (!flying) app.viewDistance = Mathf.Clamp(app.viewDistance * (1f + e.delta.y * 0.08f), 0.3f, 400f); });
            // the fly keys are not the panel's arrows: they move no focus and no slider
            root.RegisterCallback<NavigationMoveEvent>(e => { if (flying || Focused == viewArea) { e.StopPropagation(); root.focusController.IgnoreEvent(e); } }, TrickleDown.TrickleDown);
            // the camera draws in the view alone: the bars and the side panel hide nothing of the tree
            viewArea.RegisterCallback<GeometryChangedEvent>(_ => UpdateViewRect());
            root.RegisterCallback<GeometryChangedEvent>(_ => UpdateViewRect());

            // top left: the look
            var look = El("tl-overlay", viewArea);
            look.style.left = 10; look.style.top = 10; look.style.flexDirection = FlexDirection.Column; look.style.alignItems = Align.FlexStart;
            Shield(look);
            var chips = El("tl-row-h", look);
            scaleChip = Btn("Scale", () => app.SetLook("{\"scale\":" + (!app.Look.scale ? "true" : "false") + "}"), "tl-chip", chips, "A staff in 1 m bands, a person 1.80 m tall, lines at the top, the first branch and the lowest leaves, and the tree's numbers beside it");
            leavesChip = Btn("Leaves", () => app.SetLook("{\"leaves\":" + (!app.Look.leaves ? "true" : "false") + "}"), "tl-chip", chips, "Off: the wood alone");
            windChip = Btn("Wind", () => app.SetLook("{\"wind\":" + (!app.Look.wind ? "true" : "false") + "}"), "tl-chip", chips, "Off: the tree stands still");
            levelField = new DropdownField(new List<string> { "Detail: by distance", "Detail: LOD0 only", "Detail: LOD1 only", "Detail: LOD2 only" }, 0) { tooltip = "One detail level drawn whatever the distance, or the one the distance gives" };
            levelField.AddToClassList("tl-chip-select");
            levelField.style.width = 190; levelField.style.marginRight = 12;
            levelField.RegisterValueChangedCallback(_ => app.SetLook("{\"lod\":" + (levelField.index - 1) + "}"));
            chips.Add(levelField);
            Btn("Keep", KeepNow, "tl-chip", chips, "This tree stays standing beside the ones to come, to compare with");
            keptCard = El("tl-card tl-kept", look);
            keptLabel = Text("", "", keptCard);
            swapButton = Btn("Swap", Swap, "", keptCard, "The kept tree back on the sliders; the one shown now is kept in its place");
            Btn("Drop", () => app.DropKept(), "", keptCard, "The kept tree away");

            // top right: keys and frame
            var corner = El("tl-overlay", viewArea);
            corner.style.right = 10; corner.style.top = 10;
            Shield(corner);
            Btn("Keys", () => ShowHide(keysSheet), "tl-chip", corner, "How to move in the view", IconKind.Keys);
            Btn("Frame", () => app.FrameView(), "tl-chip", corner, "Everything in the lab back in view (F)", IconKind.Frame);
            BuildKeysSheet();

            // bottom left: the view compass
            var card = El("tl-overlay tl-card tl-compass-card", viewArea);
            card.style.left = 10; card.style.bottom = 10;
            Shield(card);
            BuildCompass(card);
            var heights = El("tl-heights", card);
            var heightHints = new Dictionary<string, string>
            {
                ["top"] = "Straight down on the tree", ["high"] = "From 35 degrees above the tree's middle",
                ["level"] = "As high as the tree's middle", ["low"] = "A person's eye: 1.7 m over the ground, looking up at the tree's middle (arrow up and down step the heights)",
            };
            foreach (var h in new[] { "top", "high", "level", "low" })
            {
                var height = h;
                heightButtons[h] = Btn(h == "low" ? "Eye height" : char.ToUpperInvariant(h[0]) + h.Substring(1), () => app.StandAround(null, height, 0f), "", heights, heightHints[h]);
            }
            var where = El("tl-where", card);
            whereName = Text("", "tl-where-name", where);
            var dist = El("tl-row-h tl-dist", where);
            dist.style.marginTop = 4;
            foreach (var m in DistanceSteps)
            {
                var metres = m;
                distanceButtons.Add(Btn(m.ToString("0", CI), () => app.StandAround(null, null, metres), "", dist, string.Format(CI, "The camera {0:0} m from the tree's middle", m)));
            }
            distanceField = new FloatField { isDelayed = true, tooltip = "Metres from the camera to the tree's middle. Type a distance and press Enter to stand that far off" };
            distanceField.AddToClassList("tl-dist-field");
            distanceField.style.marginLeft = 6;
            distanceField.RegisterValueChangedCallback(e => { if (e.newValue > 0f) app.StandAround(null, null, e.newValue); viewArea.Focus(); });
            dist.Add(distanceField);
            Text("m", "tl-label-2", dist);
            whereCamera = Text("", "tl-label-3", where);
            whereCamera.style.marginTop = 4;
            var shots = El("tl-row-h", where);
            shots.style.marginTop = 6;
            Text("Lab shot", "tl-label-2", shots).style.marginRight = 6;
            shotField = new DropdownField(new[] { "none" }.Concat(list.views.Select(v => v.view)).ToList(), list.views.Length > 0 ? 1 : 0) { tooltip = "The camera where one of the lab's fixed shots stands (the pictures an agent takes)" };
            shotField.style.flexGrow = 1;
            shotField.RegisterValueChangedCallback(_ => ApplyShot());
            shots.Add(shotField);

            // bottom right: the build's details
            detailsSheet = El("tl-sheet", viewArea);
            detailsSheet.style.right = 10; detailsSheet.style.bottom = 10; detailsSheet.style.maxWidth = 520;
            detailsSheet.style.display = DisplayStyle.None;
            Shield(detailsSheet);
            Text("The last build", "tl-sheet-title", detailsSheet);
            details = Text("", "tl-label-2", detailsSheet);
            details.style.whiteSpace = WhiteSpace.Normal;
        }

        void UpdateViewRect()
        {
            var r = viewArea.worldBound; var all = root.worldBound;
            if (all.width <= 1f || all.height <= 1f || r.width <= 1f || r.height <= 1f) return;
            TreeLabApp.ViewRect = new Rect((r.xMin - all.xMin) / all.width, 1f - (r.yMax - all.yMin) / all.height, r.width / all.width, r.height / all.height);
        }

        static void ShowHide(VisualElement e) => e.style.display = e.style.display == DisplayStyle.Flex ? DisplayStyle.None : DisplayStyle.Flex;

        /// <summary>The view seen from above, the front at the bottom: the eight sides to stand on, the camera's way.</summary>
        void BuildCompass(VisualElement parent)
        {
            const float size = 104f, r = 40f, c = size / 2f;
            compass = El("tl-compass", parent);
            compass.style.height = size + 14f;
            compass.generateVisualContent += ctx =>
            {
                var p = ctx.painter2D;
                p.lineWidth = 1.5f;
                p.strokeColor = new Color(0.27f, 0.3f, 0.33f);
                p.BeginPath(); p.Arc(new Vector2(c, c), r, Angle.Degrees(0f), Angle.Degrees(360f)); p.Stroke();
                // the camera's way: from where it stands to the tree, grey when it looks past the tree
                var a = compassSide * Mathf.Deg2Rad;
                var at = new Vector2(c + Mathf.Sin(a) * (r - 11f), c + Mathf.Cos(a) * (r - 11f));
                p.strokeColor = compassAimed ? new Color(0.3f, 0.61f, 1f) : new Color(0.55f, 0.58f, 0.62f);
                p.lineWidth = 2.5f;
                p.BeginPath(); p.MoveTo(at); p.LineTo(new Vector2(c, c)); p.Stroke();
                p.fillColor = p.strokeColor;
                p.BeginPath(); p.Arc(at, 3.5f, Angle.Degrees(0f), Angle.Degrees(360f)); p.Fill();
                p.fillColor = new Color(0.42f, 0.64f, 0.31f);
                p.BeginPath(); p.Arc(new Vector2(c, c), 6f, Angle.Degrees(0f), Angle.Degrees(360f)); p.Fill();
            };
            var names = new Dictionary<string, string>
            {
                ["front"] = "Front: where the scale's reader stands", ["front-right"] = "Front-right", ["right"] = "Right", ["back-right"] = "Back-right",
                ["back"] = "Back", ["back-left"] = "Back-left", ["left"] = "Left", ["front-left"] = "Front-left",
            };
            for (var i = 0; i < TreeLabApp.Sides.Length; i++)
            {
                var side = TreeLabApp.Sides[i];
                var a = i * 45f * Mathf.Deg2Rad;
                var dot = Btn("", () => app.StandAround(side, null, 0f), "tl-dot", compass, names[side] + " (arrow left and right step 45 degrees round)");
                dot.style.left = c + Mathf.Sin(a) * r - 8f;
                dot.style.top = c + Mathf.Cos(a) * r - 8f;
                sideDots[side] = dot;
            }
            compassFront = Text("front", "tl-label-3", compass);
            compassFront.style.position = Position.Absolute; compassFront.style.top = size - 2f; compassFront.style.left = 0; compassFront.style.right = 0;
            compassFront.style.unityTextAlign = TextAnchor.MiddleCenter;
        }

        void BuildKeysSheet()
        {
            keysSheet = El("tl-sheet", viewArea);
            keysSheet.style.right = 10; keysSheet.style.top = 46;
            keysSheet.style.display = DisplayStyle.None;
            Shield(keysSheet);
            Text("Moving in the view", "tl-sheet-title", keysSheet);
            foreach (var (key, what) in new[]
            {
                ("Drag", "turn round the tree"), ("Wheel", "nearer and farther"), ("Middle drag", "slide"), ("Shift + drag", "lift"),
                ("Right button held", "fly: W A S D move, Q E down and up,\nShift fast, the wheel sets the speed"),
                ("Arrow left, right", "45 degrees round the tree"), ("Arrow up, down", "a height up or down"),
                ("F", "everything back in view"), ("Ctrl + S", "save the tree"), ("Esc", "close a dialog or this sheet"),
            })
            {
                var row = El("tl-keyrow", keysSheet);
                Text(key, "tl-key", row);
                Text(what, "tl-keywhat", row);
            }
            Text("Interface size", "tl-sheet-title", keysSheet).style.marginTop = 10;
            var sizes = El("tl-row-h tl-dist", keysSheet);
            var now = PlayerPrefs.GetFloat(UiScaleKey, 1f);
            foreach (var s in UiScales)
            {
                var scale = s;
                var b = Btn(Mathf.RoundToInt(s * 100f) + " %", () =>
                {
                    PlayerPrefs.SetFloat(UiScaleKey, scale);
                    ApplyUiScale();
                    foreach (var other in scaleButtons) other.RemoveFromClassList("tl-seg--on");
                    scaleButtons[Array.IndexOf(UiScales, scale)].AddToClassList("tl-seg--on");
                }, "", sizes, "The panel this large, on top of the screen's own scaling");
                b.EnableInClassList("tl-seg--on", Mathf.Abs(s - now) < 0.01f);
                scaleButtons.Add(b);
            }
        }

        void BuildGallery(VisualElement parent)
        {
            gallery = El("tl-gallery", parent);
            gallery.name = "gallery";
            gallery.style.display = DisplayStyle.None;
            var head = El("tl-gallery-head", gallery);
            galleryTitle = Text("", "tl-label-2", head);
            galleryTitle.style.flexGrow = 1;
            Btn("Earlier 12", () => OpenGallery(Mathf.Max(1, galleryFrom - GalleryCount)), "", head);
            Btn("Next 12", () => OpenGallery(galleryFrom + GalleryCount), "", head);
            Btn("", CloseGallery, "tl-ghost", head, "Close the gallery", IconKind.Close);
            var scroll = new ScrollView(ScrollViewMode.Horizontal) { verticalScrollerVisibility = ScrollerVisibility.Hidden };
            gallery.Add(scroll);
            galleryCells = scroll.contentContainer;
            galleryCells.style.flexDirection = FlexDirection.Row;
        }

        void BuildSide(VisualElement parent)
        {
            var side = El("tl-side", parent);
            Shield(side);
            searchField = new TextField { tooltip = "Show only the sliders whose name has these letters" };
            searchField.AddToClassList("tl-search");
            searchField.textEdition.placeholder = "Find a slider";
            searchField.RegisterValueChangedCallback(_ => Filter());
            side.Add(searchField);
            var scroll = new ScrollView(ScrollViewMode.Vertical) { horizontalScrollerVisibility = ScrollerVisibility.Hidden };
            scroll.style.flexGrow = 1;
            side.Add(scroll);

            // the size questions
            var size = MakeGroup("Size", scroll, true);
            foreach (var q in list.questions ?? new Question[0])
            {
                var key = q.key; var step = q.step > 0 ? q.step : 0.5f;
                var row = MakeRow(size, key, q.label, q.hint + " (move it to ask for it; the cross lets go)", q.min, q.max, step, q.unit, true);
                row.slider.RegisterValueChangedCallback(e =>
                {
                    if (loading) return;
                    var snapped = Mathf.Round(e.newValue / step) * step;
                    if (Mathf.Abs(snapped - e.newValue) > step * 0.001f) row.Set(snapped);
                    asked.Add(key); marksDirty = true; dirty = true;
                });
                questions[key] = row;
            }
            fitLabel = Text("", "tl-note", size.body);

            var first = true;
            foreach (var g in list.groups)
            {
                var group = MakeGroup(g.title, scroll, first);
                first = false;
                foreach (var c in g.controls)
                {
                    var path = c.path; var step = c.step > 0 ? c.step : (c.max - c.min) / 100f;
                    var row = MakeRow(group, path, c.label, c.hint, c.min, c.max, step, UnitOf(path), false);
                    row.slider.RegisterValueChangedCallback(e =>
                    {
                        if (loading) return;
                        var snapped = Mathf.Round(e.newValue / step) * step;
                        if (Mathf.Abs(snapped - e.newValue) > step * 0.001f) row.Set(snapped);
                        touched.Add(path); marksDirty = true; dirty = true;
                    });
                    sliders[path] = row;
                }
            }
            var resetAll = Btn("Reset every slider to the preset", ResetAll, "tl-ghost", scroll, "Every slider moved by hand back to the preset's value; the sizes asked for stay", IconKind.Reset);
            resetAll.style.marginLeft = 10; resetAll.style.marginRight = 10; resetAll.style.marginBottom = 12;
            resetAll.style.justifyContent = Justify.Center;
        }

        Group MakeGroup(string title, VisualElement parent, bool openFirst)
        {
            var g = new Group { title = title, open = PlayerPrefs.GetInt(OpenKey + title, openFirst ? 1 : 0) == 1 };
            g.box = El("tl-group", parent);
            var head = El("tl-group-head", g.box);
            g.chevron = new TreeLabIcon(IconKind.Chevron, 12f);
            head.Add(g.chevron);
            Text(title, "tl-group-title", head);
            g.pill = Text("", "tl-pill", head);
            g.reset = Btn("", () => ResetGroup(g), "tl-ghost tl-reset", head, title == "Size" ? "Let go of every size asked for" : "This group's sliders back to the preset", IconKind.Reset, 12f);
            g.reset.RegisterCallback<ClickEvent>(e => e.StopPropagation());
            head.RegisterCallback<ClickEvent>(_ => { g.open = !g.open; PlayerPrefs.SetInt(OpenKey + title, g.open ? 1 : 0); ShowGroup(g); });
            g.body = El("tl-group-body", g.box);
            groups.Add(g);
            ShowGroup(g);
            return g;
        }

        void ShowGroup(Group g)
        {
            var searching = !string.IsNullOrEmpty(searchField?.value);
            var open = g.open || searching;
            g.body.style.display = open ? DisplayStyle.Flex : DisplayStyle.None;
            g.chevron.style.rotate = new Rotate(Angle.Degrees(open ? 90f : 0f));
        }

        Row MakeRow(Group g, string key, string label, string hint, float min, float max, float step, string unit, bool question)
        {
            var row = new Row { key = key, label = label, step = step, group = g, question = question };
            row.el = El("tl-slider-row", g.body);
            row.el.tooltip = hint ?? "";
            row.name = Text(label, "tl-slider-name", row.el);
            row.slider = new Slider(min, max);
            row.el.Add(row.slider);
            row.field = new FloatField { isDelayed = true, formatString = Fmt(step) };
            row.field.AddToClassList("tl-slider-value");
            row.field.RegisterValueChangedCallback(e => row.slider.value = e.newValue);
            row.slider.RegisterValueChangedCallback(e => row.field.SetValueWithoutNotify(row.slider.value));
            row.el.Add(row.field);
            Text(unit ?? "", "tl-slider-unit", row.el);
            var reset = Btn("", () => ResetRow(row), "tl-ghost tl-reset", row.el, question ? "Let go: the size follows the tree again" : "Back to the preset's value", question ? IconKind.Close : IconKind.Reset, 12f);
            g.rows.Add(row);
            return row;
        }

        void ResetRow(Row row)
        {
            if (row.question) asked.Remove(row.key);
            else { touched.Remove(row.key); if (defaults.TryGetValue(row.key, out var d)) row.Set(d); }
            marksDirty = true; dirty = true;
        }

        void ResetGroup(Group g)
        {
            foreach (var row in g.rows)
            {
                if (row.question) asked.Remove(row.key);
                else if (touched.Remove(row.key) && defaults.TryGetValue(row.key, out var d)) row.Set(d);
            }
            marksDirty = true; dirty = true;
        }

        void ResetAll()
        {
            loading = true;
            touched.Clear(); derivedShown.Clear();
            foreach (var kv in sliders) if (defaults.TryGetValue(kv.Key, out var d)) kv.Value.Set(d);
            loading = false;
            marksDirty = true; dirty = true;
        }

        /// <summary>Each row coloured by what it is (moved, asked, set by the fit), each group's count.</summary>
        void UpdateMarks()
        {
            foreach (var g in groups)
            {
                var n = 0;
                foreach (var row in g.rows)
                {
                    var changed = !row.question && touched.Contains(row.key);
                    var isAsked = row.question && asked.Contains(row.key);
                    row.el.EnableInClassList("tl-row--changed", changed);
                    row.el.EnableInClassList("tl-row--asked", isAsked);
                    row.el.EnableInClassList("tl-row--fitted", !row.question && !changed && derivedShown.Contains(row.key));
                    if (changed || isAsked) n++;
                }
                g.pill.text = n == 0 ? "" : g.title == "Size" ? n + " asked" : n + " changed";
                g.pill.style.display = n == 0 ? DisplayStyle.None : DisplayStyle.Flex;
                g.reset.style.visibility = n == 0 ? Visibility.Hidden : Visibility.Visible;
            }
        }

        void Filter()
        {
            var q = (searchField.value ?? "").Trim().ToLowerInvariant();
            foreach (var g in groups)
            {
                var groupHit = q != "" && g.title.ToLowerInvariant().Contains(q);
                var any = false;
                foreach (var row in g.rows)
                {
                    var hit = q == "" || groupHit || row.label.ToLowerInvariant().Contains(q);
                    row.el.EnableInClassList("tl-row--hidden", !hit);
                    any |= hit;
                }
                g.box.style.display = any || q == "" ? DisplayStyle.Flex : DisplayStyle.None;
                ShowGroup(g);
            }
        }

        Label buildLabel;

        /// <summary>Which commit the generator is from, or in amber what of this build is behind the repo and the
        /// picture library (the whole of it, with the command that helps, as the tooltip).</summary>
        void ShowBuild()
        {
            if (buildLabel == null) return;
            buildLabel.text = app.BuildShort;
            buildLabel.tooltip = app.BuildLine;
            buildLabel.EnableInClassList("tl-build--stale", app.BuildStale || app.NewControls);
        }

        void BuildStatusBar()
        {
            var bar = El("tl-bar tl-status", root);
            levelsRow = El("tl-row-h", bar);
            Text("Budget", "tl-label-2", bar).style.marginLeft = 6;
            budgetField = new IntegerField { value = PlayerPrefs.GetInt(BudgetKey, 0), isDelayed = true, tooltip = "Triangles the nearest level (LOD0) may have; 0: no budget" };
            budgetField.AddToClassList("tl-budget");
            budgetField.RegisterValueChangedCallback(e => { PlayerPrefs.SetInt(BudgetKey, Mathf.Max(0, e.newValue)); DrawLevels(); });
            bar.Add(budgetField);
            overLabel = Text("", "tl-over", bar);
            El("tl-spacer", bar);
            buildLabel = Text("", "tl-build", bar);
            app.BuildChanged += ShowBuild;
            ShowBuild();
            Text("wood dark, leaves light", "tl-label-3", bar).style.marginRight = 10;
            Btn("Details", () => ShowHide(detailsSheet), "tl-ghost", bar, "The last build's times and numbers");
        }

        /// <summary>Every level's triangles as a bar, wood dark and leaves light, to the scale of the largest of the
        /// nearest level and the budget; the nearest level red when it is over the budget.</summary>
        void DrawLevels()
        {
            levelsRow.Clear(); levelEls.Clear();
            var budget = Mathf.Max(0, budgetField.value);
            var top = Mathf.Max(1, budget, shownLevels.Length > 0 ? shownLevels.Max(l => l.total) : 1);
            foreach (var l in shownLevels)
            {
                var el = El("tl-level", levelsRow);
                el.tooltip = string.Format(CI, "{0}: {1} triangles, {2} wood and {3} leaves", l.name, Count(l.total), Count(l.wood), Count(l.leaves));
                Text(l.name, "tl-level-name", el);
                var over = budget > 0 && l.name == "LOD0" && l.total > budget;
                var meter = El("tl-meter" + (over ? " tl-meter--over" : ""), el);
                meter.style.width = l.name == "LOD0" ? 140 : 70;
                El("tl-meter-wood", meter).style.width = Length.Percent(100f * l.wood / top);
                El("tl-meter-leaves", meter).style.width = Length.Percent(100f * l.leaves / top);
                if (budget > 0 && l.name == "LOD0") { var mark = El("tl-budget-mark", meter); mark.style.left = Length.Percent(Mathf.Min(99f, 100f * budget / top)); }
                Text(Count(l.total), "tl-level-count", el);
                if (l.name.StartsWith("LOD")) levelEls.Add(el);
            }
            var lod0 = shownLevels.FirstOrDefault(l => l.name == "LOD0");
            overLabel.text = lod0 != null && budget > 0 && lod0.total > budget ? Count(lod0.total - budget) + " over budget" : "";
            nextLevelCheck = 0f;
        }

        // ---- the hint under the pointer ----

        void BuildTip()
        {
            tip = Text("", "tl-tip", root);
            tip.pickingMode = PickingMode.Ignore;
            tip.style.display = DisplayStyle.None;
            tip.RegisterCallback<GeometryChangedEvent>(_ => PlaceTip());
            root.RegisterCallback<PointerMoveEvent>(e =>
            {
                VisualElement owner = null;
                for (var t = e.target as VisualElement; t != null && t != root; t = t.parent) if (!string.IsNullOrEmpty(t.tooltip)) { owner = t; break; }
                tipAt = e.position;
                if (owner != tipOwner) { tipOwner = owner; tipSince = Time.unscaledTime; HideTip(); }
            }, TrickleDown.TrickleDown);
            root.RegisterCallback<PointerLeaveEvent>(_ => { tipOwner = null; HideTip(); });
        }

        void TipStep()
        {
            if (tipShown || tipOwner == null || flying || Time.unscaledTime - tipSince < 0.5f) return;
            tip.text = tipOwner.tooltip;
            tip.style.display = DisplayStyle.Flex;
            tipShown = true;
            PlaceTip();
        }

        void PlaceTip()
        {
            if (!tipShown) return;
            var all = root.layout;
            float w = tip.resolvedStyle.width, h = tip.resolvedStyle.height;
            var x = tipAt.x + 14f; var y = tipAt.y + 20f;
            if (!float.IsNaN(w) && x + w > all.width - 4f) x = Mathf.Max(4f, all.width - w - 4f);
            if (!float.IsNaN(h) && y + h > all.height - 4f) y = Mathf.Max(4f, tipAt.y - h - 8f);
            tip.style.left = x; tip.style.top = y;
        }

        void HideTip()
        {
            if (tip == null) return;
            tipShown = false;
            tip.style.display = DisplayStyle.None;
            tipSince = Time.unscaledTime;
        }

        void OnKey(KeyDownEvent e)
        {
            if (e.keyCode == KeyCode.Escape)
            {
                if (modal.style.display == DisplayStyle.Flex) { if (!saving) CloseSave(); }
                else { keysSheet.style.display = DisplayStyle.None; detailsSheet.style.display = DisplayStyle.None; }
                e.StopPropagation();
            }
            else if (e.keyCode == KeyCode.S && (e.ctrlKey || e.commandKey)) { OpenSave(); e.StopPropagation(); }
            else if ((e.keyCode == KeyCode.Return || e.keyCode == KeyCode.KeypadEnter) && modal.style.display == DisplayStyle.Flex && !saving && savedFolder == null) { DoSave(); e.StopPropagation(); }
        }

        // ---- the save dialog ----

        static string DefaultSaveFolder => Path.Combine(TreeLabApp.AppFolder, "saved").Replace('\\', '/');

        void BuildSaveDialog()
        {
            modal = El("tl-modal", root);
            modal.style.display = DisplayStyle.None;
            Shield(modal);
            var d = El("tl-dialog", modal);
            Text("Save tree", "tl-dialog-title", d);
            Text("Name", "tl-field-name", d);
            saveName = new TextField();
            saveName.RegisterValueChangedCallback(_ => CheckSave());
            d.Add(saveName);
            Text("Folder", "tl-field-name", d);
            var folderRow = El("tl-row-h tl-dialog-row", d);
            saveFolder = new TextField();
            saveFolder.RegisterValueChangedCallback(_ => CheckSave());
            folderRow.Add(saveFolder);
            browseButton = Btn("Browse ...", Browse, "", folderRow, "Pick the folder in Windows' own dialog", IconKind.Folder);
            saveWhat = Text("", "tl-dialog-what", d);
            saveWarn = Text("", "tl-dialog-warn", d);
            saveMsg = Text("", "tl-dialog-done", d);
            var buttons = El("tl-dialog-buttons", d);
            openAfter = new Toggle { text = "Open the folder afterwards", value = PlayerPrefs.GetInt(OpenAfterKey, 1) == 1 };
            openAfter.AddToClassList("tl-check");
            openAfter.RegisterValueChangedCallback(e => PlayerPrefs.SetInt(OpenAfterKey, e.newValue ? 1 : 0));
            buttons.Add(openAfter);
            saveOpen = Btn("Open folder", () => OpenFolder(savedFolder), "", buttons, null, IconKind.Folder);
            saveCancel = Btn("Cancel", CloseSave, "", buttons);
            saveOk = Btn("Save", DoSave, "tl-primary", buttons);
        }

        string SuggestName()
        {
            var height = asked.Contains("heightM") && questions.TryGetValue("heightM", out var q) ? q.Value : shownHeight;
            var name = string.Format(CI, "{0}_{1}_seed{2}{3}", Species, presetField.value, Mathf.Max(0, seedField.value), height > 0f ? "_" + Mathf.RoundToInt(height) + "m" : "");
            foreach (var c in Path.GetInvalidFileNameChars()) name = name.Replace(c, '_');
            return name.Replace(' ', '_');
        }

        string SaveTarget => Path.Combine(saveFolder.value.Trim(), saveName.value.Trim()).Replace('\\', '/');

        void OpenSave()
        {
            if (modal.style.display == DisplayStyle.Flex) return;
            savedFolder = null;
            saveName.SetValueWithoutNotify(SuggestName());
            saveFolder.SetValueWithoutNotify(PlayerPrefs.GetString(SaveFolderKey, DefaultSaveFolder));
            saveMsg.text = ""; saveMsg.style.display = DisplayStyle.None;
            saveOpen.style.display = DisplayStyle.None;
            saveOk.style.display = DisplayStyle.Flex; saveOk.SetEnabled(true);
            saveCancel.text = "Cancel";
            CheckSave();
            modal.style.display = DisplayStyle.Flex;
            HideTip();
            saveName.Focus();
        }

        void CloseSave()
        {
            modal.style.display = DisplayStyle.None;
            viewArea.Focus();
        }

        /// <summary>What Save will write, and a warning when a tree is already saved there.</summary>
        void CheckSave()
        {
            if (saveWhat == null) return;
            var bad = string.IsNullOrWhiteSpace(saveName.value) || saveName.value.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0 || string.IsNullOrWhiteSpace(saveFolder.value);
            saveWhat.text = bad ? "Give the tree a name (letters, digits, - and _) and a folder."
                : "Writes " + SaveTarget + "/: the FBX with its detail levels, the textures, the Tree Tool shader graphs, the script that builds the prefab, and recipe.json (the recipe again, for the lab).";
            var exists = !bad && Directory.Exists(SaveTarget);
            saveWarn.text = exists ? "A tree is already saved under this name. Saving replaces it." : "";
            saveWarn.style.display = exists ? DisplayStyle.Flex : DisplayStyle.None;
            saveOk.text = exists ? "Replace" : "Save";
            saveOk.SetEnabled(!bad && !saving);
        }

        void DoSave()
        {
            if (saving || modal.style.display != DisplayStyle.Flex) return;
            CheckSave();
            if (!saveOk.enabledSelf) return;
            var target = SaveTarget;
            PlayerPrefs.SetString(SaveFolderKey, saveFolder.value.Trim());
            saving = true;
            saveOk.SetEnabled(false);
            saveMsg.RemoveFromClassList("tl-dialog-error"); saveMsg.AddToClassList("tl-dialog-done");
            saveMsg.text = "Saving ..."; saveMsg.style.display = DisplayStyle.Flex;
            app.Save(RecipeJson(), SizeJson(), target, "", json =>
            {
                saving = false;
                var r = JsonUtility.FromJson<SaveReply>(json);
                if (r.ok)
                {
                    savedFolder = target;   // the reply names the tree's own folder deep inside it
                    saveMsg.text = "Saved to " + savedFolder + ".\nTo use it: copy its TreeTool folder into a Unity 6 HDRP project's Assets and run Tools > Tree Tool > Build trees.";
                    saveOk.style.display = DisplayStyle.None;
                    saveOpen.style.display = DisplayStyle.Flex;
                    saveCancel.text = "Close";
                    saveWarn.style.display = DisplayStyle.None;
                    if (openAfter.value) OpenFolder(savedFolder);
                }
                else
                {
                    saveMsg.RemoveFromClassList("tl-dialog-done"); saveMsg.AddToClassList("tl-dialog-error");
                    saveMsg.text = "The tree was not saved: " + r.error;
                    saveOk.SetEnabled(true);
                }
            });
        }

        static bool OnMac => Application.platform == RuntimePlatform.OSXPlayer || Application.platform == RuntimePlatform.OSXEditor;

        /// <summary>The computer's own folder dialog (a player has no editor dialogs), on a thread of its own: Windows' from
        /// PowerShell, the Mac's from AppleScript.</summary>
        void Browse()
        {
            var start = (saveFolder.value ?? "").Trim().Replace('/', '\\').Replace("'", "''");
            browseButton.SetEnabled(false);
            if (OnMac) { BrowseMac((saveFolder.value ?? "").Trim()); return; }
            new Thread(() =>
            {
                var picked = "";
                try
                {
                    var script = "[Console]::OutputEncoding = [Text.Encoding]::UTF8; Add-Type -AssemblyName System.Windows.Forms; " +
                        "$d = New-Object System.Windows.Forms.FolderBrowserDialog; $d.Description = 'Where the tree is saved'; $d.ShowNewFolderButton = $true; " +
                        "$d.SelectedPath = '" + start + "'; $o = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true }; " +
                        "if ($d.ShowDialog($o) -eq 'OK') { [Console]::Out.Write($d.SelectedPath) }";
                    var info = new System.Diagnostics.ProcessStartInfo("powershell.exe", "-NoProfile -STA -Command \"" + script.Replace("\"", "\\\"") + "\"")
                    {
                        UseShellExecute = false, RedirectStandardOutput = true, CreateNoWindow = true, StandardOutputEncoding = Encoding.UTF8,
                    };
                    using (var p = System.Diagnostics.Process.Start(info))
                    {
                        picked = p.StandardOutput.ReadToEnd().Trim();
                        p.WaitForExit();
                    }
                }
                catch (Exception e) { Debug.LogWarning("[TreeLab] folder dialog: " + e.Message); }
                browsed = picked.Replace('\\', '/');
            }) { IsBackground = true, Name = "TreeLab folder dialog" }.Start();
        }

        void BrowseMac(string start)
        {
            new Thread(() =>
            {
                var picked = "";
                try
                {
                    var from = Directory.Exists(start) ? " default location (POSIX file \"" + start.Replace("\\", "\\\\").Replace("\"", "\\\"") + "\")" : "";
                    var script = "POSIX path of (choose folder with prompt \"Where the tree is saved\"" + from + ")";
                    var info = new System.Diagnostics.ProcessStartInfo("/usr/bin/osascript", "-e \"" + script.Replace("\\", "\\\\").Replace("\"", "\\\"") + "\"")
                    {
                        UseShellExecute = false, RedirectStandardOutput = true, CreateNoWindow = true, StandardOutputEncoding = Encoding.UTF8,
                    };
                    using (var p = System.Diagnostics.Process.Start(info))
                    {
                        picked = p.StandardOutput.ReadToEnd().Trim().TrimEnd('/');
                        p.WaitForExit();
                    }
                }
                catch (Exception e) { Debug.LogWarning("[TreeLab] folder dialog: " + e.Message); }
                browsed = picked;
            }) { IsBackground = true, Name = "TreeLab folder dialog" }.Start();
        }

        static void OpenFolder(string folder)
        {
            if (string.IsNullOrEmpty(folder) || !Directory.Exists(folder)) return;
            try
            {
                if (OnMac) System.Diagnostics.Process.Start("/usr/bin/open", "\"" + folder + "\"");
                else System.Diagnostics.Process.Start("explorer.exe", "\"" + folder.Replace('/', '\\') + "\"");
            }
            catch (Exception e) { Debug.LogWarning("[TreeLab] open folder: " + e.Message); }
        }

        // ---- keep and compare ----

        PanelState Snapshot() => new PanelState
        {
            species = Mathf.Max(0, speciesField.index), preset = presetField.value, seed = seedField.value,
            touched = touched.Where(p => sliders.ContainsKey(p)).ToDictionary(p => p, p => sliders[p].Value),
            asked = asked.Where(k => questions.ContainsKey(k)).ToDictionary(k => k, k => questions[k].Value),
        };

        /// <summary>A kept state back on the panel: its species, preset and seed, the sizes it asked for, and (once the
        /// preset's own values are here) the sliders that were moved.</summary>
        void Restore(PanelState st)
        {
            speciesField.SetValueWithoutNotify(list.species[st.species].name);
            FillPresets();
            presetField.SetValueWithoutNotify(st.preset);
            seedField.SetValueWithoutNotify(st.seed);
            asked.Clear();
            foreach (var kv in st.asked) if (questions.TryGetValue(kv.Key, out var q)) { q.Set(kv.Value); asked.Add(kv.Key); }
            pendingTouched = st.touched;
            marksDirty = true;
            LoadValues();
        }

        string KeptName() => "kept: " + presetField.value + " seed " + seedField.value;

        void KeepNow()
        {
            try { keptState = Snapshot(); app.Keep(KeptName()); }
            catch (Exception e) { keptState = null; SetState(State.Error, "Could not keep the tree", e.Message); }
        }

        void Swap()
        {
            if (keptState == null || app.Kept == null) return;
            var theirs = keptState;
            try { keptState = Snapshot(); app.Keep(KeptName()); }
            catch (Exception e) { keptState = theirs; SetState(State.Error, "Could not swap the trees", e.Message); return; }
            Restore(theirs);
        }

        void OnKept()
        {
            if (keptLabel == null) return;
            var k = app.Kept;
            if (k == null) keptState = null;
            keptCard.style.display = k != null ? DisplayStyle.Flex : DisplayStyle.None;
            swapButton.style.display = k != null && keptState != null ? DisplayStyle.Flex : DisplayStyle.None;
            var lod0 = k?.levels?.FirstOrDefault(l => l.name == "LOD0");
            keptLabel.text = k == null ? "" : string.Format(CI, "{0}: {1:0.0} m high{2}{3}", string.IsNullOrEmpty(k.label) ? "Kept" : char.ToUpperInvariant(k.label[0]) + k.label.Substring(1), k.heightM,
                k.built != null && k.built.crownWidthM > 0f ? string.Format(CI, ", {0:0.0} m wide", k.built.crownWidthM) : "",
                lod0 != null ? ", LOD0 " + Count(lod0.total) : "");
        }

        // ---- the seed gallery ----

        /// <summary>The picture of the seed on the seed field framed, the others not.</summary>
        void MarkSeed()
        {
            foreach (var kv in galleryThumbs) kv.Value.EnableInClassList("tl-thumb--on", kv.Key == seedField.value);
        }

        void ClearGallery()
        {
            galleryCells.Clear(); galleryThumbs.Clear();
            foreach (var t in galleryTextures) if (t != null) Destroy(t);
            galleryTextures.Clear();
        }

        void CloseGallery()
        {
            galleryRun++;
            app.CancelGallery();
            ClearGallery();
            gallery.style.display = DisplayStyle.None;
        }

        /// <summary>Twelve seeds from `from` of the tree on the sliders, each picture into the strip as it is there; the
        /// tree on the sliders comes back when they are all in.</summary>
        void OpenGallery(int from)
        {
            if (loading) return;
            var run = ++galleryRun;
            galleryFrom = Mathf.Max(1, from);
            ClearGallery();
            gallery.style.display = DisplayStyle.Flex;
            galleryTitle.text = string.Format(CI, "Seeds {0} to {1}: making them ...", galleryFrom, galleryFrom + GalleryCount - 1);
            dirty = false;
            app.GalleryLatest(RecipeJson(), SizeJson(), galleryFrom, GalleryCount, (p, tex) =>
            {
                if (run != galleryRun) { Destroy(tex); return; }
                galleryTextures.Add(tex);
                var seed = p.seed;
                var cell = Btn("", () => { seedField.value = seed; MarkSeed(); }, "tl-thumb", galleryCells,
                    string.Format(CI, "Seed {0}: {1:0.0} m high, {2:0.0} m wide, LOD0 {3} triangles", p.seed, p.heightM, p.crownWidthM, Count(p.lod0)));
                cell.style.height = 112; cell.style.width = 112f * p.width / Mathf.Max(1, p.height);
                cell.style.backgroundImage = new StyleBackground(tex);
                Text(p.seed.ToString(CI), "tl-thumb-seed", cell).pickingMode = PickingMode.Ignore;
                galleryThumbs[seed] = cell;
                MarkSeed();
            }, (ok, error) =>
            {
                if (run != galleryRun) return;
                galleryTitle.text = error != null ? "The gallery stopped: " + error : string.Format(CI, "Seeds {0} to {1}{2}: click one to take its seed", galleryFrom, galleryFrom + GalleryCount - 1, ok ? "" : " (stopped early)");
                if (ok) dirty = true;   // the tree on the sliders back in the view
            });
        }

        // ---- the look ----

        /// <summary>The chips as the look is now (it may have been set through the API).</summary>
        void OnLook()
        {
            if (scaleChip == null) return;
            var l = app.Look;
            scaleChip.EnableInClassList("tl-chip--on", l.scale);
            leavesChip.EnableInClassList("tl-chip--on", l.leaves);
            windChip.EnableInClassList("tl-chip--on", l.wind);
            levelField.SetValueWithoutNotify(levelField.choices[Mathf.Clamp(l.lod + 1, 0, levelField.choices.Count - 1)]);
            levelField.EnableInClassList("tl-chip--on", l.lod >= 0);
        }

        void ApplyShot()
        {
            if (shotField.index <= 0) return;
            var v = list.views[shotField.index - 1];
            app.LookFrom(new Vector3(v.from[0], v.from[1], v.from[2]), new Vector3(v.at[0], v.at[1], v.at[2]), v.fov);
            shotFrom = app.ViewFrom;
        }

        // ---- the recipe ----

        string Species => list.species[Mathf.Max(0, speciesField.index)].id;

        string RecipeJson()
        {
            var set = new List<string>();
            // only what was moved by hand: a preset's own value may lie off a slider's steps or outside its range
            foreach (var kv in sliders)
                if (touched.Contains(kv.Key) && defaults.TryGetValue(kv.Key, out var d) && Mathf.Abs(kv.Value.Value - d) > kv.Value.step * 0.01f)
                    set.Add(TreeLabApp.Quote(kv.Key) + ":" + kv.Value.Value.ToString("0.######", CI));
            return "{\"species\":" + TreeLabApp.Quote(Species) + ",\"preset\":" + TreeLabApp.Quote(presetField.value) + ",\"seed\":" + Mathf.Max(0, seedField.value) + ",\"set\":{" + string.Join(",", set) + "}}";
        }

        /// <summary>The measures asked for, or null when none is.</summary>
        string SizeJson()
        {
            if (asked.Count == 0) return null;
            return "{" + string.Join(",", asked.Select(key => TreeLabApp.Quote(key) + ":" + questions[key].Value.ToString("0.###", CI))) + "}";
        }

        /// <summary>A slider or button is held: a control keeps the pointer for as long as it is pressed (the release
        /// goes to that control alone, so the panel's root never hears of it).</summary>
        bool Held()
        {
            var p = root.panel;
            if (p == null) return false;
            var holder = p.GetCapturingElement(PointerId.mousePointerId) as VisualElement;
            if (holder != null && holder != viewArea) return true;
            for (var i = 0; i < PointerId.touchPointerCount; i++) if (p.GetCapturingElement(PointerId.touchPointerIdBase + i) != null) return true;
            return false;
        }

        void FillPresets()
        {
            var sp = list.species[Mathf.Max(0, speciesField.index)];
            presetField.choices = sp.presets.ToList();
            presetField.SetValueWithoutNotify(sp.presets.Length > 0 ? sp.presets[0] : "");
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
                derivedShown.Clear();
                foreach (var c in v.controls ?? new PathValue[0]) defaults[c.path] = c.value;
                foreach (var kv in sliders)
                {
                    var has = defaults.TryGetValue(kv.Key, out var d);
                    kv.Value.el.SetEnabled(has);
                    if (has) kv.Value.Set(d);
                }
                // a kept state coming back: the sliders that were moved in it
                foreach (var kv in pendingTouched ?? new Dictionary<string, float>())
                    if (sliders.TryGetValue(kv.Key, out var s) && defaults.ContainsKey(kv.Key)) { s.Set(kv.Value); touched.Add(kv.Key); }
                pendingTouched = null;
                // the questions not asked show the tree's own measures; the asked ones stay as they were set
                foreach (var z in v.sizes ?? new KeyValue[0])
                    if (!asked.Contains(z.key) && questions.TryGetValue(z.key, out var q)) q.Set(Mathf.Round(z.value * 10f) / 10f);
                loading = false;
                marksDirty = true;
                dirty = true;
            });
        }

        void OnShown(ShowResult r)
        {
            if (stateText == null) return;
            if (!r.ok) { SetState(State.Error, "The tree was not built: " + Short(r.error), r.error); details.text = r.error; return; }
            ShowFit(r);
            shownLevels = r.levels ?? new Level[0];
            shownHeight = r.heightM;
            DrawLevels();
            var ms = r.ms;
            SetState(State.Ok, string.Format(CI, "Built in {0:0.0} s, {1:0.0} m high", ms.total / 1000f, r.heightM));
            details.text = string.Format(CI, "From letting go to the picture: {0:0} ms\nfit {1:0}, generator {2:0}, measure {3:0}, tangents {4:0}, pack and pipe {5:0}, wait {6:0}, textures {7:0}, meshes {8:0}, frame {9:0}\n\n{10}\n\nheight {11:0.0} m, {12:0.0} MB of mesh",
                ms.total, ms.fit, ms.generator, ms.measure, ms.tangents, ms.pack + ms.pipe, ms.wait, ms.textures + ms.materials, ms.meshes + ms.objects, ms.frame,
                string.Join("\n", (r.levels ?? new Level[0]).Select(l => $"{l.name}: {Count(l.total)} triangles ({Count(l.wood)} wood, {Count(l.leaves)} leaves)")), r.heightM, r.bytes / 1048576f);
        }

        static string Short(string s) { s = (s ?? "").Split('\n')[0]; return s.Length > 70 ? s.Substring(0, 67) + "..." : s; }

        static float MeasureOf(Built b, string key) => key == "heightM" ? b.heightM : key == "crownWidthM" ? b.crownWidthM : key == "branchesFromM" ? b.branchesFromM : 0f;

        /// <summary>Asked against built under the questions, the questions not asked set to the built tree's measures,
        /// and the parameters the fit chose shown on their sliders (in green: a hand-moved slider is blue).</summary>
        void ShowFit(ShowResult r)
        {
            var b = r.built;
            if (b != null && b.heightM > 0f)
                foreach (var kv in questions) if (!asked.Contains(kv.Key)) kv.Value.Set(Mathf.Round(MeasureOf(b, kv.Key) * 10f) / 10f);
            var lines = new List<string>();
            var rows = r.fit != null ? r.fit.rows : null;
            if (rows != null && rows.Length > 0)
            {
                foreach (var row in rows)
                {
                    if (!row.given) continue;
                    var line = string.Format(CI, "{0}: asked {1:0.0}, built {2:0.0} {3}", row.label, row.asked, row.built, row.unit);
                    if (row.pinned) line += " (a slider below is set by hand)";
                    else if (row.@fixed) line += " (this species does not take it)";
                    else if (row.atLimit) line += " (a slider is at its end)";
                    lines.Add(line);
                }
                if (lines.Count > 0) lines.Add(string.Format(CI, "Fitted in {0} round(s), {1:0} ms; the sliders it set are green.", r.fit.rounds, r.fit.ms));
            }
            if (b != null && b.heightM > 0f)
                lines.Add(string.Format(CI, "Lowest leaves {0:0.0} m, stem {1:0} cm across at 1.3 m", b.lowestLeavesM, b.stemDiameterM * 100f));
            fitLabel.text = string.Join("\n", lines);

            var now = new HashSet<string>();
            if (r.fit != null && r.fit.derived != null)
                foreach (var d in r.fit.derived)
                    if (!touched.Contains(d.path) && sliders.TryGetValue(d.path, out var s)) { s.Set(d.value); now.Add(d.path); }
            foreach (var path in derivedShown)
                if (!now.Contains(path) && !touched.Contains(path) && defaults.TryGetValue(path, out var d0)) sliders[path].Set(d0);
            derivedShown = now;
            marksDirty = true;
        }
    }
}
