// One wind for Tree Tool trees: writes the direction, strength and speed into every listed material (bark and leaves
// must move alike, or the leaves slide off their twigs). With a WindZone, its forward direction and Main value lead.
// The materials are shared by every tree of a kind: one component per scene is enough.
using UnityEngine;

namespace TreeTool
{
    [ExecuteAlways]
    [AddComponentMenu("Tree Tool/Tree Tool Wind")]
    public class TreeToolWind : MonoBehaviour
    {
        static readonly int Direction = Shader.PropertyToID("_WindDirection");
        static readonly int Strength = Shader.PropertyToID("_WindStrength");
        static readonly int Speed = Shader.PropertyToID("_WindSpeed");

        [Tooltip("The Tree Tool bark and leaf materials to drive.")]
        public Material[] materials = new Material[0];
        [Tooltip("Optional: take the direction (its forward) and the strength (Main) from this WindZone.")]
        public WindZone windZone;
        [Tooltip("Wind direction in the world, x and z.")]
        public Vector2 direction = new Vector2(1f, 0.3f);
        [Range(0f, 2f)] public float strength = 0.6f;
        [Range(0f, 4f)] public float speed = 1f;

        Vector4 last = new Vector4(float.NaN, 0f, 0f, 0f);

        void OnEnable() => Apply(true);
        void OnValidate() => Apply(true);
        void Update() => Apply(false);

        void Apply(bool force)
        {
            var d = direction;
            var s = strength;
            if (windZone != null)
            {
                var f = windZone.transform.forward;
                d = new Vector2(f.x, f.z);
                s = windZone.windMain;
            }
            var now = new Vector4(d.x, d.y, s, speed);
            if (!force && now == last) return;
            last = now;
            foreach (var m in materials)
            {
                if (m == null) continue;
                m.SetVector(Direction, new Vector4(d.x, d.y, 0f, 0f));
                m.SetFloat(Strength, s);
                m.SetFloat(Speed, speed);
            }
        }
    }
}
