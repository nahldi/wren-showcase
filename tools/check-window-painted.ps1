                                                                              
 
                                                                           
                                                               
 
                                                                                       
                                                                                          
                                                                                        
                                                 
 
                                                                                           
                                                                                           
                                                                   
 
 
 
 
 
 
 
 
 
param([string]$Title = '', [string]$Save = '')

Add-Type @"
using System;using System.Text;using System.Runtime.InteropServices;
public class Paint {
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc f, IntPtr p);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowTextW(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsHungAppWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassNameW(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr dc, uint flags);
  [DllImport("user32.dll")] public static extern IntPtr GetDC(IntPtr h);
  [DllImport("user32.dll")] public static extern int ReleaseDC(IntPtr h, IntPtr dc);
  [DllImport("gdi32.dll")] public static extern IntPtr CreateCompatibleDC(IntPtr dc);
  [DllImport("gdi32.dll")] public static extern IntPtr CreateCompatibleBitmap(IntPtr dc, int w, int h);
  [DllImport("gdi32.dll")] public static extern IntPtr SelectObject(IntPtr dc, IntPtr o);
  [DllImport("gdi32.dll")] public static extern bool DeleteDC(IntPtr dc);
  [DllImport("gdi32.dll")] public static extern bool DeleteObject(IntPtr o);
  [DllImport("gdi32.dll")] public static extern int GetDIBits(IntPtr dc, IntPtr bmp, uint start, uint lines, byte[] bits, ref BH bi, uint usage);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
  [StructLayout(LayoutKind.Sequential)] public struct BH {
    public uint biSize; public int biWidth; public int biHeight; public ushort biPlanes; public ushort biBitCount;
    public uint biCompression; public uint biSizeImage; public int biXPelsPerMeter; public int biYPelsPerMeter;
    public uint biClrUsed; public uint biClrImportant;
  }
  public delegate bool EnumProc(IntPtr h, IntPtr p);
}
"@ -ErrorAction SilentlyContinue

$procs = @(Get-Process wren -ErrorAction SilentlyContinue)
if ($procs.Count -eq 0) { Write-Host 'No wren is running.'; exit 1 }
if ($procs.Count -gt 1) { Write-Host "More than one wren is running ($($procs.Count))."; exit 1 }
$target = $procs[0].Id

$script:found = @()
$cb = [Paint+EnumProc]{
  param($h, $x)
  $owner = 0
  [void][Paint]::GetWindowThreadProcessId($h, [ref]$owner)
  if ($owner -eq $target) {
    $sb = New-Object System.Text.StringBuilder 300
    [void][Paint]::GetWindowTextW($h, $sb, 300)
    $t = $sb.ToString()
    $cls = New-Object System.Text.StringBuilder 300
    [void][Paint]::GetClassNameW($h, $cls, 300)
                                                                                          
                                                                                             
                                     
    $isProxy = $cls.ToString() -eq 'WrenTaskbarButton'
    if (($t -eq 'Wren' -or $t -eq 'Wren overlay' -or $t -eq 'Ask Wren') -and [Paint]::IsWindowVisible($h) -and -not $isProxy -and -not [Paint]::IsIconic($h)) {
      if (-not $Title -or $t -eq $Title) { $script:found += [pscustomobject]@{ Title = $t; H = $h } }
    }
  }
  return $true
}
[void][Paint]::EnumWindows($cb, [IntPtr]::Zero)

if ($script:found.Count -eq 0) {
  Write-Host "No visible window of ours$(if ($Title) { " called '$Title'" }). The panel is created on demand, so that may be correct."
  exit 0
}

$fail = 0
                                                                                              
$PW_RENDERFULLCONTENT = 2

foreach ($w in $script:found) {
  $r = New-Object Paint+RECT
  [void][Paint]::GetClientRect($w.H, [ref]$r)
  $cw = $r.Right - $r.Left
  $ch = $r.Bottom - $r.Top
  $hung = [Paint]::IsHungAppWindow($w.H)
  if ($cw -lt 8 -or $ch -lt 8) {
    Write-Host "  $($w.Title): client area is ${cw}x${ch}, too small to judge"
    continue
  }

  $screen = [Paint]::GetDC([IntPtr]::Zero)
  $mem = [Paint]::CreateCompatibleDC($screen)
  $bmp = [Paint]::CreateCompatibleBitmap($screen, $cw, $ch)
  $old = [Paint]::SelectObject($mem, $bmp)
  $printed = [Paint]::PrintWindow($w.H, $mem, $PW_RENDERFULLCONTENT)
  $bi = New-Object Paint+BH
  $bi.biSize = 40; $bi.biWidth = $cw; $bi.biHeight = -$ch; $bi.biPlanes = 1; $bi.biBitCount = 32; $bi.biCompression = 0
  $bytes = New-Object byte[] ($cw * $ch * 4)
  [void][Paint]::GetDIBits($mem, $bmp, 0, $ch, $bytes, [ref]$bi, 0)
  if ($Save) {
    try {
      Add-Type -AssemblyName System.Drawing
      if (-not (Test-Path $Save)) { New-Item -ItemType Directory -Path $Save | Out-Null }
      $safe = ($w.Title -replace '[^A-Za-z0-9]', '-')
      $out = Join-Path $Save "$safe.png"
      $img = [System.Drawing.Image]::FromHbitmap($bmp)
      $img.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
      $img.Dispose()
      Write-Host "    saved $out"
    } catch { Write-Host "    could not save the image: $_" }
  }
  [void][Paint]::SelectObject($mem, $old)
  [void][Paint]::DeleteObject($bmp)
  [void][Paint]::DeleteDC($mem)
  [void][Paint]::ReleaseDC([IntPtr]::Zero, $screen)

                                                                                          
                                                                                         
                                                                                               
                                                                                          
                                                                                   
  $seen = @{}
  $step = [Math]::Max(1, [int]($cw / 64))
  $stepY = [Math]::Max(1, [int]($ch / 64))
  $sampled = 0
  for ($y = 0; $y -lt $ch; $y += $stepY) {
    for ($x = 0; $x -lt $cw; $x += $step) {
      $i = (($y * $cw) + $x) * 4
      if ($i + 2 -lt $bytes.Length) {
        $key = "$($bytes[$i]),$($bytes[$i+1]),$($bytes[$i+2])"
        if ($seen.ContainsKey($key)) { $seen[$key]++ } else { $seen[$key] = 1 }
        $sampled++
      }
    }
  }
  $colours = $seen.Keys.Count
  $top = ($seen.GetEnumerator() | Sort-Object Value -Descending | Select-Object -First 1)
  $coverage = if ($sampled -gt 0) { [math]::Round(100 * ($sampled - $top.Value) / $sampled, 1) } else { 0 }
  $painted = $printed -and $colours -gt 1
  $state = if (-not $printed) { 'PrintWindow refused' } elseif ($colours -le 1) { "one colour only ($($seen.Keys | Select-Object -First 1))" } else { "$colours distinct colours, $coverage% of the window is not its background" }
  Write-Host "  $($w.Title): ${cw}x${ch}, $state, hung=$hung -> painted=$painted"
  if ($painted -and $coverage -lt 8) {
    Write-Host "    Almost empty: content covers $coverage% of it. That is the shape of a loading card, not a page. Check it by eye before calling it painted."
  }
  if (-not $painted) {
    Write-Host "    THIS WINDOW SHOWS NOTHING. $(if ($hung) { 'It is also not responding, so its message loop is wedged.' } else { 'It is responding, so the page rendered nothing.' })"
    $fail++
  }
}

Write-Host ''
if ($fail -eq 0) { Write-Host 'Every visible window of ours has painted real content.' } else { Write-Host "$fail window(s) show nothing." }
exit $fail
