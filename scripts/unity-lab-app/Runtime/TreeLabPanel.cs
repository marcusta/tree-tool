// Tree lab app: the panel in the app's own window (run-time UI Toolkit). Species, preset and seed, then the sliders
// as the generator's control list has them (packages/trees/controls.ts, delivered as data by the generator program:
// a new slider there appears here by itself), the lab's views, the tree's numbers and Save.
// Over the sliders stand the size questions (scripts/lab-app/size.ts, also delivered as data): how tall, how wide a
// crown, where the branches start. Each shows the tree's own measure until it is moved; a moved one is asked for
// (marked with a dot, the cross beside it lets go of it again), the generator program fits the tree to what is asked,
// and the lines under them tell asked against built. A slider below moved by hand is marked the same way and wins
// over the fit: the tree is then built with it, and the lines show where that leaves the measures.
// Under them the lab's own tools, each a switch: Scale (the staff, the person, the level lines and the panel of numbers
// that scripts/lab.ts puts beside a tree), Leaves (off: the wood alone), Wind (off: still), and Level (one detail
// level forced, or the one the distance gives). The meter shows every level's triangles, wood and leaves, the level
// being drawn in bold, and the nearest level against a budget when one is typed in.
// Seed gallery: twelve seeds of the tree on the sliders as small pictures along the bottom of the view; a click takes
// that seed. Keep: the shown tree stays standing beside the ones to come; Swap puts the kept one back on the sliders
// and keeps the one that was shown; Drop takes it away.
// A change is sent when the pointer is let go, never while a slider is dragged; the newest change wins.
// The rest of the window is the lab's view. Drag turns it round the tree, the wheel moves it nearer, shift-drag lifts
// it, middle-drag slides it. With the right button held it is flown as an editor's scene view is: the mouse turns the
// camera where it stands, W A S D move it, Q and E sink and lift it, Shift is fast, the wheel sets the speed. F puts
// all of it back in view. In the view's corner: the sides and heights to stand at (From, Height; the one stood at is
// lit), a step of 45 degrees round the tree either way (the left and right arrow keys; up and down: one height), and
// Distance, the metres from the camera to the tree's middle, which also takes a distance to stand at. Under them
// where the camera stands in words.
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
    [Serializable] class Question { public string key, label, unit, hint, param; public float min, max, step; }
    [Serializable] class ControlList { public SpeciesInfo[] species; public ControlGroup[] groups; public Question[] questions; public ViewInfo[] views; }
    [Serializable] class PathValue { public string path; public float value; }
    [Serializable] class KeyValue { public string key; public float value; }
    [Serializable] class ValuesReply { public PathValue[] controls; public KeyValue[] sizes; }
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
        Label status, saved, fitLabel, meterNote;
        Toggle scaleToggle, leavesToggle, windToggle;
        DropdownField levelField;
        IntegerField budgetField;
        VisualElement meter;
        readonly List<Label> meterNames = new List<Label>();
        Level[] shownLevels = new Level[0];
        float nextLevelCheck;
        const string BudgetKey = "treelab.budget";
        const int GalleryCount = 12;
        Button swapButton, dropButton, galleryButton;
        Label keptLabel, galleryTitle;
        VisualElement gallery, galleryCells;
        readonly List<Texture2D> galleryTextures = new List<Texture2D>();
        readonly Dictionary<int, VisualElement> galleryThumbs = new Dictionary<int, VisualElement>();
        int galleryFrom, galleryRun;
        /// <summary>What the panel asks for: the tree on its sliders, to put back later.</summary>
        class PanelState { public int species; public string preset; public int seed; public Dictionary<string, float> touched, asked; }
        PanelState keptState;
        Dictionary<string, float> pendingTouched;
        readonly Dictionary<string, Action<bool>> setAsked = new Dictionary<string, Action<bool>>();
        readonly Dictionary<string, Slider> questions = new Dictionary<string, Slider>();
        readonly HashSet<string> asked = new HashSet<string>();
        readonly Dictionary<string, string> labels = new Dictionary<string, string>();
        HashSet<string> derivedShown = new HashSet<string>();
        const string Mark = " \u25cf";
        readonly Dictionary<string, Slider> sliders = new Dictionary<string, Slider>();
        readonly Dictionary<string, float> defaults = new Dictionary<string, float>();
        readonly Dictionary<string, float> steps = new Dictionary<string, float>();
        readonly HashSet<string> touched = new HashSet<string>();
        bool built, dirty, loading;

        // the view: flying, the places to stand, the distance
        VisualElement viewArea;
        FloatField distanceField;
        Label heightLabel;
        readonly Dictionary<string, Button> placeButtons = new Dictionary<string, Button>();
        bool flying, flyLocked;
        Vector2 flyFrom;
        float flySpeed, nextViewCheck;
        const string FlySpeedKey = "treelab.flySpeed";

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
            if (built && dirty && !Held() && !loading) { dirty = false; app.CancelGallery(); app.ShowLatest(RecipeJson(), SizeJson()); status.text = "making the tree ..."; MarkSeed(); }
            if (built && Time.unscaledTime > nextLevelCheck)
            {
                // the level the window draws now, in bold in the meter
                nextLevelCheck = Time.unscaledTime + 0.25f;
                var drawn = app.ViewLevel;
                for (var i = 0; i < meterNames.Count; i++) meterNames[i].style.unityFontStyleAndWeight = i == drawn ? FontStyle.Bold : FontStyle.Normal;
            }
            if (!built) return;
            if (flying) FlyStep();
            else if (TreeLabInput.FramePressed && !Typing()) app.FrameView();
            else if (TreeLabInput.Arrows is var arrows && arrows != Vector2.zero && (Focused == null || Focused == viewArea))
            {
                // the arrows are a slider's while it has the keys
                if (arrows.x != 0f) app.StandAround(null, null, 0f, 45f * arrows.x);
                if (arrows.y != 0f) app.StepHeight((int)arrows.y);
            }
            if (Time.unscaledTime > nextViewCheck)
            {
                nextViewCheck = Time.unscaledTime + 0.1f;
                if (!Within(distanceField)) distanceField.SetValueWithoutNotify(Mathf.Round(app.TreeDistance * 10f) / 10f);
                var name = app.ViewName();
                heightLabel.text = char.ToUpperInvariant(name[0]) + name.Substring(1) + "\ncamera " + app.ViewHeight.ToString("0.0", CI) + " m over the ground" + (flying ? "   flying " + flySpeed.ToString("0.#", CI) + " m/s" : "");
                string side = app.Aimed ? app.SideNow : "", height = app.Aimed ? app.HeightNow : "";
                foreach (var kv in placeButtons)
                {
                    var lit = kv.Key == side || kv.Key == height;
                    kv.Value.style.backgroundColor = lit ? new Color(0.22f, 0.5f, 0.86f) : new StyleColor(StyleKeyword.Null);
                    kv.Value.style.color = lit ? Color.white : new StyleColor(StyleKeyword.Null);
                }
            }
        }

        // ---- the view flown: the right button held ----

        VisualElement Focused => doc.rootVisualElement.focusController?.focusedElement as VisualElement;
        bool Within(VisualElement e) { for (var f = Focused; f != null; f = f.parent) if (f == e) return true; return false; }
        /// <summary>A text field has the keys.</summary>
        bool Typing() { for (var f = Focused; f != null; f = f.parent) if (f.ClassListContains("unity-base-text-field")) return true; return false; }

        void StartFly()
        {
            flying = app.Flying = true;
            // the pointer stays where it was pressed (not for a state handed in over /input)
            flyLocked = !TreeLabInput.Fed;
            if (flyLocked) { flyFrom = TreeLabInput.Position; UnityEngine.Cursor.lockState = CursorLockMode.Locked; UnityEngine.Cursor.visible = false; }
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

        // ---- keep and compare ----

        PanelState Snapshot() => new PanelState
        {
            species = Mathf.Max(0, speciesField.index), preset = presetField.value, seed = seedField.value,
            touched = touched.Where(p => sliders.ContainsKey(p)).ToDictionary(p => p, p => sliders[p].value),
            asked = asked.Where(k => questions.ContainsKey(k)).ToDictionary(k => k, k => questions[k].value),
        };

        /// <summary>A kept state back on the panel: its species, preset and seed, the sizes it asked for, and (once the
        /// preset's own values are here) the sliders that were moved.</summary>
        void Restore(PanelState st)
        {
            speciesField.SetValueWithoutNotify(list.species[st.species].name);
            FillPresets();
            presetField.SetValueWithoutNotify(st.preset);
            seedField.SetValueWithoutNotify(st.seed);
            foreach (var key in setAsked.Keys.ToList()) setAsked[key](false);
            foreach (var kv in st.asked) if (questions.TryGetValue(kv.Key, out var q)) { q.SetValueWithoutNotify(kv.Value); setAsked[kv.Key](true); }
            pendingTouched = st.touched;
            LoadValues();
        }

        string KeptName() => "kept: " + presetField.value + " seed " + seedField.value;

        void KeepNow()
        {
            try { keptState = Snapshot(); app.Keep(KeptName()); }
            catch (Exception e) { keptState = null; status.text = "error: " + e.Message; }
        }

        void Swap()
        {
            if (keptState == null || app.Kept == null) return;
            var theirs = keptState;
            try { keptState = Snapshot(); app.Keep(KeptName()); }
            catch (Exception e) { keptState = theirs; status.text = "error: " + e.Message; return; }
            Restore(theirs);
        }

        void OnKept()
        {
            if (keptLabel == null) return;
            var k = app.Kept;
            if (k == null) keptState = null;
            swapButton.SetEnabled(k != null && keptState != null);
            dropButton.SetEnabled(k != null);
            var lod0 = k?.levels?.FirstOrDefault(l => l.name == "LOD0");
            keptLabel.text = k == null ? "" : string.Format(CI, "{0}: {1:0.0} m high{2}{3}", string.IsNullOrEmpty(k.label) ? "kept" : k.label, k.heightM,
                k.built != null && k.built.crownWidthM > 0f ? string.Format(CI, ", {0:0.0} m wide", k.built.crownWidthM) : "",
                lod0 != null ? ", LOD0 " + lod0.total.ToString("N0", CI).Replace(",", " ") : "");
        }

        // ---- the seed gallery ----

        static void Border(VisualElement e, Color c, float w)
        {
            e.style.borderTopColor = e.style.borderBottomColor = e.style.borderLeftColor = e.style.borderRightColor = c;
            e.style.borderTopWidth = e.style.borderBottomWidth = e.style.borderLeftWidth = e.style.borderRightWidth = w;
        }

        /// <summary>The picture of the seed on the seed field framed, the others not.</summary>
        void MarkSeed()
        {
            foreach (var kv in galleryThumbs) Border(kv.Value, kv.Key == seedField.value ? new Color(1f, 0.82f, 0.25f) : new Color(0f, 0f, 0f, 0.6f), 2f);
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
                var cell = new Button(() => { seedField.value = seed; MarkSeed(); })
                    { tooltip = string.Format(CI, "seed {0}: {1:0.0} m high, {2:0.0} m wide, LOD0 {3}", p.seed, p.heightM, p.crownWidthM, p.lod0.ToString("N0", CI).Replace(",", " ")) };
                cell.style.width = 94; cell.style.height = 94f * p.height / Mathf.Max(1, p.width);
                cell.style.marginLeft = cell.style.marginRight = cell.style.marginTop = cell.style.marginBottom = 2;
                cell.style.paddingLeft = cell.style.paddingRight = cell.style.paddingTop = cell.style.paddingBottom = 0;
                cell.style.backgroundImage = new StyleBackground(tex);
                var n = new Label(p.seed.ToString());
                n.style.position = Position.Absolute; n.style.left = 0; n.style.bottom = 0; n.style.fontSize = 11; n.style.color = Color.white;
                n.style.backgroundColor = new Color(0f, 0f, 0f, 0.55f); n.style.paddingLeft = n.style.paddingRight = 3;
                cell.Add(n);
                galleryCells.Add(cell);
                galleryThumbs[seed] = cell;
                MarkSeed();
            }, (ok, error) =>
            {
                if (run != galleryRun) return;
                galleryTitle.text = error != null ? "error: " + error : string.Format(CI, "Seeds {0} to {1}{2}: click one to take its seed", galleryFrom, galleryFrom + GalleryCount - 1, ok ? "" : " (stopped early)");
                if (ok) dirty = true;   // the tree on the sliders back in the view
            });
        }

        string LookJson() => string.Format(CI, "{{\"scale\":{0},\"leaves\":{1},\"wind\":{2},\"lod\":{3}}}",
            scaleToggle.value ? "true" : "false", leavesToggle.value ? "true" : "false", windToggle.value ? "true" : "false", levelField.index - 1);

        /// <summary>The switches as the look is now (it may have been set through the API).</summary>
        void OnLook()
        {
            if (scaleToggle == null) return;
            var l = app.Look;
            scaleToggle.SetValueWithoutNotify(l.scale); leavesToggle.SetValueWithoutNotify(l.leaves); windToggle.SetValueWithoutNotify(l.wind);
            levelField.SetValueWithoutNotify(levelField.choices[Mathf.Clamp(l.lod + 1, 0, levelField.choices.Count - 1)]);
        }

        /// <summary>Every level's triangles as a bar, wood dark and leaves light, to the scale of the largest of the
        /// nearest level and the budget; the nearest level red when it is over the budget.</summary>
        void DrawMeter()
        {
            meter.Clear(); meterNames.Clear();
            var budget = Mathf.Max(0, budgetField.value);
            var top = Mathf.Max(1, budget, shownLevels.Length > 0 ? shownLevels.Max(l => l.total) : 1);
            foreach (var l in shownLevels)
            {
                var row = new VisualElement();
                row.style.flexDirection = FlexDirection.Row; row.style.alignItems = Align.Center; row.style.height = 16;
                var name = new Label(l.name); name.style.width = 58; name.style.fontSize = 11; name.style.color = new Color(0.86f, 0.88f, 0.9f);
                var track = new VisualElement();
                track.style.flexGrow = 1; track.style.height = 9; track.style.flexDirection = FlexDirection.Row; track.style.backgroundColor = new Color(1f, 1f, 1f, 0.08f);
                var over = budget > 0 && l.name == "LOD0" && l.total > budget;
                var wood = new VisualElement(); wood.style.width = Length.Percent(100f * l.wood / top); wood.style.backgroundColor = over ? new Color(0.62f, 0.16f, 0.12f) : new Color(0.47f, 0.36f, 0.25f);
                var leaves = new VisualElement(); leaves.style.width = Length.Percent(100f * l.leaves / top); leaves.style.backgroundColor = over ? new Color(0.86f, 0.3f, 0.24f) : new Color(0.42f, 0.62f, 0.3f);
                track.Add(wood); track.Add(leaves);
                var count = new Label(l.total.ToString("N0", CI).Replace(",", " ")); count.style.width = 62; count.style.fontSize = 11; count.style.color = new Color(0.86f, 0.88f, 0.9f); count.style.unityTextAlign = TextAnchor.MiddleRight;
                row.Add(name); row.Add(track); row.Add(count);
                meter.Add(row);
                if (l.name.StartsWith("LOD")) meterNames.Add(name);
            }
            var lod0 = shownLevels.FirstOrDefault(l => l.name == "LOD0");
            meterNote.text = lod0 == null ? "" : budget <= 0 ? "triangles per level: wood dark, leaves light"
                : string.Format(CI, "LOD0 is {0:0} % of the budget{1}", 100f * lod0.total / budget, lod0.total > budget ? string.Format(CI, ": {0} over", (lod0.total - budget).ToString("N0", CI).Replace(",", " ")) : "");
            nextLevelCheck = 0f;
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

        /// <summary>The measures asked for, or null when none is.</summary>
        string SizeJson()
        {
            if (asked.Count == 0) return null;
            return "{" + string.Join(",", asked.Select(key => TreeLabApp.Quote(key) + ":" + questions[key].value.ToString("0.###", CI))) + "}";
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
            viewArea = new VisualElement { name = "view" };
            viewArea.style.flexGrow = 1;
            viewArea.pickingMode = PickingMode.Position;
            viewArea.style.backgroundColor = new Color(0f, 0f, 0f, 0.004f);   // something to hit: the event system passes over what draws nothing
            Vector2 last = default; var turning = false;
            // a press in the view takes the keys from the panel's fields: W A S D are the view's then
            viewArea.focusable = true;
            flySpeed = Mathf.Clamp(PlayerPrefs.GetFloat(FlySpeedKey, 6f), 0.5f, 100f);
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
            root.Add(viewArea);

            // the view's corner: where to stand, how far off
            var hud = new VisualElement { name = "view-places" };
            hud.style.position = Position.Absolute; hud.style.left = 8; hud.style.top = 8;
            hud.style.backgroundColor = new Color(0.1f, 0.11f, 0.13f, 0.8f);
            hud.style.paddingLeft = hud.style.paddingRight = 6; hud.style.paddingTop = hud.style.paddingBottom = 4;
            hud.RegisterCallback<PointerDownEvent>(e => e.StopPropagation());
            hud.RegisterCallback<WheelEvent>(e => e.StopPropagation());
            var pale = new Color(0.86f, 0.88f, 0.9f);
            VisualElement Row(string title)
            {
                var row = new VisualElement();
                row.style.flexDirection = FlexDirection.Row; row.style.alignItems = Align.Center;
                var l = new Label(title);
                l.style.width = 62; l.style.fontSize = 12; l.style.color = pale;
                row.Add(l);
                hud.Add(row);
                return row;
            }
            Button Place(VisualElement row, string text, string hint, Action act)
            {
                var b = new Button(act) { text = text, tooltip = hint };
                b.style.fontSize = 12; b.style.marginLeft = 0; b.style.marginRight = 3; b.style.paddingLeft = b.style.paddingRight = 6;
                row.Add(b);
                return b;
            }
            string Cap(string t) => char.ToUpperInvariant(t[0]) + t.Substring(1);
            var sides = Row("From");
            Place(sides, "< 45\u00b0", "45 degrees round the tree to the left (left arrow)", () => app.StandAround(null, null, 0f, -45f));
            foreach (var side in new[] { "front", "right", "back", "left" }) placeButtons[side] = Place(sides, Cap(side), "The camera on that side of the tree, turned to its middle (front: where the scale's reader stands)", () => app.StandAround(side, null, 0f));
            Place(sides, "45\u00b0 >", "45 degrees round the tree to the right (right arrow)", () => app.StandAround(null, null, 0f, 45f));
            var heights = Row("Height");
            var heightHints = new[] { "A person's eye: 1.7 m over the ground, looking up at the tree's middle", "As high as the tree's middle", "From 35 degrees above the tree's middle", "Straight down on the tree" };
            for (var i = 0; i < TreeLabApp.Heights.Length; i++) { var height = TreeLabApp.Heights[i]; placeButtons[height] = Place(heights, Cap(height), heightHints[i], () => app.StandAround(null, height, 0f)); }
            var far = Row("Distance");
            distanceField = new FloatField { isDelayed = true, tooltip = "Metres from the camera to the middle of the tree. Type a distance and press Enter to stand that far off." };
            distanceField.style.width = 64; distanceField.style.marginLeft = 0;
            distanceField.RegisterValueChangedCallback(e => { if (e.newValue > 0f) app.StandAround(null, null, e.newValue); viewArea.Focus(); });
            far.Add(distanceField);
            var metres = new Label("m");
            metres.style.fontSize = 12; metres.style.color = pale; metres.style.marginRight = 8;
            far.Add(metres);
            Place(far, "Frame (F)", "All that stands in the lab back in view", () => app.FrameView());
            heightLabel = new Label("");
            heightLabel.style.fontSize = 11; heightLabel.style.color = pale; heightLabel.style.marginTop = 2;
            hud.Add(heightLabel);
            var keys = new Label("Drag: turn    Wheel: nearer    Middle drag: slide\nArrow keys: 45\u00b0 round the tree, a height up or down\nRight button held: fly with W A S D, Q E down and up,\nShift fast, wheel sets the speed");
            keys.style.fontSize = 11; keys.style.color = new Color(0.62f, 0.65f, 0.7f); keys.style.marginTop = 2;
            hud.Add(keys);
            viewArea.Add(hud);
            app.PanelButtons["frame"] = () => app.FrameView();

            var panel = new ScrollView(ScrollViewMode.Vertical) { name = "panel" };
            panel.style.width = Width; panel.style.flexShrink = 0;
            panel.style.backgroundColor = new Color(0.13f, 0.14f, 0.16f, 0.96f);
            panel.style.paddingLeft = panel.style.paddingRight = 10; panel.style.paddingTop = 8;
            root.Add(panel);

            panel.RegisterCallback<GeometryChangedEvent>(_ => { if (root.resolvedStyle.width > 0f) TreeLabApp.ViewShare = 1f - panel.resolvedStyle.width / root.resolvedStyle.width; });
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

            // the size questions
            var sizeTitle = new Label("Size (move one to ask for it)");
            sizeTitle.style.marginTop = 8; sizeTitle.style.unityFontStyleAndWeight = FontStyle.Bold;
            panel.Add(sizeTitle);
            foreach (var q in list.questions ?? new Question[0])
            {
                var row = new VisualElement();
                row.style.flexDirection = FlexDirection.Row;
                var s = new Slider(q.label, q.min, q.max) { showInputField = true, tooltip = q.hint };
                s.style.flexGrow = 1;
                var key = q.key; var name = q.label; var step = q.step > 0 ? q.step : 0.5f;
                var free = new Button { text = "\u00d7", tooltip = "Not asked for: follows the tree" };
                free.style.width = 22; free.style.visibility = Visibility.Hidden;
                free.clicked += () => { asked.Remove(key); s.label = name; free.style.visibility = Visibility.Hidden; dirty = true; };
                setAsked[key] = on =>
                {
                    if (on) asked.Add(key); else asked.Remove(key);
                    s.label = on ? name + Mark : name; free.style.visibility = on ? Visibility.Visible : Visibility.Hidden;
                };
                s.RegisterValueChangedCallback(e =>
                {
                    if (loading) return;
                    var snapped = Mathf.Round(e.newValue / step) * step;
                    if (Mathf.Abs(snapped - e.newValue) > step * 0.001f) s.SetValueWithoutNotify(snapped);
                    asked.Add(key); s.label = name + Mark; free.style.visibility = Visibility.Visible;
                    dirty = true;
                });
                questions[key] = s;
                row.Add(s); row.Add(free);
                panel.Add(row);
            }
            fitLabel = new Label("");
            fitLabel.style.whiteSpace = WhiteSpace.Normal; fitLabel.style.fontSize = 11; fitLabel.style.marginTop = 4; fitLabel.style.marginBottom = 6;
            panel.Add(fitLabel);

            // the lab's tools, each a switch
            var toolsTitle = new Label("Lab tools");
            toolsTitle.style.marginTop = 4; toolsTitle.style.unityFontStyleAndWeight = FontStyle.Bold;
            panel.Add(toolsTitle);
            var switches = new VisualElement();
            switches.style.flexDirection = FlexDirection.Row; switches.style.flexWrap = Wrap.Wrap;
            Toggle Switch(string text, bool on, string hint)
            {
                var t = new Toggle { text = text, value = on, tooltip = hint };
                t.style.marginRight = 12;
                t.RegisterValueChangedCallback(_ => app.SetLook(LookJson()));
                switches.Add(t);
                return t;
            }
            scaleToggle = Switch("Scale", app.Look.scale, "A staff in 1 m bands, a person 1.80 m tall, lines at the top, the first branch and the lowest leaves, and the tree's numbers");
            leavesToggle = Switch("Leaves", app.Look.leaves, "Off: the wood alone");
            windToggle = Switch("Wind", app.Look.wind, "Off: the tree stands still");
            panel.Add(switches);
            levelField = new DropdownField("Level", new List<string> { "By distance", "LOD0", "LOD1", "LOD2" }, Mathf.Clamp(app.Look.lod + 1, 0, 3)) { tooltip = "One detail level drawn whatever the distance" };
            levelField.RegisterValueChangedCallback(_ => { if (!loading) app.SetLook(LookJson()); });
            panel.Add(levelField);
            meter = new VisualElement();
            meter.style.marginTop = 4;
            panel.Add(meter);
            budgetField = new IntegerField("Budget (LOD0 triangles)") { value = PlayerPrefs.GetInt(BudgetKey, 0), isDelayed = true, tooltip = "0: no budget" };
            budgetField.RegisterValueChangedCallback(e => { PlayerPrefs.SetInt(BudgetKey, Mathf.Max(0, e.newValue)); DrawMeter(); });
            panel.Add(budgetField);
            meterNote = new Label("");
            meterNote.style.fontSize = 11; meterNote.style.marginBottom = 6; meterNote.style.color = new Color(0.82f, 0.86f, 0.9f); meterNote.style.whiteSpace = WhiteSpace.Normal;
            panel.Add(meterNote);
            app.LookChanged += OnLook;

            var tools = new VisualElement();
            tools.style.flexDirection = FlexDirection.Row; tools.style.flexWrap = Wrap.Wrap;
            galleryButton = new Button(() => OpenGallery(seedField.value)) { text = "Seed gallery", tooltip = "Twelve seeds of this tree as small pictures; click one to take its seed" };
            var keep = new Button(KeepNow) { text = "Keep", tooltip = "This tree stays standing beside the ones to come, to compare with" };
            swapButton = new Button(Swap) { text = "Swap", tooltip = "The kept tree back on the sliders; the one shown now is kept in its place" };
            dropButton = new Button(() => app.DropKept()) { text = "Drop", tooltip = "The kept tree away" };
            tools.Add(galleryButton); tools.Add(keep); tools.Add(swapButton); tools.Add(dropButton);
            panel.Add(tools);
            keptLabel = new Label("");
            keptLabel.style.fontSize = 11; keptLabel.style.marginBottom = 6; keptLabel.style.whiteSpace = WhiteSpace.Normal; keptLabel.style.color = new Color(0.82f, 0.86f, 0.9f);
            panel.Add(keptLabel);
            app.KeptChanged += OnKept;
            OnKept();
            app.PanelButtons["another"] = () => seedField.value = UnityEngine.Random.Range(1, 100000);
            app.PanelButtons["gallery"] = () => OpenGallery(seedField.value);
            app.PanelButtons["gallery-next"] = () => OpenGallery(galleryFrom + GalleryCount);
            app.PanelButtons["gallery-earlier"] = () => OpenGallery(Mathf.Max(1, galleryFrom - GalleryCount));
            app.PanelButtons["gallery-close"] = CloseGallery;
            app.PanelButtons["keep"] = KeepNow;
            app.PanelButtons["swap"] = Swap;
            app.PanelButtons["drop"] = () => app.DropKept();

            // the gallery: a strip along the bottom of the view
            gallery = new VisualElement { name = "gallery" };
            gallery.style.position = Position.Absolute; gallery.style.left = 0; gallery.style.right = 0; gallery.style.bottom = 0;
            gallery.style.backgroundColor = new Color(0.1f, 0.11f, 0.13f, 0.88f);
            gallery.style.paddingLeft = gallery.style.paddingRight = 6; gallery.style.paddingTop = 4; gallery.style.paddingBottom = 4;
            gallery.style.display = DisplayStyle.None;
            // a press in the strip is not a turn of the view
            gallery.RegisterCallback<PointerDownEvent>(e => e.StopPropagation());
            gallery.RegisterCallback<WheelEvent>(e => e.StopPropagation());
            var galleryHead = new VisualElement();
            galleryHead.style.flexDirection = FlexDirection.Row; galleryHead.style.alignItems = Align.Center;
            galleryTitle = new Label("");
            galleryTitle.style.flexGrow = 1; galleryTitle.style.fontSize = 12; galleryTitle.style.color = new Color(0.86f, 0.88f, 0.9f);
            galleryHead.Add(galleryTitle);
            galleryHead.Add(new Button(() => OpenGallery(Mathf.Max(1, galleryFrom - GalleryCount))) { text = "Earlier 12" });
            galleryHead.Add(new Button(() => OpenGallery(galleryFrom + GalleryCount)) { text = "Next 12" });
            galleryHead.Add(new Button(CloseGallery) { text = "\u00d7", tooltip = "Close the gallery" });
            gallery.Add(galleryHead);
            galleryCells = new VisualElement();
            galleryCells.style.flexDirection = FlexDirection.Row; galleryCells.style.flexWrap = Wrap.Wrap;
            gallery.Add(galleryCells);
            viewArea.Add(gallery);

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
                    steps[path] = step; labels[path] = c.label;
                    s.RegisterValueChangedCallback(e =>
                    {
                        if (loading) return;
                        var snapped = Mathf.Round(e.newValue / step) * step;
                        if (Mathf.Abs(snapped - e.newValue) > step * 0.001f) { s.SetValueWithoutNotify(snapped); }
                        touched.Add(path); s.label = labels[path] + Mark;
                        dirty = true;
                    });
                    sliders[path] = s;
                    fold.Add(s);
                }
                panel.Add(fold);
            }

            var reset = new Button(() => { loading = true; touched.Clear(); derivedShown.Clear(); foreach (var kv in sliders) { kv.Value.label = labels[kv.Key]; if (defaults.TryGetValue(kv.Key, out var d)) kv.Value.SetValueWithoutNotify(d); } loading = false; dirty = true; }) { text = "Reset sliders" };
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
                derivedShown.Clear();
                foreach (var c in v.controls ?? new PathValue[0]) defaults[c.path] = c.value;
                foreach (var kv in sliders)
                {
                    var has = defaults.TryGetValue(kv.Key, out var d);
                    kv.Value.SetEnabled(has);
                    kv.Value.label = labels[kv.Key];
                    if (has) kv.Value.SetValueWithoutNotify(d);
                }
                // a kept state coming back: the sliders that were moved in it
                foreach (var kv in pendingTouched ?? new Dictionary<string, float>())
                    if (sliders.TryGetValue(kv.Key, out var s) && defaults.ContainsKey(kv.Key)) { s.SetValueWithoutNotify(kv.Value); touched.Add(kv.Key); s.label = labels[kv.Key] + Mark; }
                pendingTouched = null;
                // the questions not asked show the tree's own measures; the asked ones stay as they were set
                foreach (var z in v.sizes ?? new KeyValue[0])
                    if (!asked.Contains(z.key) && questions.TryGetValue(z.key, out var q)) q.SetValueWithoutNotify(Mathf.Round(z.value * 10f) / 10f);
                loading = false;
                dirty = true;
            });
        }

        void OnShown(ShowResult r)
        {
            if (status == null) return;
            if (!r.ok) { status.text = "error: " + r.error; return; }
            ShowFit(r);
            shownLevels = r.levels ?? new Level[0];
            DrawMeter();
            var ms = r.ms;
            status.text = string.Format(CI, "release to picture {0:0} ms: fit {11:0}, generator {1:0}, measure {12:0}, tangents {2:0}, pack + pipe {3:0}, wait {4:0}, textures {5:0}, meshes {6:0}, frame {7:0}\n{8}\nheight {9:0.0} m, {10:0.0} MB of mesh",
                ms.total, ms.generator, ms.tangents, ms.pack + ms.pipe, ms.wait, ms.textures + ms.materials, ms.meshes + ms.objects, ms.frame,
                string.Join("  ", (r.levels ?? new Level[0]).Select(l => $"{l.name} {l.total} ({l.wood} wood, {l.leaves} leaves)")), r.heightM, r.bytes / 1048576f, ms.fit, ms.measure);
        }

        static float MeasureOf(Built b, string key) => key == "heightM" ? b.heightM : key == "crownWidthM" ? b.crownWidthM : key == "branchesFromM" ? b.branchesFromM : 0f;

        /// <summary>Asked against built under the questions, the questions not asked set to the built tree's measures,
        /// and the parameters the fit chose shown on their sliders (not marked: only a hand-moved slider is).</summary>
        void ShowFit(ShowResult r)
        {
            var b = r.built;
            if (b != null && b.heightM > 0f)
                foreach (var kv in questions) if (!asked.Contains(kv.Key)) kv.Value.SetValueWithoutNotify(Mathf.Round(MeasureOf(b, kv.Key) * 10f) / 10f);
            var lines = new List<string>();
            var rows = r.fit != null ? r.fit.rows : null;
            if (rows != null && rows.Length > 0)
            {
                foreach (var row in rows)
                {
                    var line = row.given ? string.Format(CI, "{0}: asked {1:0.0}, built {2:0.0} {3}", row.label, row.asked, row.built, row.unit)
                        : string.Format(CI, "{0}: {1:0.0} {2}, follows the tree's proportions", row.label, row.built, row.unit);
                    if (row.pinned) line += "  (its slider below is set by hand)";
                    else if (row.given && row.@fixed) line += "  (this species does not take it)";
                    else if (row.atLimit) line += "  (its slider is at its end)";
                    lines.Add(line);
                }
                lines.Add(string.Format(CI, "fitted in {0} round(s), {1:0} ms", r.fit.rounds, r.fit.ms));
            }
            if (b != null && b.heightM > 0f)
                lines.Add(string.Format(CI, "lowest leaves {0:0.0} m, stem {1:0} cm across at 1.3 m", b.lowestLeavesM, b.stemDiameterM * 100f));
            fitLabel.text = string.Join("\n", lines);

            var now = new HashSet<string>();
            if (r.fit != null && r.fit.derived != null)
                foreach (var d in r.fit.derived)
                    if (!touched.Contains(d.path) && sliders.TryGetValue(d.path, out var s)) { s.SetValueWithoutNotify(d.value); now.Add(d.path); }
            foreach (var path in derivedShown)
                if (!now.Contains(path) && !touched.Contains(path) && defaults.TryGetValue(path, out var d0)) sliders[path].SetValueWithoutNotify(d0);
            derivedShown = now;
        }

        void Save()
        {
            var name = string.IsNullOrWhiteSpace(nameField.value) ? Species.Replace('-', '_') : nameField.value.Trim();
            var folder = Path.Combine(Path.GetDirectoryName(Application.dataPath), "saved", name).Replace('\\', '/');
            saved.text = "saving ...";
            app.Save(RecipeJson(), SizeJson(), folder, "", json =>
            {
                var r = JsonUtility.FromJson<SaveReply>(json);
                saved.text = r.ok ? "saved " + r.folder + "\ncopy " + folder + "/TreeTool into a Unity 6 HDRP project's Assets and run Tools > Tree Tool > Build trees" : "error: " + r.error;
            });
        }
    }
}
