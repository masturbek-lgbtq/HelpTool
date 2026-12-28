using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Net.Http;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using Windows.Media.Control;
using Windows.Storage.Streams;

namespace HelpToolTracker
{
    internal static class Program
    {
        private const string BaseUrl = "http://127.0.0.1:3847";
        private static readonly HttpClient Http = new HttpClient { Timeout = TimeSpan.FromSeconds(4) };
        private static readonly JavaScriptSerializer Json = new JavaScriptSerializer { MaxJsonLength = 8 * 1024 * 1024 };

        private static readonly Dictionary<string, string> CoverCache = new Dictionary<string, string>();
        private static readonly Dictionary<string, string> AccentCache = new Dictionary<string, string>();

        [StructLayout(LayoutKind.Sequential)]
        private struct LASTINPUTINFO
        {
            public uint cbSize;
            public uint dwTime;
        }

        [DllImport("user32.dll")]
        private static extern IntPtr GetForegroundWindow();

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

        [DllImport("user32.dll")]
        private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

        [DllImport("user32.dll")]
        private static extern bool GetLastInputInfo(ref LASTINPUTINFO plii);

        [DllImport("kernel32.dll")]
        private static extern uint GetTickCount();

        private static int GetIdleSeconds()
        {
            var info = new LASTINPUTINFO { cbSize = (uint)Marshal.SizeOf(typeof(LASTINPUTINFO)) };
            if (!GetLastInputInfo(ref info)) return 0;
            uint diff = unchecked(GetTickCount() - info.dwTime);
            return (int)(diff / 1000u);
        }

        private static void GetForegroundInfo(out string procName, out string title)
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
                    using (var p = Process.GetProcessById((int)pid))
                    {
                        procName = p.ProcessName ?? "";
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
                    try { tcs.TrySetResult(info.GetResults()); }
                    catch (Exception ex) { tcs.TrySetException(ex); }
                }
                else
                {
                    tcs.TrySetResult(default(T));
                }
            };
            return tcs.Task;
        }

        private static string HumanAppName(string rawApp)
        {
            string low = (rawApp ?? "").ToLowerInvariant();
            if (low.Contains("spotify")) return "Spotify";
            if (low.Contains("yandex")) return "Яндекс Музыка";
            if (low.Contains("apple") && low.Contains("music")) return "Apple Music";
            if (low.Contains("chrome")) return "Chrome";
            if (low.Contains("msedge") || low.Contains("edge")) return "Edge";
            if (low.Contains("firefox") || low.Contains("zen")) return "Firefox";
            if (low.Contains("opera")) return "Opera";
            if (low.Contains("brave")) return "Brave";
            if (low.Contains("vlc")) return "VLC";
            if (low.Contains("aimp")) return "AIMP";
            if (low.Contains("foobar")) return "foobar2000";
            string baseName = Path.GetFileNameWithoutExtension(rawApp ?? "");
            if (string.IsNullOrEmpty(baseName) || Regex.IsMatch(baseName, @"^[0-9a-fA-F]{10,}$") || baseName.Contains("!"))
            {
                return "Браузер";
            }
            return baseName;
        }

        private static string ComputeAtmosphericAccent(Bitmap bmp)
        {
            double bestScore = -1;
            int bestR = 76, bestG = 86, bestB = 51;
            long sumR = 0, sumG = 0, sumB = 0, cnt = 0;

            for (int y = 0; y < bmp.Height; y += 2)
            {
                for (int x = 0; x < bmp.Width; x += 2)
                {
                    var c = bmp.GetPixel(x, y);
                    int max = Math.Max(c.R, Math.Max(c.G, c.B));
                    int min = Math.Min(c.R, Math.Min(c.G, c.B));
                    if (max < 28 || min > 235) continue;
                    sumR += c.R; sumG += c.G; sumB += c.B; cnt++;
                    double sat = max > 0 ? (double)(max - min) / max : 0;
                    double lum = (max + min) / 510.0;
                    double score = sat * 1.6 + (1.0 - Math.Abs(lum - 0.45));
                    if (score > bestScore && sat > 0.18)
                    {
                        bestScore = score;
                        bestR = c.R; bestG = c.G; bestB = c.B;
                    }
                }
            }

            int r, g, b;
            if (bestScore > 0) { r = bestR; g = bestG; b = bestB; }
            else if (cnt > 0) { r = (int)(sumR / cnt); g = (int)(sumG / cnt); b = (int)(sumB / cnt); }
            else return "#4c5633";

            r = Math.Max(42, Math.Min(138, (int)(r * 0.56 + 24)));
            g = Math.Max(42, Math.Min(138, (int)(g * 0.56 + 24)));
            b = Math.Max(42, Math.Min(138, (int)(b * 0.56 + 24)));
            return string.Format("#{0:x2}{1:x2}{2:x2}", r, g, b);
        }

        private static async Task<Dictionary<string, object>> ReadSessionInfoAsync(GlobalSystemMediaTransportControlsSession session)
        {
            var res = new Dictionary<string, object>
            {
                { "title", "" },
                { "artist", "" },
                { "app", "" },
                { "is_spotify", false },
                { "status", "Stopped" }
            };
            if (session == null) return res;
            try
            {
                var pb = session.GetPlaybackInfo();
                string st = "Stopped";
                if (pb != null)
                {
                    if (pb.PlaybackStatus == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing) st = "Playing";
                    else if (pb.PlaybackStatus == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Paused) st = "Paused";
                }
                var props = await AwaitWinRt(session.TryGetMediaPropertiesAsync());
                string title = props != null ? (props.Title ?? "").Trim() : "";
                string artist = props != null ? (props.Artist ?? "").Trim() : "";
                string rawApp = session.SourceAppUserModelId ?? "";
                bool isSpot = rawApp.ToLowerInvariant().Contains("spotify");

                res["title"] = title;
                res["artist"] = artist;
                res["app"] = HumanAppName(rawApp);
                res["is_spotify"] = isSpot;
                res["status"] = st;

                if (!string.IsNullOrEmpty(title))
                {
                    string sig = title + "::" + artist;
                    if (!CoverCache.ContainsKey(sig))
                    {
                        string cover = "";
                        string accent = "#4c5633";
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
                                    using (var thumb = new Bitmap(72, 72))
                                    {
                                        using (var g = Graphics.FromImage(thumb))
                                        {
                                            g.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
                                            g.DrawImage(img, 0, 0, 72, 72);
                                        }
                                        accent = ComputeAtmosphericAccent(thumb);
                                        using (var ms = new MemoryStream())
                                        {
                                            thumb.Save(ms, ImageFormat.Jpeg);
                                            cover = "data:image/jpeg;base64," + Convert.ToBase64String(ms.ToArray());
                                        }
                                    }
                                }
                            }
                        }
                        catch { }
                        if (CoverCache.Count > 24) { CoverCache.Clear(); AccentCache.Clear(); }
                        CoverCache[sig] = cover;
                        AccentCache[sig] = accent;
                    }
                    res["cover_data"] = CoverCache[sig];
                    res["accent_hex"] = AccentCache[sig];
                }
            }
            catch { }
            return res;
        }

        private static async Task<Tuple<Dictionary<string, object>, Dictionary<string, object>>> ReadAllMediaAsync()
        {
            Dictionary<string, object> bestAny = null;
            Dictionary<string, object> spotifySession = null;

            try
            {
                var mgr = await AwaitWinRt(GlobalSystemMediaTransportControlsSessionManager.RequestAsync());
                if (mgr != null)
                {
                    var sessions = mgr.GetSessions();
                    GlobalSystemMediaTransportControlsSession spotS = null;
                    GlobalSystemMediaTransportControlsSession anyPlay = null;

                    if (sessions != null)
                    {
                        foreach (var s in sessions)
                        {
                            if (s == null) continue;
                            string app = (s.SourceAppUserModelId ?? "").ToLowerInvariant();
                            var pb = s.GetPlaybackInfo();
                            bool playing = pb != null && pb.PlaybackStatus == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing;
                            if (app.Contains("spotify"))
                            {
                                if (spotS == null || playing) spotS = s;
                            }
                            if (playing && anyPlay == null) anyPlay = s;
                        }
                    }

                    if (spotS != null) spotifySession = await ReadSessionInfoAsync(spotS);
                    var chosenAny = (spotS != null && spotifySession != null && Convert.ToString(spotifySession["status"]) == "Playing")
                        ? spotS
                        : (anyPlay ?? spotS ?? mgr.GetCurrentSession());
                    if (chosenAny != null)
                    {
                        bestAny = chosenAny == spotS ? spotifySession : await ReadSessionInfoAsync(chosenAny);
                    }
                }
            }
            catch { }

            return Tuple.Create(bestAny, spotifySession);
        }

        private static async Task ExecuteMediaCommandAsync(string action, bool preferSpotify)
        {
            try
            {
                var mgr = await AwaitWinRt(GlobalSystemMediaTransportControlsSessionManager.RequestAsync());
                if (mgr == null) return;
                GlobalSystemMediaTransportControlsSession target = null;
                var sessions = mgr.GetSessions();
                if (sessions != null)
                {
                    foreach (var s in sessions)
                    {
                        if (s == null) continue;
                        string app = (s.SourceAppUserModelId ?? "").ToLowerInvariant();
                        if (app.Contains("spotify")) { target = s; break; }
                    }
                }
                if (target == null && !preferSpotify) target = mgr.GetCurrentSession();
                if (target == null) target = mgr.GetCurrentSession();
                if (target == null) return;

                if (action == "playpause") await AwaitWinRt(target.TryTogglePlayPauseAsync());
                else if (action == "next") await AwaitWinRt(target.TrySkipNextAsync());
                else if (action == "prev") await AwaitWinRt(target.TrySkipPreviousAsync());
            }
            catch { }
        }

        static void Main()
        {
            bool createdNew;
            using (var mutex = new Mutex(true, "Global\\HelpToolWinTrackerMutexV4", out createdNew))
            {
                if (!createdNew) return;
                RunLoopAsync().GetAwaiter().GetResult();
            }
        }

        private static async Task RunLoopAsync()
        {
            int tick = 0;
            bool spotifyOnly = true;
            while (true)
            {
                try
                {
                    tick++;
                    var mediaTuple = await ReadAllMediaAsync();
                    var payload = new Dictionary<string, object>();
                    if (mediaTuple.Item1 != null) payload["media"] = mediaTuple.Item1;
                    if (mediaTuple.Item2 != null) payload["spotify"] = mediaTuple.Item2;

                    if (tick % 2 == 1)
                    {
                        int idleSec = GetIdleSeconds();
                        bool isAfk = idleSec >= 300;
                        string appName, winTitle;
                        GetForegroundInfo(out appName, out winTitle);
                        payload["app_name"] = appName;
                        payload["window_title"] = winTitle;
                        payload["is_afk"] = isAfk;
                        payload["idle_sec"] = idleSec;
                        payload["duration_sec"] = 5;
                    }

                    string body = Json.Serialize(payload);
                    using (var content = new StringContent(body, Encoding.UTF8, "application/json"))
                    {
                        var resp = await Http.PostAsync(BaseUrl + "/api/system/pulse", content);
                        if (resp.IsSuccessStatusCode)
                        {
                            string txt = await resp.Content.ReadAsStringAsync();
                            var parsed = Json.Deserialize<Dictionary<string, object>>(txt);
                            if (parsed != null)
                            {
                                if (parsed.ContainsKey("spotify_only"))
                                    spotifyOnly = Convert.ToBoolean(parsed["spotify_only"]);
                                if (parsed.ContainsKey("commands"))
                                {
                                    var cmds = parsed["commands"] as System.Collections.ArrayList;
                                    if (cmds != null)
                                    {
                                        foreach (var c in cmds)
                                        {
                                            var d = c as Dictionary<string, object>;
                                            if (d != null && d.ContainsKey("action"))
                                                await ExecuteMediaCommandAsync(Convert.ToString(d["action"]), spotifyOnly);
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
                catch { }
                await Task.Delay(2500);
            }
        }
    }
}
