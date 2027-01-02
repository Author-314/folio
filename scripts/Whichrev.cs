using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("Whichrev")]
[assembly: AssemblyProduct("Whichrev")]
[assembly: AssemblyDescription("Design review and live Codex activity")]
[assembly: AssemblyVersion("1.2.0.0")]

static class Whichrev
{
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    static extern IntPtr FindWindow(string className, string title);
    [DllImport("user32.dll")]
    static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")]
    static extern bool ShowWindow(IntPtr window, int command);
    [DllImport("user32.dll")]
    static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")]
    static extern bool SetProcessDPIAware();

    [STAThread]
    static void Main()
    {
        SetProcessDPIAware();
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        try
        {
            var home = Path.Combine(Environment.GetEnvironmentVariable("LOCALAPPDATA")
                ?? Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Whichrev");
            var data = Environment.GetEnvironmentVariable("FOLIO_DIR") ?? Path.Combine(home, "data");
            string key;
            using (var sha = SHA256.Create())
                key = BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(
                    Path.GetFullPath(data).TrimEnd('\\').ToUpperInvariant())), 0, 12);
            bool first;
            using (var instance = new Mutex(true, @"Local\Whichrev-" + key, out first))
            {
                if (!first)
                {
                    var window = FindWindow(null, "Whichrev");
                    if (IsIconic(window)) ShowWindow(window, 9); // SW_RESTORE
                    SetForegroundWindow(window);
                    return;
                }
                var runtime = Extract(home);
                AppDomain.CurrentDomain.AssemblyResolve += (sender, args) => {
                    var name = new AssemblyName(args.Name).Name;
                    if (name != "Microsoft.Web.WebView2.Core" && name != "Microsoft.Web.WebView2.WinForms") return null;
                    return Assembly.LoadFrom(Path.Combine(runtime, name + ".dll"));
                };
                Run(runtime, Path.Combine(home, "WebView2", key));
            }
        }
        catch (Exception error)
        {
            MessageBox.Show("Whichrev could not start.\n\n" + error.GetBaseException().Message,
                "Whichrev", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    static string Extract(string home)
    {
        var app = Assembly.GetExecutingAssembly();
        var runtime = Path.Combine(home, "runtime", app.ManifestModule.ModuleVersionId.ToString("N"));
        Directory.CreateDirectory(runtime);
        using (var sha = SHA256.Create())
        foreach (var name in app.GetManifestResourceNames())
        {
            var file = Path.Combine(runtime, name);
            using (var source = app.GetManifestResourceStream(name))
            {
                var expected = sha.ComputeHash(source);
                if (File.Exists(file))
                    using (var existing = File.OpenRead(file))
                        if (expected.SequenceEqual(sha.ComputeHash(existing))) continue;

                var temp = file + "." + Guid.NewGuid().ToString("N");
                try
                {
                    using (var output = File.Open(temp, FileMode.CreateNew, FileAccess.ReadWrite, FileShare.None))
                    {
                        source.Position = 0;
                        source.CopyTo(output);
                        output.Position = 0;
                        if (!expected.SequenceEqual(sha.ComputeHash(output)))
                            throw new IOException("Could not verify " + name);
                    }
                    if (File.Exists(file)) File.Replace(temp, file, null);
                    else File.Move(temp, file);
                }
                finally { File.Delete(temp); }
            }
        }
        return runtime;
    }

    // Resolve WebView2 types only once both managed assemblies are loaded.
    [MethodImpl(MethodImplOptions.NoInlining)]
    static void Run(string runtime, string profile)
    {
        CoreWebView2Environment.SetLoaderDllFolderPath(runtime);
        using (var window = new Board(runtime, profile))
            Application.Run(window);
    }
}

sealed class Board : Form
{
    const string Origin = "https://whichrev.local";
    readonly WebView2 view = new WebView2 { Dock = DockStyle.Fill, AllowExternalDrop = false };
    readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = 32 * 1024 * 1024 };
    readonly Process engine = new Process();
    readonly Dictionary<int, TaskCompletionSource<Reply>> pending = new Dictionary<int, TaskCompletionSource<Reply>>();
    readonly SemaphoreSlim writing = new SemaphoreSlim(1);
    CoreWebView2Environment environment;
    StreamWriter input;
    int sequence;
    string dist;
    bool closing, checking;

    sealed class Reply
    {
        public string root { get; set; }
        public string error { get; set; }
        public int id { get; set; }
        public int status { get; set; }
        public string type { get; set; }
        public string body { get; set; }
    }

    public Board(string runtime, string profile)
    {
        Text = "Whichrev";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition = FormStartPosition.CenterScreen;
        MinimumSize = new Size(760, 540);
        Size = new Size(1360, 900);
        Size = Size.Empty == Screen.PrimaryScreen.WorkingArea.Size ? Size :
            new Size(Math.Min(Width, Screen.PrimaryScreen.WorkingArea.Width),
                     Math.Min(Height, Screen.PrimaryScreen.WorkingArea.Height));
        Controls.Add(view);
        engine.StartInfo = new ProcessStartInfo(Path.Combine(runtime, "Whichrev.Engine.exe"), "--desktop") {
            WorkingDirectory = runtime, UseShellExecute = false, CreateNoWindow = true,
            RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true,
            StandardOutputEncoding = Encoding.UTF8
        };
        Shown += async delegate { await Start(profile); };
        FormClosing += ConfirmClose;
    }

    async Task Start(string profile)
    {
        try
        {
            engine.Start();
            engine.BeginErrorReadLine();
            input = new StreamWriter(engine.StandardInput.BaseStream, new UTF8Encoding(false)) {
                AutoFlush = true, NewLine = "\n"
            };
            var ready = Read();
            if (await Task.WhenAny(ready, Task.Delay(30000)) != ready)
                throw new TimeoutException("The local engine did not start in time.");
            var root = (await ready).root;
            if (!Path.IsPathRooted(root) || !File.Exists(Path.Combine(root, "index.html")))
                throw new IOException("The app files are incomplete.");
            if (closing) return;
            Receive();
            environment = await CoreWebView2Environment.CreateAsync(null, profile);
            if (closing) return;
            await view.EnsureCoreWebView2Async(environment);
            if (closing) return;
            var core = view.CoreWebView2;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.AreHostObjectsAllowed = false;
            core.Settings.IsWebMessageEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            dist = root;
            core.NavigationStarting += (s, e) => e.Cancel = e.Uri != Origin + "/index.html";
            core.FrameNavigationStarting += (s, e) => e.Cancel = true;
            core.DownloadStarting += (s, e) => e.Cancel = true;
            core.PermissionRequested += (s, e) => e.State = CoreWebView2PermissionState.Deny;
            core.NewWindowRequested += Preview;
            core.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All,
                CoreWebView2WebResourceRequestSourceKinds.All);
            core.WebResourceRequested += Request;
            core.ProcessFailed += (s, e) => {
                if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.BrowserProcessExited ||
                    e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited)
                    BeginInvoke(new Action(() => Fail("The window stopped responding. Please reopen Whichrev.")));
            };
            core.Navigate(Origin + "/index.html");
        }
        catch (WebView2RuntimeNotFoundException)
        {
            Fail("Install Microsoft Edge WebView2 Runtime and reopen Whichrev.");
        }
        catch (Exception error) { Fail(error.GetBaseException().Message); }
    }

    void Preview(object sender, CoreWebView2NewWindowRequestedEventArgs e)
    {
        e.Handled = true;
        Uri uri;
        if (!e.IsUserInitiated || !Uri.TryCreate(e.Uri, UriKind.Absolute, out uri) ||
            uri.UserInfo != "" || (uri.AbsoluteUri != "http://127.0.0.1:4320/" &&
            uri.AbsoluteUri != "http://127.0.0.1:4321/" &&
            uri.GetLeftPart(UriPartial.Authority) != "https://example.com" &&
            uri.GetLeftPart(UriPartial.Authority) != "https://www.figma.com" &&
            uri.GetLeftPart(UriPartial.Authority) != "https://figma.com")) return;
        BeginInvoke(new Action(() => {
            try { Process.Start(new ProcessStartInfo(uri.AbsoluteUri) { UseShellExecute = true }); }
            catch (Exception error) { MessageBox.Show(this, error.Message, Text); }
        }));
    }

    async Task<Reply> Read()
    {
        var line = await engine.StandardOutput.ReadLineAsync();
        if (line == null) throw new IOException("The local engine stopped. Please reopen Whichrev.");
        var reply = json.Deserialize<Reply>(line);
        if (reply.error != null) throw new IOException(reply.error);
        return reply;
    }

    async void Receive()
    {
        try
        {
            while (!closing)
            {
                var reply = await Read();
                TaskCompletionSource<Reply> result;
                if (pending.TryGetValue(reply.id, out result)) result.SetResult(reply);
            }
        }
        catch (Exception error) { Fail(error.GetBaseException().Message); }
    }

    async Task<Reply> Send(int id, object message)
    {
        var result = new TaskCompletionSource<Reply>(TaskCreationOptions.RunContinuationsAsynchronously);
        pending.Add(id, result);
        try
        {
            await writing.WaitAsync();
            try { await input.WriteLineAsync(json.Serialize(message)); }
            finally { writing.Release(); }
            if (await Task.WhenAny(result.Task, Task.Delay(60000)) != result.Task)
                throw new TimeoutException();
            return await result.Task;
        }
        finally { pending.Remove(id); }
    }

    static string Header(CoreWebView2WebResourceRequest req, string name)
    {
        return req.Headers.Contains(name) ? req.Headers.GetHeader(name) : "";
    }

    CoreWebView2WebResourceResponse Response(int status, string type, byte[] body)
    {
        return environment.CreateWebResourceResponse(new MemoryStream(body), status,
            status == 204 ? "No Content" : status == 200 ? "OK" : "Error",
            "Content-Type: " + type + "\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff");
    }

    async void Request(object sender, CoreWebView2WebResourceRequestedEventArgs e)
    {
        var req = e.Request;
        Uri uri;
        if (!Uri.TryCreate(req.Uri, UriKind.Absolute, out uri) ||
            uri.GetLeftPart(UriPartial.Authority) != Origin ||
            (req.Method != "GET" && req.Method != "POST") ||
            (req.Method == "POST" && Header(req, "Origin") != Origin))
        {
            e.Response = Response(403, "text/plain", new byte[0]);
            return;
        }
        // WebView2 resolves virtual host mappings before interceptors. Serve the
        // bundled UI and the private API through the same origin instead.
        if (!uri.AbsolutePath.StartsWith("/api/", StringComparison.Ordinal))
        {
            string path = uri.AbsolutePath;
            if (req.Method == "GET" && System.Text.RegularExpressions.Regex.IsMatch(path,
                @"^/(index\.html|folio\.svg|assets/[A-Za-z0-9_.-]+\.(js|css|woff2))$"))
            {
                var mime = path.EndsWith(".js") ? "application/javascript" : path.EndsWith(".css") ? "text/css" :
                    path.EndsWith(".svg") ? "image/svg+xml" : path.EndsWith(".woff2") ? "font/woff2" : "text/html";
                try {
                    e.Response = Response(200, mime, File.ReadAllBytes(Path.Combine(dist, path.Substring(1))));
                    return;
                } catch (IOException) { }
            }
            e.Response = Response(404, "text/plain", new byte[0]);
            return;
        }
        var deferral = e.GetDeferral();
        try
        {
            string body = "", type = Header(req, "Content-Type");
            if (req.Method == "POST" && uri.AbsolutePath == "/api/checkout")
            {
                // Leave the WebView2 event stack before opening a modal dialog.
                await Task.Yield();
                using (var picker = new FolderBrowserDialog {
                    Description = "Choose a local repository", ShowNewFolderButton = false
                })
                {
                    if (picker.ShowDialog(this) != DialogResult.OK)
                    {
                        e.Response = Response(200, "application/json", Encoding.UTF8.GetBytes("{}"));
                        return;
                    }
                    type = "application/json";
                    body = Convert.ToBase64String(Encoding.UTF8.GetBytes(
                        json.Serialize(new { folder = picker.SelectedPath })));
                }
            }
            else if (req.Content != null)
            {
                using (var bytes = new MemoryStream())
                {
                    req.Content.CopyTo(bytes);
                    body = Convert.ToBase64String(bytes.GetBuffer(), 0, (int)bytes.Length);
                }
            }
            int id = ++sequence;
            var reply = await Send(id, new {
                id, path = uri.PathAndQuery, method = req.Method,
                version = Header(req, "X-Board-Version"), contentType = type, body
            });
            if (!closing) e.Response = Response(reply.status, reply.type, Convert.FromBase64String(reply.body ?? ""));
        }
        catch (Exception)
        {
            if (!closing) e.Response = Response(503, "application/json",
                Encoding.UTF8.GetBytes("{\"code\":\"ENGINE_UNAVAILABLE\",\"message\":\"The local engine is unavailable.\"}"));
        }
        finally { if (!closing) deferral.Complete(); }
    }

    void Fail(string message)
    {
        if (closing) return;
        closing = true;
        MessageBox.Show(this, message, Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
        Close();
    }

    async void ConfirmClose(object sender, FormClosingEventArgs e)
    {
        if (closing || e.CloseReason != CloseReason.UserClosing || view.CoreWebView2 == null) return;
        e.Cancel = true;
        if (checking) return;
        checking = true;
        await Task.Yield();
        try
        {
            var busy = view.CoreWebView2.ExecuteScriptAsync("Boolean(window.whichrevBusy)");
            if (await Task.WhenAny(busy, Task.Delay(1500)) == busy && await busy == "true" &&
                MessageBox.Show(this, "Stop active work and discard unsaved edits?", Text,
                    MessageBoxButtons.YesNo, MessageBoxIcon.Warning, MessageBoxDefaultButton.Button2) != DialogResult.Yes)
                return;
        }
        catch (Exception) { /* A failed renderer must not prevent shutdown. */ }
        finally { checking = false; }
        closing = true;
        Close();
    }

    protected override void OnFormClosed(FormClosedEventArgs e)
    {
        closing = true;
        if (input != null)
        {
            try { engine.StandardInput.BaseStream.Close(); }
            catch (IOException) { }
            try { if (!engine.WaitForExit(5000)) engine.Kill(); }
            catch (InvalidOperationException) { }
        }
        engine.Dispose();
        base.OnFormClosed(e);
    }
}
