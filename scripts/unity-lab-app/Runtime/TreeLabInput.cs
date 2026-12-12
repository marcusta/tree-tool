// Tree lab app: the mouse and the keys the view reads each frame while it is flown (the panel's own controls get
// theirs from UI Toolkit). From the Input System package where the project uses it, else from Unity's old input.
// Feed (POST /input) hands the app a mouse and a keyboard state as if a person held them: the view's handling
// checked from a script without a hand on the machine's own pointer.
using System;
using System.Linq;
using UnityEngine;
#if ENABLE_INPUT_SYSTEM
using UnityEngine.InputSystem;
using UnityEngine.InputSystem.LowLevel;
#endif

namespace TreeTool.LabApp
{
    public static class TreeLabInput
    {
        /// <summary>The state held now came from Feed: the machine's pointer is not locked or moved for it.</summary>
        public static bool Fed;

        [Serializable] class State { public float x = -1f, y = -1f, dx, dy, wheel; public bool left, right, middle; public string[] keys; public string text; }

#if ENABLE_INPUT_SYSTEM
        static Mouse M => Mouse.current;
        static Keyboard K => Keyboard.current;
        static float Axis(bool plus, bool minus) => (plus ? 1f : 0f) - (minus ? 1f : 0f);

        public static bool Right => M != null && M.rightButton.isPressed;
        /// <summary>The pointer's way since the last frame, pixels (up is plus).</summary>
        public static Vector2 Delta => M != null ? M.delta.ReadValue() : Vector2.zero;
        public static float Wheel => M != null ? M.scroll.ReadValue().y : 0f;
        public static Vector2 Position => M != null ? M.position.ReadValue() : Vector2.zero;
        public static void Warp(Vector2 to) { if (M != null) M.WarpCursorPosition(to); }
        /// <summary>The fly keys held: x = D against A, y = E against Q, z = W against S (by where the keys sit).</summary>
        public static Vector3 Move => K == null ? Vector3.zero : new Vector3(Axis(K.dKey.isPressed, K.aKey.isPressed), Axis(K.eKey.isPressed, K.qKey.isPressed), Axis(K.wKey.isPressed, K.sKey.isPressed));
        public static bool Fast => K != null && (K.leftShiftKey.isPressed || K.rightShiftKey.isPressed);
        public static bool FramePressed => K != null && K.fKey.wasPressedThisFrame;
        /// <summary>The arrow keys pressed this frame: x = right against left, y = up against down.</summary>
        public static Vector2 Arrows => K == null ? Vector2.zero : new Vector2(Axis(K.rightArrowKey.wasPressedThisFrame, K.leftArrowKey.wasPressedThisFrame), Axis(K.upArrowKey.wasPressedThisFrame, K.downArrowKey.wasPressedThisFrame));

        public static string Feed(string json)
        {
            var f = JsonUtility.FromJson<State>(json);
            if (M == null || K == null) throw new Exception("the app has no mouse or no keyboard to hand a state to");
            var keys = (f.keys ?? new string[0]).Select(k => Enum.TryParse<Key>(k, true, out var key) ? key : throw new Exception($"no key '{k}' (the Input System's names: W, A, LeftShift, F ...)")).ToArray();
            Fed = f.left || f.right || f.middle || keys.Length > 0;
            // a window that is not in front still takes what it is handed
            InputSystem.settings.backgroundBehavior = InputSettings.BackgroundBehavior.IgnoreFocus;
            var mouse = new MouseState { position = f.x >= 0f ? new Vector2(f.x, f.y) : M.position.ReadValue(), delta = new Vector2(f.dx, f.dy), scroll = new Vector2(0f, f.wheel) }
                .WithButton(MouseButton.Left, f.left).WithButton(MouseButton.Right, f.right).WithButton(MouseButton.Middle, f.middle);
            InputSystem.QueueStateEvent(M, mouse);
            InputSystem.QueueStateEvent(K, new KeyboardState(keys));
            // typed text: what a text field takes (keys alone type nothing)
            foreach (var ch in f.text ?? "") InputSystem.QueueTextEvent(K, ch);
            return (f.right ? "right " : "") + (f.left ? "left " : "") + (f.middle ? "middle " : "") + string.Join(" ", keys.Select(k => k.ToString()));
        }
#else
        static float Axis(KeyCode plus, KeyCode minus) => (Input.GetKey(plus) ? 1f : 0f) - (Input.GetKey(minus) ? 1f : 0f);

        public static bool Right => Input.GetMouseButton(1);
        public static Vector2 Delta => new Vector2(Input.GetAxisRaw("Mouse X"), Input.GetAxisRaw("Mouse Y")) * 10f;
        public static float Wheel => Input.mouseScrollDelta.y;
        public static Vector2 Position => Input.mousePosition;
        public static void Warp(Vector2 to) { }
        public static Vector3 Move => new Vector3(Axis(KeyCode.D, KeyCode.A), Axis(KeyCode.E, KeyCode.Q), Axis(KeyCode.W, KeyCode.S));
        public static bool Fast => Input.GetKey(KeyCode.LeftShift) || Input.GetKey(KeyCode.RightShift);
        public static bool FramePressed => Input.GetKeyDown(KeyCode.F);
        public static Vector2 Arrows => new Vector2((Input.GetKeyDown(KeyCode.RightArrow) ? 1f : 0f) - (Input.GetKeyDown(KeyCode.LeftArrow) ? 1f : 0f), (Input.GetKeyDown(KeyCode.UpArrow) ? 1f : 0f) - (Input.GetKeyDown(KeyCode.DownArrow) ? 1f : 0f));
        public static string Feed(string json) => throw new Exception("/input needs the Input System package (com.unity.inputsystem) as the project's input");
#endif
    }
}
