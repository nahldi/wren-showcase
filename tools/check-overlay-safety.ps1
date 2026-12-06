                                                                           
                                                                                      
                                                                 
 
                                                                           
 
                                                                                     
                                                                                        
                                                  
 
                                                                                         
                                                                                         
                                                    
 
                                                                                       
                                                                               
 
                                                                                          
                                                                                            
 
 
 
 
 
 
 
 
 
 
Add-Type @"
using System;using System.Text;using System.Runtime.InteropServices;
public class OverlayCheck {
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT p);
  [DllImport("user32.dll")] public static extern int GetWindowLongW(IntPtr h, int i);
  [DllImport("user32.dll")] public static extern bool GetWindowDisplayAffinity(IntPtr h, out uint a);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc f, IntPtr p);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowTextW(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassNameW(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern int GetSystemMetrics(int i);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X; public int Y; }
  public delegate bool EnumProc(IntPtr h, IntPtr p);
}
"@ -ErrorAction SilentlyContinue

$procs = @(Get-Process wren -ErrorAction SilentlyContinue)
if ($procs.Count -eq 0) { Write-Host 'No wren is running. Start it and run this again.'; exit 1 }
if ($procs.Count -gt 1) { Write-Host "More than one wren is running ($($procs.Count)). Check one."; exit 1 }
$target = $procs[0].Id

$script:found = @{}
$cb = [OverlayCheck+EnumProc]{
  param($h, $x)
  $owner = 0
  [void][OverlayCheck]::GetWindowThreadProcessId($h, [ref]$owner)
  if ($owner -eq $target) {
    $sb = New-Object System.Text.StringBuilder 300
    [void][OverlayCheck]::GetWindowTextW($h, $sb, 300)
    $t = $sb.ToString()
    $cn = New-Object System.Text.StringBuilder 300
    [void][OverlayCheck]::GetClassNameW($h, $cn, 300)
                                                                                               
                                                                                            
    if ($cn.ToString() -ne 'WrenTaskbarButton' -and ($t -eq 'Wren overlay' -or $t -eq 'Wren' -or $t -eq 'Ask Wren')) { $script:found[$t] = $h }
  }
  return $true
}
[void][OverlayCheck]::EnumWindows($cb, [IntPtr]::Zero)

$overlay = $script:found['Wren overlay']
if (-not $overlay) { Write-Host 'The overlay window was not found, so there is nothing to check.'; exit 1 }

$fail = 0

Write-Host 'Capture affinity, which must be 0 on every window so the operator can screenshot Wren:'
foreach ($name in 'Wren overlay', 'Ask Wren', 'Wren') {
  $h = $script:found[$name]
  if (-not $h) { Write-Host "  $name : not created (the panel is created on demand)"; continue }
  $a = 0
  [void][OverlayCheck]::GetWindowDisplayAffinity($h, [ref]$a)
  if ($a -eq 0) {
    Write-Host "  $name = 0, capturable"
  } else {
    Write-Host "  $name = $a, HIDDEN from every capture on this machine"
    $fail++
  }
}

                                                                                             
function ClickThrough { (([OverlayCheck]::GetWindowLongW($overlay, -20)) -band 0x20) -ne 0 }

                                                                                          
                                                                                                
                                                                                            
                                       
$rect = New-Object OverlayCheck+RECT
[void][OverlayCheck]::GetWindowRect($overlay, [ref]$rect)
$cx = [int](($rect.Left + $rect.Right) / 2)
$cy = [int](($rect.Top + $rect.Bottom) / 2)
Write-Host ''
Write-Host "Overlay window: $($rect.Left),$($rect.Top) to $($rect.Right),$($rect.Bottom)"
$origin = New-Object OverlayCheck+POINT
[void][OverlayCheck]::GetCursorPos([ref]$origin)

Write-Host 'Click-through, which must never cover the screen:'
try {
                                                                                   
  [void][OverlayCheck]::SetCursorPos($rect.Left + 200, $cy)
  Start-Sleep -Milliseconds 1200
  $restPasses = ClickThrough
  Write-Host "  at rest, away from the notch: click passes through = $restPasses"
  if (-not $restPasses) { Write-Host '    THE OVERLAY IS SWALLOWING CLICKS AT REST'; $fail++ }

                                                                                              
                                                                                             
                                                                                             
                                                    
   
                                                                                            
                                                                               
  for ($i = 0; $i -lt 12; $i++) {
    [void][OverlayCheck]::SetCursorPos($cx + ($i % 3), $rect.Top + 3 + ($i % 2))
    Start-Sleep -Milliseconds 80
  }
  $openNearby = -not (ClickThrough)
  Write-Host "  notch hovered, pointer on it: overlay takes the mouse = $openNearby"

  [void][OverlayCheck]::SetCursorPos($rect.Left + 200, $cy)
  Start-Sleep -Milliseconds 900
  $openFar = ClickThrough
  Write-Host "  after that, away from the notch: click passes through = $openFar"
  if (-not $openFar) { Write-Host '    THE OVERLAY IS SWALLOWING CLICKS AWAY FROM ITS REGION'; $fail++ }
} finally {
  [void][OverlayCheck]::SetCursorPos($origin.X, $origin.Y)
}

Write-Host ''
if ($fail -eq 0) { Write-Host 'Both properties hold.' } else { Write-Host "$fail check(s) failed." }
exit $fail
