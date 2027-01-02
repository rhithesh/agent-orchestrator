param([string]$Dir, [string]$Out)
New-Item -ItemType Directory -Force $Out | Out-Null
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
(New-Object -ComObject Shell.Application).MinimizeAll()
function Shot($name) {
  $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  $img = New-Object System.Drawing.Bitmap $b.Width, $b.Height
  [System.Drawing.Graphics]::FromImage($img).CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)
  $img.Save("$Out\$name.png")
}
cmd /c "$Dir\start-test.cmd"
$clock = [Diagnostics.Stopwatch]::StartNew()
$seen = $null
while ($clock.Elapsed.TotalSeconds -lt 150) {
  $w = Get-Process agent-orchestrator -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 }
  if ($w) { $seen = [int]$clock.Elapsed.TotalSeconds; "window after $seen s: '$($w.MainWindowTitle)'"; break }
  Start-Sleep 2
}
if ($null -eq $seen) { "no window after 150 s" }
Start-Sleep 20
Shot "app"
"--- processes"
Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -like "$Dir*" } | ForEach-Object { "$($_.ProcessId) $($_.Name) $($_.CommandLine.Substring(0, [Math]::Min(150, $_.CommandLine.Length)))" }
"--- files"
Get-ChildItem "$Dir\test-data\.ao" -Force | ForEach-Object { "$($_.Name) $($_.Length)" }
"--- normal data folder: $(Test-Path "$env:USERPROFILE\.ao")"
Get-ChildItem "$Dir\test-data\.ao" -Recurse -Force -Include *.log | Where-Object { $_.Length -gt 0 } | ForEach-Object { "--- $($_.FullName)"; Get-Content $_.FullName -Tail 40 | ForEach-Object { $_.Substring(0, [Math]::Min(300, $_.Length)) } }
"--- crashes in the event log"
Get-WinEvent -FilterHashtable @{ LogName = 'Application'; Level = 2; StartTime = (Get-Date).AddMinutes(-6) } -ErrorAction SilentlyContinue | Select-Object -First 5 | ForEach-Object { $_.Message.Substring(0, [Math]::Min(300, $_.Message.Length)) }
if ($null -eq $seen) { exit 1 }
