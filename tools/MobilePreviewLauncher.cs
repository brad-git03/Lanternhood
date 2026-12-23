using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

internal static class MobilePreviewLauncher
{
    private const string PreviewTitle = "The Last Lantern Mobile Preview - ";
    private const string PreviewPath = "/previews/mobile.html?window=1";
    private static readonly int[] LocalPorts = { 5173, 5174, 5175, 5176, 5177 };

    [STAThread]
    private static void Main()
    {
        using (var instance = new Mutex(false, "Local\\LastLanternMobilePreview"))
        {
            if (!instance.WaitOne(0))
            {
                IntPtr existing = FindPreview();
                if (existing != IntPtr.Zero)
                {
                    ShowWindow(existing, 9);
                    SetForegroundWindow(existing);
                }
                return;
            }

            try
            {
                SetProcessDpiAwarenessContext(new IntPtr(-4));
                RunPreview();
            }
            catch (Exception error)
            {
                MessageBox.Show(error.Message, "The Last Lantern Mobile Preview", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
            finally
            {
                instance.ReleaseMutex();
            }
        }
    }

    private static void RunPreview()
    {
        string root = AppDomain.CurrentDomain.BaseDirectory;
        string vite = Path.Combine(root, "node_modules", "vite", "bin", "vite.js");
        if (!File.Exists(Path.Combine(root, "previews", "mobile.html")) || !File.Exists(vite))
            throw new InvalidOperationException("Keep Mobile Preview.exe in the game folder with its existing node_modules.");

        string browser = FindBrowser();
        int port = 0;
        int freePort = 0;
        foreach (int candidate in LocalPorts)
        {
            if (IsPreviewServer(candidate))
            {
                port = candidate;
                break;
            }
            if (freePort == 0 && CanListen(candidate)) freePort = candidate;
        }

        using (var server = new LocalServer())
        {
            if (port == 0)
            {
                if (freePort == 0) throw new InvalidOperationException("Local preview ports 5173 through 5177 are already in use.");
                port = freePort;
                server.Start(root, vite, port);
                var startup = Stopwatch.StartNew();
                bool ready = false;
                while (startup.Elapsed < TimeSpan.FromSeconds(60) && !server.HasExited)
                {
                    if (IsPreviewServer(port))
                    {
                        ready = true;
                        break;
                    }
                    Thread.Sleep(250);
                }
                if (!ready) throw new InvalidOperationException("The local game server could not start. Run npm run dev in the game folder to see its startup error.");
            }

            string url = "http://127.0.0.1:" + port + PreviewPath;
            using (Process.Start(new ProcessStartInfo(browser, "--app=" + url + " --window-size=391,890") { UseShellExecute = false })) { }
            FollowPreviewWindow();
        }
    }

    private static bool CanListen(int port)
    {
        var probe = new TcpListener(IPAddress.Loopback, port) { ExclusiveAddressUse = true };
        try
        {
            probe.Start();
            return true;
        }
        catch (SocketException)
        {
            return false;
        }
        finally
        {
            probe.Stop();
        }
    }

    private static bool IsPreviewServer(int port)
    {
        var request = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + port + PreviewPath);
        request.Proxy = null;
        request.Accept = "text/html";
        request.Timeout = 1000;
        request.ReadWriteTimeout = 1000;
        try
        {
            using (var response = (HttpWebResponse)request.GetResponse())
            using (var reader = new StreamReader(response.GetResponseStream()))
            {
                return response.ContentType.StartsWith("text/html", StringComparison.OrdinalIgnoreCase)
                    && reader.ReadToEnd().Contains("/previews/mobile-preview-controls.js");
            }
        }
        catch (WebException error)
        {
            if (error.Response != null) error.Response.Close();
            return false;
        }
    }

    private static string FindBrowser()
    {
        const string userChoice = @"HKEY_CURRENT_USER\Software\Microsoft\Windows\Shell\Associations\UrlAssociations\http\UserChoice";
        string progId = Registry.GetValue(userChoice, "ProgId", "") as string;
        if (!String.IsNullOrEmpty(progId))
        {
            string command = Registry.GetValue(@"HKEY_CLASSES_ROOT\" + progId + @"\shell\open\command", "", "") as string;
            var match = Regex.Match(command ?? "", "^\\s*(?:\"([^\"]+\\.exe)\"|([^\"]+?\\.exe))(?:\\s|$)", RegexOptions.IgnoreCase);
            if (match.Success)
            {
                string executable = Environment.ExpandEnvironmentVariables(match.Groups[1].Success ? match.Groups[1].Value : match.Groups[2].Value);
                string name = Path.GetFileName(executable).ToLowerInvariant();
                if ((name == "msedge.exe" || name == "chrome.exe" || name == "brave.exe" || name == "vivaldi.exe") && File.Exists(executable))
                    return executable;
            }
        }

        foreach (string folder in new[] { "ProgramFiles(x86)", "ProgramW6432", "LOCALAPPDATA" })
        {
            string directory = Environment.GetEnvironmentVariable(folder);
            if (String.IsNullOrEmpty(directory)) continue;
            string edge = Path.Combine(directory, "Microsoft", "Edge", "Application", "msedge.exe");
            if (File.Exists(edge)) return edge;
        }
        throw new InvalidOperationException("An installed Edge, Chrome, Brave, or Vivaldi is needed to open the compact preview window.");
    }

    private static void FollowPreviewWindow()
    {
        var startup = Stopwatch.StartNew();
        IntPtr window;
        while ((window = FindPreview()) == IntPtr.Zero && startup.Elapsed < TimeSpan.FromSeconds(90))
            Thread.Sleep(200);
        if (window == IntPtr.Zero) throw new InvalidOperationException("The browser did not open a Mobile Preview window.");

        string previous = "";
        while (IsWindow(window))
        {
            string title = WindowTitle(window);
            if (title.StartsWith(PreviewTitle, StringComparison.Ordinal) && title != previous)
            {
                FitWindow(window, title.StartsWith(PreviewTitle + "Landscape", StringComparison.Ordinal));
                previous = title;
            }
            Thread.Sleep(200);
        }
    }

    private static IntPtr FindPreview()
    {
        IntPtr match = IntPtr.Zero;
        EnumWindows(delegate (IntPtr window, IntPtr unused)
        {
            if (!IsWindowVisible(window) || !WindowTitle(window).StartsWith(PreviewTitle, StringComparison.Ordinal)) return true;
            match = window;
            return false;
        }, IntPtr.Zero);
        return match;
    }

    private static string WindowTitle(IntPtr window)
    {
        var title = new StringBuilder(256);
        GetWindowText(window, title, title.Capacity);
        return title.ToString();
    }

    private static void FitWindow(IntPtr window, bool landscape)
    {
        var work = Screen.FromHandle(window).WorkingArea;
        double dpi = GetDpiForWindow(window) / 96.0;
        if (dpi <= 0) dpi = 1;
        int width = landscape ? 812 : 375;
        int height = landscape ? 375 : 812;
        const int frameWidth = 16;
        const int frameAndToolbarHeight = 78;
        double scale = Math.Min(1, Math.Min((work.Width / dpi - frameWidth) / width,
            (work.Height / dpi - frameAndToolbarHeight) / height));
        int outerWidth = (int)Math.Round((width * scale + frameWidth) * dpi);
        int outerHeight = (int)Math.Round((height * scale + frameAndToolbarHeight) * dpi);

        Rect current;
        if (!GetWindowRect(window, out current)) return;
        int left = Math.Max(work.Left, Math.Min(current.Left, work.Right - outerWidth));
        int top = Math.Max(work.Top, Math.Min(current.Top, work.Bottom - outerHeight));
        SetWindowPos(window, IntPtr.Zero, left, top, outerWidth, outerHeight, 0x14);
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct Rect { public int Left, Top, Right, Bottom; }

    private delegate bool EnumWindow(IntPtr window, IntPtr unused);
    [DllImport("user32.dll")] private static extern bool EnumWindows(EnumWindow callback, IntPtr unused);
    [DllImport("user32.dll")] private static extern bool IsWindow(IntPtr window);
    [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetWindowText(IntPtr window, StringBuilder title, int count);
    [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr window, int command);
    [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")] private static extern bool SetProcessDpiAwarenessContext(IntPtr context);
    [DllImport("user32.dll")] private static extern uint GetDpiForWindow(IntPtr window);
    [DllImport("user32.dll")] private static extern bool GetWindowRect(IntPtr window, out Rect bounds);
    [DllImport("user32.dll")] private static extern bool SetWindowPos(IntPtr window, IntPtr after, int x, int y, int width, int height, uint flags);

    private sealed class LocalServer : IDisposable
    {
        private Process process;
        public bool HasExited { get { return process.HasExited; } }

        public void Start(string root, string vite, int port)
        {
            try
            {
                process = Process.Start(new ProcessStartInfo("node.exe", "\"" + vite + "\" --host 127.0.0.1 --port " + port + " --strictPort")
                {
                    WorkingDirectory = root,
                    UseShellExecute = false,
                    CreateNoWindow = true,
                });
            }
            catch (System.ComponentModel.Win32Exception)
            {
                throw new InvalidOperationException("Node.js was not found on PATH. Use the Node.js installation already used to run the game.");
            }
        }

        public void Dispose()
        {
            if (process == null) return;
            if (!process.HasExited)
            {
                using (Process stop = Process.Start(new ProcessStartInfo(Path.Combine(Environment.SystemDirectory, "taskkill.exe"), "/PID " + process.Id + " /T /F")
                {
                    UseShellExecute = false,
                    CreateNoWindow = true,
                })) stop.WaitForExit(5000);
            }
            process.Dispose();
        }
    }
}
