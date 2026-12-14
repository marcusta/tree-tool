// Tree lab app: a tree's bark and leaf materials made at run time, the twin of what
// scripts/unity/Editor/TreeToolBuilder.cs Build makes in the editor from a tree.json and its pictures. A player has
// no asset import, so the pictures are read from disk here and given what the importer would give them:
//   leaf atlas    sRGB, clamped, colour bled into the cut-out (the importer's "alpha is transparency"), plain mip
//                 levels. The builder asks the importer for mipMapsPreserveCoverage, but the atlas it gets shows no
//                 sign of it (measured 2026-12-12 with TreeLabCore.MipCoverage: the mean alpha is the same in every
//                 level and the part over the cut-off grows from 37.7 % to 45.4 % by level 6), so none is made here:
//                 the twin is of the tree as built, not as meant
//   normal maps   linear, as they are (the shader's unpacking reads red and green of an uncompressed picture too)
//   mask maps     packed here: R = ao (white when none), G = 1 - roughness, B = the third map (translucency for
//                 leaves, height for bark; a default when none), A = 1
// What is not the same: the importer compresses (BC7, BC5); these stay uncompressed. Pictures over 2048 px are not
// scaled down.
// The materials are copies of two templates made in the editor from the Tree Tool shader graphs (a player cannot make
// a shader graph's keywords and passes from nothing as surely), with every value TreeToolBuilder sets put on them.
using System;
using System.Collections.Generic;
using System.IO;
using UnityEngine;
using UnityEngine.Rendering.HighDefinition;

namespace TreeTool.LabApp
{
    public class TreeLabMaterials
    {
        readonly Material leavesTemplate, barkTemplate;
        // by "<kind>|<paths and their write times>"
        readonly Dictionary<string, Texture2D> pictures = new Dictionary<string, Texture2D>();
        public float lastTextureMs;

        public TreeLabMaterials(Material leavesTemplate, Material barkTemplate)
        {
            this.leavesTemplate = leavesTemplate;
            this.barkTemplate = barkTemplate;
        }

        static string Stamp(string path) => string.IsNullOrEmpty(path) || !File.Exists(path) ? "-" : path + "@" + File.GetLastWriteTimeUtc(path).Ticks;

        Texture2D Cached(string key, Func<Texture2D> make)
        {
            if (pictures.TryGetValue(key, out var t) && t != null) return t;
            var sw = System.Diagnostics.Stopwatch.StartNew();
            t = make();
            lastTextureMs += (float)sw.Elapsed.TotalMilliseconds;
            pictures[key] = t;
            return t;
        }

        static Texture2D Read(string path, bool srgb, bool mips)
        {
            if (string.IsNullOrEmpty(path) || !File.Exists(path)) return null;
            var t = new Texture2D(2, 2, TextureFormat.RGBA32, mips, !srgb);
            if (!t.LoadImage(File.ReadAllBytes(path), false)) throw new Exception($"not a picture: {path}");
            t.name = Path.GetFileNameWithoutExtension(path);
            return t;
        }

        static void Settings(Texture2D t, bool clamp)
        {
            t.wrapMode = clamp ? TextureWrapMode.Clamp : TextureWrapMode.Repeat;
            t.anisoLevel = clamp ? 4 : 8;
            t.filterMode = FilterMode.Bilinear;   // the importer's default, which the builder leaves
        }

        Texture2D Plain(string path, bool srgb, bool clamp) => Cached($"plain|{srgb}|{Stamp(path)}", () =>
        {
            var t = Read(path, srgb, true) ?? throw new Exception($"no picture {path}");
            Settings(t, clamp);
            if (srgb) LinearMips(t, t.GetPixels32(0)); else t.Apply(true, true);
            return t;
        });

        static readonly float[] ToLinear = MakeToLinear();
        static readonly byte[] ToGamma = MakeToGamma();
        static float[] MakeToLinear() { var a = new float[256]; for (var i = 0; i < 256; i++) a[i] = Mathf.GammaToLinearSpace(i / 255f); return a; }
        static byte[] MakeToGamma() { var a = new byte[4096]; for (var i = 0; i < 4096; i++) a[i] = (byte)Mathf.RoundToInt(Mathf.LinearToGammaSpace(i / 4095f) * 255f); return a; }

        /// <summary>A colour picture's mip levels as the importer makes them: each pixel the mean of the four under
        /// it, taken in linear light (Texture2D.Apply takes the mean of the stored values, which comes out darker).
        /// The picture is left unreadable.</summary>
        static void LinearMips(Texture2D t, Color32[] px)
        {
            int w = t.width, h = t.height;
            for (var mip = 1; mip < t.mipmapCount; mip++)
            {
                int nw = Mathf.Max(1, w / 2), nh = Mathf.Max(1, h / 2);
                var next = new Color32[nw * nh];
                for (var y = 0; y < nh; y++)
                {
                    int y0 = Mathf.Min(h - 1, 2 * y), y1 = Mathf.Min(h - 1, 2 * y + 1);
                    for (var x = 0; x < nw; x++)
                    {
                        int x0 = Mathf.Min(w - 1, 2 * x), x1 = Mathf.Min(w - 1, 2 * x + 1);
                        Color32 a = px[y0 * w + x0], b = px[y0 * w + x1], c = px[y1 * w + x0], d = px[y1 * w + x1];
                        next[y * nw + x] = new Color32(
                            ToGamma[(int)((ToLinear[a.r] + ToLinear[b.r] + ToLinear[c.r] + ToLinear[d.r]) * 0.25f * 4095f + 0.5f)],
                            ToGamma[(int)((ToLinear[a.g] + ToLinear[b.g] + ToLinear[c.g] + ToLinear[d.g]) * 0.25f * 4095f + 0.5f)],
                            ToGamma[(int)((ToLinear[a.b] + ToLinear[b.b] + ToLinear[c.b] + ToLinear[d.b]) * 0.25f * 4095f + 0.5f)],
                            (byte)((a.a + b.a + c.a + d.a + 2) / 4));
                    }
                }
                t.SetPixels32(next, mip);
                px = next; w = nw; h = nh;
            }
            t.Apply(false, true);
        }

        /// <summary>The leaf atlas as the importer makes it with alphaIsTransparency.</summary>
        Texture2D LeafAtlas(string path) => Cached($"atlas|{Stamp(path)}", () =>
        {
            var t = Read(path, true, true) ?? throw new Exception($"no picture {path}");
            Settings(t, true);
            int w = t.width, h = t.height;
            var px = t.GetPixels32(0);
            Bleed(px, w, h);
            t.SetPixels32(px, 0);
            LinearMips(t, px);   // the mip levels from the bled colours
            return t;
        });

        /// <summary>Colour bled from the drawn pixels into the fully transparent ones (alpha stays 0), so that a
        /// filtered sample at a leaf's edge does not pull in the colour that happens to lie under the cut-out.</summary>
        static void Bleed(Color32[] px, int w, int h)
        {
            // pull: a pyramid of the drawn pixels' colour sums and counts
            var levels = new List<(float[] sum, int w, int h)>();
            var sum = new float[w * h * 4];
            for (var i = 0; i < px.Length; i++) if (px[i].a > 0) { sum[4 * i] = px[i].r; sum[4 * i + 1] = px[i].g; sum[4 * i + 2] = px[i].b; sum[4 * i + 3] = 1f; }
            levels.Add((sum, w, h));
            while (w > 1 || h > 1)
            {
                int nw = Mathf.Max(1, w / 2), nh = Mathf.Max(1, h / 2);
                var next = new float[nw * nh * 4];
                for (var y = 0; y < h; y++)
                {
                    var ny = Mathf.Min(nh - 1, y / 2);
                    for (var x = 0; x < w; x++)
                    {
                        int from = 4 * (y * w + x), to = 4 * (ny * nw + Mathf.Min(nw - 1, x / 2));
                        next[to] += sum[from]; next[to + 1] += sum[from + 1]; next[to + 2] += sum[from + 2]; next[to + 3] += sum[from + 3];
                    }
                }
                sum = next; w = nw; h = nh;
                levels.Add((sum, w, h));
            }
            // push: an empty cell takes its parent's mean colour
            for (var k = levels.Count - 2; k >= 0; k--)
            {
                var (fine, fw, fh) = levels[k];
                var (coarse, cw, ch) = levels[k + 1];
                for (var y = 0; y < fh; y++)
                {
                    var cy = Mathf.Min(ch - 1, y / 2);
                    for (var x = 0; x < fw; x++)
                    {
                        var at = 4 * (y * fw + x);
                        if (fine[at + 3] > 0f) continue;
                        var from = 4 * (cy * cw + Mathf.Min(cw - 1, x / 2));
                        var n = coarse[from + 3];
                        if (n <= 0f) continue;
                        fine[at] = coarse[from] / n; fine[at + 1] = coarse[from + 1] / n; fine[at + 2] = coarse[from + 2] / n; fine[at + 3] = 1f;
                    }
                }
            }
            var filled = levels[0].sum;
            for (var i = 0; i < px.Length; i++)
                if (px[i].a == 0) px[i] = new Color32((byte)(filled[4 * i] + 0.5f), (byte)(filled[4 * i + 1] + 0.5f), (byte)(filled[4 * i + 2] + 0.5f), 0);
        }

        /// <summary>TreeToolBuilder.PackMask.</summary>
        Texture2D Mask(string aoPath, string roughPath, string bPath, float bDefault, bool clamp) => Cached($"mask|{Stamp(aoPath)}|{Stamp(roughPath)}|{Stamp(bPath)}|{bDefault}", () =>
        {
            var rough = Read(roughPath, false, false) ?? throw new Exception($"no roughness map {roughPath}");
            int w = rough.width, h = rough.height;
            var g = rough.GetPixels32();
            var r = Pixels(Read(aoPath, false, false), w, h);
            var b = Pixels(Read(bPath, false, false), w, h);
            var px = new Color32[w * h];
            var bByte = (byte)Mathf.RoundToInt(bDefault * 255f);
            for (var i = 0; i < px.Length; i++)
                px[i] = new Color32(r != null ? r[i].r : (byte)255, (byte)(255 - g[i].r), b != null ? b[i].r : bByte, 255);
            UnityEngine.Object.Destroy(rough);
            var tex = new Texture2D(w, h, TextureFormat.RGBA32, true, true) { name = Path.GetFileNameWithoutExtension(roughPath) + " mask" };
            tex.SetPixels32(px);
            Settings(tex, clamp);
            tex.Apply(true, true);
            return tex;
        });

        static Color32[] Pixels(Texture2D t, int w, int h)
        {
            if (t == null) return null;
            Color32[] px;
            if (t.width == w && t.height == h) px = t.GetPixels32();
            else
            {
                var rt = RenderTexture.GetTemporary(w, h, 0, RenderTextureFormat.ARGB32, RenderTextureReadWrite.Linear);
                Graphics.Blit(t, rt);
                var prev = RenderTexture.active;
                RenderTexture.active = rt;
                var o = new Texture2D(w, h, TextureFormat.RGBA32, false, true);
                o.ReadPixels(new Rect(0, 0, w, h), 0, 0);
                RenderTexture.active = prev;
                RenderTexture.ReleaseTemporary(rt);
                px = o.GetPixels32();
                UnityEngine.Object.Destroy(o);
            }
            UnityEngine.Object.Destroy(t);
            return px;
        }

        /// <summary>TreeToolBuilder.Build's two materials for this tree.</summary>
        public void Make(TreeConfig cfg, out Material bark, out Material leaves)
        {
            lastTextureMs = 0f;
            if (leavesTemplate == null || barkTemplate == null) throw new Exception("the app has no material templates (they are made when the app's scene is built)");
            leaves = new Material(leavesTemplate) { name = cfg.name + "_Leaves" };
            leaves.SetTexture("_BaseColorMap", LeafAtlas(cfg.leaves.albedo));
            leaves.SetTexture("_NormalMap", Plain(cfg.leaves.normal, false, true));
            leaves.SetTexture("_MaskMap", Mask(cfg.leaves.ao, cfg.leaves.rough, cfg.leaves.trans, 0f, true));
            leaves.SetFloat("_TreeHeight", cfg.heightM);
            // a species that states no tint shows its atlas as it is (white), whatever the shader or an older material holds
            leaves.SetColor("_Tint", cfg.leaves.tint != null && cfg.leaves.tint.Length == 3 ? new Color(cfg.leaves.tint[0], cfg.leaves.tint[1], cfg.leaves.tint[2], 1f) : Color.white);
            {
                float k = cfg.leaves.sheen >= 0 ? cfg.leaves.sheen : 1f;
                foreach (var p in new[] { "_SmoothnessScale", "_Specular" })
                {
                    int i = leaves.shader.FindPropertyIndex(p);
                    if (i >= 0) leaves.SetFloat(p, k * leaves.shader.GetPropertyDefaultFloatValue(i));
                }
            }
            {
                int i = leaves.shader.FindPropertyIndex("_CrownShade");
                if (i >= 0) leaves.SetFloat("_CrownShade", cfg.leaves.crownShade >= 0 ? Mathf.Clamp01(cfg.leaves.crownShade) : leaves.shader.GetPropertyDefaultFloatValue(i));
            }
            if (leaves.HasProperty("_BackFaceView")) leaves.SetFloat("_BackFaceView", cfg.leaves.backFaceView >= 0 ? Mathf.Clamp01(cfg.leaves.backFaceView) : 0f);
            if (leaves.HasProperty("_UnderLift")) leaves.SetFloat("_UnderLift", Mathf.Clamp01(cfg.leaves.underLift));
            if (leaves.HasProperty("_SafeView")) leaves.SetFloat("_SafeView", Mathf.Clamp(cfg.leaves.safeView, 0f, 0.9f));
            if (leaves.HasProperty("_WorldFaceView")) leaves.SetFloat("_WorldFaceView", Mathf.Clamp01(cfg.leaves.worldFaceView));
            // skyReflection: the leaf shader's Sky Reflection, the share of the sky's glancing reflection kept (absent = 1, HDRP's own)
            if (leaves.HasProperty("_SkyReflection")) leaves.SetFloat("_SkyReflection", cfg.leaves.skyReflection >= 0 ? Mathf.Clamp01(cfg.leaves.skyReflection) : 1f);
            // oneNormal: a card's back keeps its front's normal (Double Sided Normal Mode None); else the template's own, Flip
            if (cfg.leaves.oneNormal)
            {
                leaves.SetFloat("_DoubleSidedNormalMode", 2f);
                leaves.SetVector("_DoubleSidedConstants", new Vector4(1f, 1f, 1f, 0f));
            }

            bark = new Material(barkTemplate) { name = cfg.name + "_Bark" };
            bark.SetTexture("_BaseColorMap", Plain(cfg.bark.albedo, true, false));
            bark.SetTexture("_NormalMap", Plain(cfg.bark.normal, false, false));
            bark.SetTexture("_MaskMap", Mask(cfg.bark.ao, cfg.bark.rough, cfg.bark.height, 0.5f, false));
            bark.SetFloat("_TreeHeight", cfg.heightM);
            var look = cfg.bark.look;
            bark.SetFloat("_StemOcclusion", look == null ? 0f : Mathf.Clamp01(look.stemOcclusion));
            if (bark.HasProperty("_CrownShade")) bark.SetFloat("_CrownShade", look == null ? 0f : Mathf.Clamp01(look.crownShade));
            if (bark.HasProperty("_CrownBase")) bark.SetFloat("_CrownBase", look == null ? 0f : look.crownBaseM);
            // likewise the bark: no tint stated, the bark picture as it is
            bark.SetColor("_Tint", look != null && look.tint != null && look.tint.Length == 3 ? new Color(look.tint[0], look.tint[1], look.tint[2], 1f) : Color.white);
            // skyReflection: the bark shader's Sky Reflection, the share of the sky's glancing reflection kept (absent = 1, HDRP's own)
            if (bark.HasProperty("_SkyReflection")) bark.SetFloat("_SkyReflection", look != null && look.skyReflection >= 0 ? Mathf.Clamp01(look.skyReflection) : 1f);
            if (look != null)
            {
                if (look.overrideRelief || look.normalScale > 0) bark.SetFloat("_NormalScale", look.normalScale);
                if (look.overrideRelief || look.parallax > 0) bark.SetFloat("_Parallax", look.parallax);
                if (look.ao > 0) bark.SetFloat("_AOStrength", look.ao);
            }
            if (string.IsNullOrEmpty(cfg.bark.height)) bark.SetFloat("_Parallax", 0f);
            // the stem's lower part and the wood above it in tiling barks of their own (absent = off: the trunk picture)
            foreach (var (files, name) in new[] { (cfg.bark.lower, "Lower"), (cfg.bark.upper, "Upper") })
            {
                var has = files != null && !string.IsNullOrEmpty(files.albedo) && files.tiling != null && files.tiling.Length == 4;
                if (bark.HasProperty($"_{name}Tiling")) bark.SetVector($"_{name}Tiling", has ? new Vector4(files.tiling[0], files.tiling[1], files.tiling[2], files.tiling[3]) : Vector4.zero);
                if (!has) continue;
                bark.SetTexture($"_{name}ColorMap", Plain(files.albedo, true, false));
                bark.SetTexture($"_{name}NormalMap", Plain(files.normal, false, false));
                bark.SetTexture($"_{name}MaskMap", Mask(files.ao, files.rough, files.height, 0.5f, false));
            }
            foreach (var m in new[] { leaves, bark })
            {
                m.enableInstancing = true;
                try { HDMaterial.ValidateMaterial(m); } catch (Exception e) { Debug.LogWarning($"[TreeLab] {m.name}: {e.Message}"); }
            }
        }
    }
}
