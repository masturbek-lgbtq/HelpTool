using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Net.Http;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Windows.Media.Control;
using Windows.Storage.Streams;

namespace PersonalAssistantDesktop
{
    internal static class Program
    {
        private const string BaseUrl = "http://127.0.0.1:3847";
        private static readonly string AppDir = AppDomain.CurrentDomain.BaseDirectory;
        private static readonly HttpClient Http = new HttpClient { Timeout = TimeSpan.FromSeconds(4) };
        private static readonly JavaScriptSerializer Json = new JavaScriptSerializer { MaxJsonLength = 2 * 1024 * 1024 };

        private static Form mainForm;
        private static WebView2 webView;
        private static NotifyIcon trayIcon;
        private static System.Windows.Forms.Timer pulseTimer;
        private static System.Windows.Forms.Timer suspendTimer;
        private static Icon appIcon;
        private static bool isPulsing;
        private static bool isExiting;
        private static bool isWebViewSuspended;

        private static string lastTrackSignature = "";
        private static string cachedCoverData = "";
        private static string cachedAccentHex = "#6d7c47";

        [DllImport("user32.dll")]
        private static extern bool SetProcessDPIAware();

        [DllImport("user32.dll")]
        private static extern bool SetProcessDpiAwarenessContext(IntPtr dpiFlag);

        [DllImport("user32.dll")]
        private static extern IntPtr GetForegroundWindow();

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

        [DllImport("user32.dll")]
        private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

        [StructLayout(LayoutKind.Sequential)]
        private struct LASTINPUTINFO
        {
            public uint cbSize;
            public uint dwTime;
        }

        [DllImport("user32.dll")]
        private static extern bool GetLastInputInfo(ref LASTINPUTINFO plii);

        [DllImport("user32.dll")]
        private static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);

        private const byte VK_MEDIA_NEXT_TRACK = 0xB0;
        private const byte VK_MEDIA_PREV_TRACK = 0xB1;
        private const byte VK_MEDIA_PLAY_PAUSE = 0xB3;
        private const uint KEYEVENTF_KEYUP = 0x0002;

        private static void SendMediaKey(string action)
        {
            byte vk = 0;
            if (action == "next") vk = VK_MEDIA_NEXT_TRACK;
            else if (action == "prev") vk = VK_MEDIA_PREV_TRACK;
            else if (action == "playpause") vk = VK_MEDIA_PLAY_PAUSE;
            if (vk == 0) return;
            try
            {
                keybd_event(vk, 0, 0, UIntPtr.Zero);
                keybd_event(vk, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
            }
            catch { }
        }

        private static uint GetIdleSeconds()
        {
            try
            {
                var lii = new LASTINPUTINFO { cbSize = (uint)Marshal.SizeOf(typeof(LASTINPUTINFO)) };
                if (GetLastInputInfo(ref lii))
                {
                    uint diffMs = unchecked((uint)Environment.TickCount - lii.dwTime);
                    return diffMs / 1000u;
                }
            }
            catch { }
            return 0;
        }

        private static void GetActiveWindowInfo(out string procName, out string title)
        {
            procName = "";
            title = "";
            try
            {
                IntPtr hWnd = GetForegroundWindow();
                if (hWnd == IntPtr.Zero) return;

                var sb = new StringBuilder(256);
                GetWindowText(hWnd, sb, sb.Capacity);
                title = sb.ToString().Trim();

                uint pid;
                GetWindowThreadProcessId(hWnd, out pid);
                if (pid > 0)
                {
                    using (var proc = Process.GetProcessById((int)pid))
                    {
                        procName = proc.ProcessName ?? "";
                    }
                }
            }
            catch { }
        }

        private static Task<T> AwaitWinRt<T>(Windows.Foundation.IAsyncOperation<T> op)
        {
            var tcs = new TaskCompletionSource<T>();
            op.Completed = (info, status) =>
            {
                if (status == Windows.Foundation.AsyncStatus.Completed)
                {
                    try { tcs.TrySetResult(info.GetResults()); } catch (Exception ex) { tcs.TrySetException(ex); }
                }
                else
                {
                    tcs.TrySetResult(default(T));
                }
            };
            return tcs.Task;
        }

        private static async Task<Dictionary<string, object>> ReadSystemMediaAsync()
        {
            var res = new Dictionary<string, object>
            {
                { "title", "" },
                { "artist", "" },
                { "app", "" },
                { "status", "Stopped" }
            };
            try
            {
                var mgr = await AwaitWinRt(GlobalSystemMediaTransportControlsSessionManager.RequestAsync());
                if (mgr == null) return res;
                var session = mgr.GetCurrentSession();
                if (session == null) return res;

                var playback = session.GetPlaybackInfo();
                string st = "Stopped";
                if (playback != null)
                {
                    if (playback.PlaybackStatus == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing) st = "Playing";
                    else if (playback.PlaybackStatus == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Paused) st = "Paused";
                }

                var props = await AwaitWinRt(session.TryGetMediaPropertiesAsync());
                string title = props != null ? (props.Title ?? "").Trim() : "";
                string artist = props != null ? (props.Artist ?? "").Trim() : "";
                string appId = session.SourceAppUserModelId ?? "";

                res["title"] = title;
                res["artist"] = artist;
                res["app"] = appId;
                res["status"] = st;

                string sig = title + "::" + artist;
                if (!string.IsNullOrEmpty(title) && sig != lastTrackSignature)
                {
                    lastTrackSignature = sig;
                    cachedCoverData = "";
                    cachedAccentHex = "#6d7c47";
                    try
                    {
                        if (props != null && props.Thumbnail != null)
                        {
                            using (var stream = await AwaitWinRt(props.Thumbnail.OpenReadAsync()))
                            using (var reader = new DataReader(stream.GetInputStreamAt(0)))
                            {
                                uint sz = (uint)Math.Min(stream.Size, 2 * 1024 * 1024);
                                await AwaitWinRt(reader.LoadAsync(sz));
                                byte[] bytes = new byte[sz];
                                reader.ReadBytes(bytes);
                                using (var inMs = new MemoryStream(bytes))
                                using (var img = Image.FromStream(inMs))
                                using (var thumb = new Bitmap(64, 64))
                                {
                                    using (var g = Graphics.FromImage(thumb))
                                    {
                                        g.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
                                        g.DrawImage(img, 0, 0, 64, 64);
                                    }
                                    cachedAccentHex = ComputeSoftDominantHex(thumb);
                                    using (var ms = new MemoryStream())
                                    {
                                        thumb.Save(ms, ImageFormat.Jpeg);
                                        cachedCoverData = "data:image/jpeg;base64," + Convert.ToBase64String(ms.ToArray());
                                    }
                                }
                            }
                        }
                    }
                    catch { }
                    res["cover_data"] = cachedCoverData;
                    res["accent_hex"] = cachedAccentHex;
                }
            }
            catch { }
            return res;
        }

        private static string ComputeSoftDominantHex(Bitmap bmp)
        {
            long sumR = 0, sumG = 0, sumB = 0, count = 0;
            for (int y = 4; y < bmp.Height - 4; y += 4)
            {
                for (int x = 4; x < bmp.Width - 4; x += 4)
                {
                    Color c = bmp.GetPixel(x, y);
                    int max = Math.Max(c.R, Math.Max(c.G, c.B));
                    int min = Math.Min(c.R, Math.Min(c.G, c.B));
                    int weight = 1 + (max - min) / 24;
                    if (max < 25) continue;
                    sumR += c.R * weight;
                    sumG += c.G * weight;
                    sumB += c.B * weight;
                    count += weight;
                }
            }
            if (count == 0) return "#6d7c47";
            int r = (int)Math.Min(230, Math.Max(45, sumR / count));
            int g = (int)Math.Min(230, Math.Max(45, sumG / count));
            int b = (int)Math.Min(230, Math.Max(45, sumB / count));
            return string.Format("#{0:X2}{1:X2}{2:X2}", r, g, b);
        }

        private static void EnableHighDpi()
        {
            try { if (SetProcessDpiAwarenessContext(new IntPtr(-4))) return; } catch { }
            try { SetProcessDPIAware(); } catch { }
        }

        [STAThread]
        private static void Main()
        {
            EnableHighDpi();
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            bool createdNew;
            using (var mutex = new Mutex(true, "HelpToolV4DesktopMutex", out createdNew))
            using (var showEvent = new EventWaitHandle(false, EventResetMode.AutoReset, "HelpToolV4ShowEvent"))
            {
                EnsureBackendRunning();
                if (!createdNew)
                {
                    showEvent.Set();
                    return;
                }

                LoadAppIcon();
                InitializeMainForm();
                InitializeTrayAndTracker();

                ThreadPool.RegisterWaitForSingleObject(showEvent, (state, timedOut) =>
                {
                    if (mainForm != null && !mainForm.IsDisposed)
                    {
                        try { mainForm.BeginInvoke((Action)(() => ShowMainWindow())); } catch { }
                    }
                }, null, -1, false);

                Application.Run(mainForm);

                if (trayIcon != null)
                {
                    trayIcon.Visible = false;
                    trayIcon.Dispose();
                }
            }
        }

        private static void LoadAppIcon()
        {
            try
            {
                string ico = Path.Combine(AppDir, "joker-noir-v2.ico");
                if (File.Exists(ico)) { appIcon = new Icon(ico); return; }
            }
            catch { }
            appIcon = SystemIcons.Application;
        }

        private static bool IsBackendAlive()
        {
            try
            {
                var res = Http.GetAsync(BaseUrl + "/api/ping").GetAwaiter().GetResult();
                return res.IsSuccessStatusCode;
            }
            catch { return false; }
        }

        private static void EnsureBackendRunning()
        {
            if (IsBackendAlive()) return;
            string vbs = Path.Combine(AppDir, "start-bot.vbs");
            if (File.Exists(vbs))
            {
                try
                {
                    Process.Start(new ProcessStartInfo("wscript.exe", "//B \"" + vbs + "\"")
                    {
                        WorkingDirectory = AppDir,
                        UseShellExecute = false,
                        CreateNoWindow = true
                    });
                }
                catch { }
            }
            var sw = Stopwatch.StartNew();
            while (sw.ElapsedMilliseconds < 5000)
            {
                Thread.Sleep(250);
                if (IsBackendAlive()) break;
            }
        }

        private static void InitializeMainForm()
        {
            var area = Screen.PrimaryScreen != null ? Screen.PrimaryScreen.WorkingArea : new Rectangle(0, 0, 1366, 768);
            int width = Math.Min(1380, Math.Max(920, area.Width - 60));
            int height = Math.Min(860, Math.Max(620, area.Height - 50));

            mainForm = new Form
            {
                Text = "Помощник 4.0",
                Icon = appIcon,
                AutoScaleMode = AutoScaleMode.Dpi,
                Size = new Size(width, height),
                MinimumSize = new Size(760, 540),
                StartPosition = FormStartPosition.CenterScreen,
                BackColor = Color.FromArgb(14, 15, 13)
            };

            webView = new WebView2 { Dock = DockStyle.Fill };
            mainForm.Controls.Add(webView);

            suspendTimer = new System.Windows.Forms.Timer { Interval = 400 };
            suspendTimer.Tick += async (s, e) =>
            {
                suspendTimer.Stop();
                await SuspendWebViewIfHiddenAsync();
            };

            mainForm.Shown += async (s, e) => await InitWebViewAsync();
            mainForm.Resize += (s, e) =>
            {
                if (mainForm.WindowState == FormWindowState.Minimized) ScheduleWebViewSuspend();
                else if (mainForm.Visible) ResumeWebView();
            };
            mainForm.FormClosing += (s, e) =>
            {
                if (!isExiting && e.CloseReason == CloseReason.UserClosing)
                {
                    e.Cancel = true;
                    mainForm.Hide();
                    ScheduleWebViewSuspend();
                }
            };
        }

        private static void ScheduleWebViewSuspend()
        {
            try
            {
                if (webView != null && webView.CoreWebView2 != null)
                {
                    webView.CoreWebView2.MemoryUsageTargetLevel = CoreWebView2MemoryUsageTargetLevel.Low;
                }
                if (suspendTimer != null) { suspendTimer.Stop(); suspendTimer.Start(); }
            }
            catch { }
        }

        private static async Task SuspendWebViewIfHiddenAsync()
        {
            try
            {
                if (mainForm == null || mainForm.IsDisposed || webView == null || webView.CoreWebView2 == null) return;
                bool hidden = !mainForm.Visible || mainForm.WindowState == FormWindowState.Minimized;
                if (!hidden || isWebViewSuspended) return;

                webView.Visible = false;
                webView.CoreWebView2.MemoryUsageTargetLevel = CoreWebView2MemoryUsageTargetLevel.Low;
                bool ok = await webView.CoreWebView2.TrySuspendAsync();
                if (ok) isWebViewSuspended = true;
                else if (mainForm.Visible && mainForm.WindowState != FormWindowState.Minimized) webView.Visible = true;
            }
            catch { }
        }

        private static void ResumeWebView()
        {
            try
            {
                if (suspendTimer != null) suspendTimer.Stop();
                if (webView != null)
                {
                    if (!webView.Visible) webView.Visible = true;
                    if (webView.CoreWebView2 != null)
                    {
                        webView.CoreWebView2.MemoryUsageTargetLevel = CoreWebView2MemoryUsageTargetLevel.Normal;
                        if (isWebViewSuspended)
                        {
                            webView.CoreWebView2.Resume();
                            isWebViewSuspended = false;
                        }
                    }
                }
            }
            catch { }
        }

        private static async Task InitWebViewAsync()
        {
            try
            {
                string userDataDir = Path.Combine(AppDir, "webview-data");
                var opts = new CoreWebView2EnvironmentOptions("--renderer-process-limit=1");
                var env = await CoreWebView2Environment.CreateAsync(null, userDataDir, opts);
                await webView.EnsureCoreWebView2Async(env);

                webView.CoreWebView2.Settings.AreDefaultContextMenusEnabled = false;
                webView.CoreWebView2.Settings.AreDevToolsEnabled = false;
                webView.CoreWebView2.Settings.IsStatusBarEnabled = false;
                webView.CoreWebView2.NewWindowRequested += (s, e) =>
                {
                    e.Handled = true;
                    try { Process.Start(new ProcessStartInfo(e.Uri) { UseShellExecute = true }); } catch { }
                };

                webView.Source = new Uri(BaseUrl + "/");
            }
            catch (Exception ex)
            {
                MessageBox.Show("Не удалось запустить окно: " + ex.Message, "Помощник 4.0", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }

        private static void ShowMainWindow()
        {
            if (mainForm == null || mainForm.IsDisposed) return;
            ResumeWebView();
            if (!mainForm.Visible) mainForm.Show();
            if (mainForm.WindowState == FormWindowState.Minimized) mainForm.WindowState = FormWindowState.Normal;
            mainForm.Activate();
            mainForm.BringToFront();
        }

        private static void InitializeTrayAndTracker()
        {
            var menu = new ContextMenuStrip();
            menu.Items.Add("Открыть Помощник 4.0", null, (s, e) => ShowMainWindow());
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add("Полный выход (остановить службу)", null, (s, e) => StopAllAndExit());
            menu.Items.Add("Свернуть / закрыть окно", null, (s, e) => { isExiting = true; Application.Exit(); });

            trayIcon = new NotifyIcon
            {
                Icon = appIcon,
                Text = "Помощник 4.0 — трекер ПК, свет 47.1 и проекты",
                ContextMenuStrip = menu,
                Visible = true
            };
            trayIcon.MouseClick += (s, e) => { if (e.Button == MouseButtons.Left) ShowMainWindow(); };
            trayIcon.DoubleClick += (s, e) => ShowMainWindow();

            // Нативный трекер ПК + Windows Media Player: 1 раз в 5 секунд (~0.1% CPU!)
            pulseTimer = new System.Windows.Forms.Timer { Interval = 5000 };
            pulseTimer.Tick += async (s, e) =>
            {
                if (isPulsing) return;
                isPulsing = true;
                try
                {
                    uint idleSec = GetIdleSeconds();
                    bool isAfk = idleSec >= 180;
                    string procName, winTitle;
                    GetActiveWindowInfo(out procName, out winTitle);
                    var media = await ReadSystemMediaAsync();

                    var payload = new Dictionary<string, object>
                    {
                        { "app_name", procName },
                        { "window_title", winTitle },
                        { "is_afk", isAfk },
                        { "idle_sec", (int)idleSec },
                        { "duration_sec", 5 },
                        { "media", media }
                    };
                    var content = new StringContent(Json.Serialize(payload), Encoding.UTF8, "application/json");
                    var res = await Http.PostAsync(BaseUrl + "/api/system/pulse", content);
                    if (res.IsSuccessStatusCode)
                    {
                        string respStr = await res.Content.ReadAsStringAsync();
                        var parsed = Json.Deserialize<Dictionary<string, object>>(respStr);
                        if (parsed != null && parsed.ContainsKey("commands"))
                        {
                            var cmds = parsed["commands"] as ArrayList;
                            if (cmds != null)
                            {
                                foreach (object cObj in cmds)
                                {
                                    var cmd = cObj as Dictionary<string, object>;
                                    if (cmd != null && cmd.ContainsKey("type") && cmd["type"].ToString() == "media" && cmd.ContainsKey("action"))
                                    {
                                        SendMediaKey(cmd["action"].ToString());
                                    }
                                }
                            }
                        }
                    }
                }
                catch { }
                finally
                {
                    isPulsing = false;
                }
            };
            pulseTimer.Start();
        }

        private static void StopAllAndExit()
        {
            isExiting = true;
            string stopCmd = Path.Combine(AppDir, "stop-bot.cmd");
            if (File.Exists(stopCmd))
            {
                try
                {
                    Process.Start(new ProcessStartInfo("cmd.exe", "/c \"" + stopCmd + "\"")
                    {
                        WorkingDirectory = AppDir,
                        UseShellExecute = false,
                        CreateNoWindow = true
                    });
                }
                catch { }
            }
            Application.Exit();
        }
    }
}
