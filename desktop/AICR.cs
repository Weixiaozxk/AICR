using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Reflection;
using System.Windows.Forms;

[assembly: AssemblyTitle("BoardLens-AICR")]
[assembly: AssemblyProduct("BoardLens-AICR 代码评审工作台")]
[assembly: AssemblyVersion("1.5.1.0")]

static class AICR {
    static string url;
    static void Open() {
        var edge = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
                                @"Microsoft\Edge\Application\msedge.exe");
        if (File.Exists(edge)) Process.Start(edge, "--app=" + url);
        else Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
    }

    [STAThread]
    static int Main(string[] args) {
        bool test = args.Length == 1 && args[0] == "--self-test";
        var dir = Path.Combine(Path.GetTempPath(), "AICR-" + Guid.NewGuid().ToString("N"));
        Process server = null;
        try {
            Directory.CreateDirectory(dir);
            using (var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("bundle"))
            using (var zip = new ZipArchive(stream, ZipArchiveMode.Read))
                zip.ExtractToDirectory(dir);
            var start = new ProcessStartInfo(Path.Combine(dir,"node.exe"),"review/ui.mjs --desktop") {
                WorkingDirectory = dir, UseShellExecute = false, CreateNoWindow = true,
                RedirectStandardOutput = true, RedirectStandardInput = true
            };
            start.EnvironmentVariables.Remove("NODE_OPTIONS");
            server = Process.Start(start);
            var ready = server.StandardOutput.ReadLineAsync();
            if (!ready.Wait(20000) || ready.Result == null ||
                !System.Text.RegularExpressions.Regex.IsMatch(ready.Result, @"^http://127\.0\.0\.1:\d+$"))
                throw new Exception("本地评审服务启动失败。");
            url = ready.Result;
            using (var client = new WebClient { Proxy = null }) {
                if (!client.DownloadString(url+"/init").Contains("\"demo\":true") ||
                    !client.DownloadString(url).Contains("AICR") ||
                    !client.DownloadString(url + "/product.css").Contains(".reviewLayout") ||
                    !client.DownloadString(url + "/workspace.js").Contains("folderPage") ||
                    !client.DownloadString(url + "/pipeline.js").Contains("pipelinePage"))
                    throw new Exception("工作台资源加载失败。");
            }
            if (test) return 0;
            Application.EnableVisualStyles();
            using (var menu = new ContextMenuStrip())
            using (var tray = new NotifyIcon()) {
                menu.Items.Add("打开工作台", null, (s,e) => Open());
                menu.Items.Add("Node.js 许可证", null, (s,e) => Process.Start(Path.Combine(dir,"node-LICENSE.txt")));
                menu.Items.Add("退出 AICR", null, (s,e) => Application.Exit());
                tray.Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
                tray.Text = "BoardLens-AICR 代码评审工作台";
                tray.ContextMenuStrip = menu;
                tray.DoubleClick += (s,e) => Open();
                tray.Visible = true;
                Open();
                Application.Run();
            }
            return 0;
        } catch(Exception e) {
            if (!test) MessageBox.Show(e.Message,"AICR", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        } finally {
            if(server != null) {
                server.StandardInput.Close();
                if(!server.WaitForExit(3000)) server.Kill();
                server.Dispose();
            }
            try { Directory.Delete(dir,true); } catch(IOException) {} catch(UnauthorizedAccessException) {}
        }
    }
}
