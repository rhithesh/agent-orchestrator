param([string]$Out, [int]$Ms)
Add-Type -TypeDefinition @"
using System; using System.IO; using System.Diagnostics; using System.Threading; using System.Runtime.InteropServices;
public static class Watch {
  [DllImport("user32.dll")] static extern IntPtr GetDC(IntPtr h);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("gdi32.dll")] static extern uint GetPixel(IntPtr d, int x, int y);
  static string Name(uint c) { uint r = c & 255, g = (c >> 8) & 255, b = (c >> 16) & 255;
    return g > 200 && r < 80 ? "app" : b > 200 && r < 80 ? "page" : r > 200 && g < 80 ? "cover" : "blank"; }
  public static void Run(string path, int ms) {
    SetProcessDPIAware(); IntPtr dc = GetDC(IntPtr.Zero); string last = ""; var clock = Stopwatch.StartNew();
    using (var w = new StreamWriter(path)) { while (clock.ElapsedMilliseconds < ms) {
      string now = Name(GetPixel(dc, 300, 350)) + " " + Name(GetPixel(dc, 700, 350));
      if (now != last) { w.WriteLine((long)(DateTime.UtcNow - new DateTime(1970,1,1)).TotalMilliseconds + " screen " + now); w.Flush(); last = now; }
      Thread.Sleep(2); } } } }
"@
[Watch]::Run($Out, $Ms)
