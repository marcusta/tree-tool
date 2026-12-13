// Tree lab app: what the editor does for it, once. The app itself (Assets/TreeToolLabApp/Runtime) has no editor code.
//
//   Tools/Tree Tool/Lab app/Make app scene        Assets/TreeToolLabApp/TreeLabApp.unity: the lab scene
//       (Assets/TreeToolLab/TreeLab.unity, made by Tools/Tree Tool/Lab/Build lab scene) with the app's object in it,
//       the two material templates made from the Tree Tool shader graphs, and the panel's settings
//   Tools/Tree Tool/Lab app/Build player          the scene as a program for this computer: <project>/Builds/TreeLab/
//       TreeLab.exe on Windows, TreeLab.app on a Mac
//
// From a command line, with the project closed:
//   Unity.exe -batchmode -quit -projectPath <project> -executeMethod TreeTool.LabApp.EditorTools.TreeLabAppBuild.BuildFromCommandLine
//       [-treelab-out <folder>] [-treelab-target windows|mac] [-treelab-compare <Assets/.../tree.prefab>]
// -treelab-target: the other computer's player (Unity needs that platform's build support module).
// -treelab-compare (or the environment's TREE_LAB_COMPARE, or the line in <project>/TreeLabApp/compare.txt, which
// scripts/lab-app/build.ts --compare writes): a built tree put into the app to compare a shown tree with (POST /prefab).
using System;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Build;
using UnityEditor.Build.Reporting;
using UnityEditor.Rendering.HighDefinition;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.UIElements;

namespace TreeTool.LabApp.EditorTools
{
    public static class TreeLabAppBuild
    {
        const string Dir = "Assets/TreeToolLabApp";
        const string LabScene = "Assets/TreeToolLab/TreeLab.unity";
        const string AppScene = Dir + "/TreeLabApp.unity";
        const string Shaders = "Assets/TreeTool/Shaders";

        static string Arg(string name)
        {
            var a = Environment.GetCommandLineArgs();
            var i = Array.IndexOf(a, name);
            return i >= 0 && i + 1 < a.Length ? a[i + 1] : null;
        }

        static Material Template(string path, string shaderPath)
        {
            var shader = AssetDatabase.LoadAssetAtPath<Shader>(shaderPath) ?? throw new Exception($"no shader {shaderPath}: the Tree Tool shader graphs are not in this project");
            // made afresh every time: a template is the shader's own values and nothing else, as TreeToolBuilder's new material
            AssetDatabase.DeleteAsset(path);
            var m = new Material(shader) { enableInstancing = true };
            HDShaderUtils.ResetMaterialKeywords(m);
            AssetDatabase.CreateAsset(m, path);
            return m;
        }

        [MenuItem("Tools/Tree Tool/Lab app/Make app scene")]
        public static void MakeScene()
        {
            if (!File.Exists(LabScene)) throw new Exception($"no {LabScene}: run Tools/Tree Tool/Lab/Build lab scene first");
            Directory.CreateDirectory(Dir);
            AssetDatabase.Refresh();
            var leaves = Template(Dir + "/TreeLabLeaves.mat", Shaders + "/TreeToolLeaves.shadergraph");
            var bark = Template(Dir + "/TreeLabBark.mat", Shaders + "/TreeToolBark.shadergraph");

            var themePath = Dir + "/TreeLabTheme.tss";
            File.WriteAllText(themePath, "@import url(\"unity-theme://default\");\n");
            AssetDatabase.ImportAsset(themePath, ImportAssetOptions.ForceSynchronousImport);
            var panelPath = Dir + "/TreeLabPanel.asset";
            var panel = AssetDatabase.LoadAssetAtPath<PanelSettings>(panelPath);
            if (panel == null) { panel = ScriptableObject.CreateInstance<PanelSettings>(); AssetDatabase.CreateAsset(panel, panelPath); }
            panel.themeStyleSheet = AssetDatabase.LoadAssetAtPath<ThemeStyleSheet>(themePath);
            panel.scaleMode = PanelScaleMode.ConstantPixelSize;
            EditorUtility.SetDirty(panel);
            AssetDatabase.SaveAssets();

            var scene = EditorSceneManager.OpenScene(LabScene, OpenSceneMode.Single);
            // the lab's placed tree and its scale props are the lab's own: the app's scene starts empty
            foreach (var root in scene.GetRootGameObjects())
                if (root.name == "TreeLab tree" || root.name == "TreeLab scale" || root.name == "TreeLab app" || root.name == "TreeLab input") UnityEngine.Object.DestroyImmediate(root);
            var app = new GameObject("TreeLab app").AddComponent<TreeLabApp>();
            // the panel's pointer and keys: with the Input System package as the project's only input, a run-time
            // UI Toolkit panel got no pointer in a player until the scene had an event system with that package's
            // module (found by name, so a project without the package still compiles)
            var eventSystem = Type.GetType("UnityEngine.EventSystems.EventSystem, UnityEngine.UI");
            var inputModule = Type.GetType("UnityEngine.InputSystem.UI.InputSystemUIInputModule, Unity.InputSystem");
            if (eventSystem != null && inputModule != null) new GameObject("TreeLab input", eventSystem, inputModule);
            else Debug.LogWarning("[TreeLab app] no event system added (needs the packages com.unity.ugui and com.unity.inputsystem)");
            app.leavesTemplate = leaves;
            app.barkTemplate = bark;
            app.panelSettings = panel;
            app.panelStyle = AssetDatabase.LoadAssetAtPath<StyleSheet>(Dir + "/Runtime/TreeLab.uss");
            if (app.panelStyle == null) Debug.LogWarning("[TreeLab app] no " + Dir + "/Runtime/TreeLab.uss: the panel keeps Unity's own look");
            var compareFile = Path.Combine(Path.GetDirectoryName(Application.dataPath), "TreeLabApp", "compare.txt");
            var compare = Arg("-treelab-compare") ?? Environment.GetEnvironmentVariable("TREE_LAB_COMPARE") ?? (File.Exists(compareFile) ? File.ReadAllText(compareFile).Trim() : null);
            if (!string.IsNullOrEmpty(compare))
            {
                app.comparePrefab = AssetDatabase.LoadAssetAtPath<GameObject>(compare);
                if (app.comparePrefab == null) throw new Exception($"no prefab at {compare}");
            }
            EditorSceneManager.SaveScene(scene, AppScene, true);
            EditorSceneManager.OpenScene(AppScene, OpenSceneMode.Single);   // the lab scene itself is left as it was on disk
            Debug.Log($"[TreeLab app] made {AppScene}{(app.comparePrefab != null ? " with " + compare + " to compare with" : "")}");
        }

        [MenuItem("Tools/Tree Tool/Lab app/Build player")]
        public static void BuildPlayer()
        {
            var mac = (Arg("-treelab-target") ?? (Application.platform == RuntimePlatform.OSXEditor ? "mac" : "windows")) == "mac";
            MakeScene();
            // Mono, not IL2CPP: the app starts the generator program (System.Diagnostics.Process)
            PlayerSettings.SetScriptingBackend(NamedBuildTarget.Standalone, ScriptingImplementation.Mono2x);
            PlayerSettings.runInBackground = true;
            PlayerSettings.fullScreenMode = FullScreenMode.Windowed;
            PlayerSettings.defaultScreenWidth = 1600;
            PlayerSettings.defaultScreenHeight = 900;
            PlayerSettings.resizableWindow = true;
            PlayerSettings.SplashScreen.show = false;
            var folder = Arg("-treelab-out") ?? Path.Combine(Path.GetDirectoryName(Application.dataPath), "Builds", "TreeLab");
            Directory.CreateDirectory(folder);
            var started = DateTime.UtcNow;
            var report = BuildPipeline.BuildPlayer(new BuildPlayerOptions
            {
                scenes = new[] { AppScene }, locationPathName = Path.Combine(folder, mac ? "TreeLab.app" : "TreeLab.exe"), target = mac ? BuildTarget.StandaloneOSX : BuildTarget.StandaloneWindows64, options = BuildOptions.None,
            });
            var s = report.summary;
            var text = $"{{\"result\":\"{s.result}\",\"seconds\":{(DateTime.UtcNow - started).TotalSeconds:0},\"bytes\":{s.totalSize},\"errors\":{s.totalErrors},\"warnings\":{s.totalWarnings},\"folder\":\"{folder.Replace('\\', '/')}\"}}";
            File.WriteAllText(Path.Combine(folder, "build.json"), text + "\n");
            Debug.Log($"[TreeLab app] player build: {text}");
            if (s.result != BuildResult.Succeeded) throw new Exception($"the player build did not succeed: {s.result}, {s.totalErrors} errors");
        }

        public static void BuildFromCommandLine()
        {
            try { BuildPlayer(); }
            catch (Exception e) { Debug.LogError("[TreeLab app] " + e); EditorApplication.Exit(1); }
        }
    }
}
