                                                                           
 
                                                                                      
                                                                                        
                                               
 
                                                                                        
                                                                                              
                                                                                              
 
                                                                   
                                                                       
                            
 
                                                                                       
                                                                                        
 
 
 
 
 
param(
  [string]$Exe = "$PSScriptRoot\..\src-tauri\target\release\wren.exe",
  [int]$Settle = 45,
  [int]$Window = 120,
  [switch]$Start,
  [switch]$Autostart,
  [switch]$TreeOnly
)
$ErrorActionPreference = 'Stop'

                                                                                         
                                                                                     
 
                                                                                             
                                                                                          
                                                                                             
                                                                                            
                                                                        
function Snapshot($rootPid) {
  $all = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId, Name, CommandLine, CreationDate
  $startOf = @{}
  foreach ($c in $all) { $startOf[[int]$c.ProcessId] = $c.CreationDate }
  $mine = @($rootPid); $frontier = @($rootPid)
  while ($frontier.Count -gt 0) {
    $next = @()
    foreach ($p in $frontier) {
      foreach ($c in $all) {
        if ($c.ParentProcessId -ne $p -or $mine -contains $c.ProcessId) { continue }
        $parentStart = $startOf[[int]$p]
        $childStart = $c.CreationDate
                                                                             
        if ($parentStart -and $childStart -and $childStart -lt $parentStart) { continue }
        $mine += $c.ProcessId; $next += $c.ProcessId
      }
    }
    $frontier = $next
  }
  $perf = Get-CimInstance Win32_PerfRawData_PerfProc_Process | Select-Object IDProcess, WorkingSetPrivate
  $rows = foreach ($id in $mine) {
    $pr = Get-Process -Id $id -ErrorAction SilentlyContinue
    if (-not $pr) { continue }
    $pf = $perf | Where-Object IDProcess -eq $id | Select-Object -First 1
    $cmd = ($all | Where-Object ProcessId -eq $id).CommandLine
    $kind = 'core'
    if ($cmd -match '--type=([a-z-]+)') { $kind = $Matches[1] }
    if ($cmd -match '--utility-sub-type=([A-Za-z.]+)') { $kind = "utility:$($Matches[1])" }
    [pscustomobject]@{
      Id = $id; Name = $pr.ProcessName; Kind = $kind
      PrivWSmb = if ($pf) { [math]::Round($pf.WorkingSetPrivate / 1MB, 1) } else { 0 }
      Threads = $pr.Threads.Count
      CpuSec = $pr.TotalProcessorTime.TotalSeconds
    }
  }
  , @($rows)
}

                                                                                        
                                                                                        
                                                                                            
                                       
 
 
function Witness() {
  $data = Join-Path $env:APPDATA 'Wren'
  $items = Get-ChildItem -LiteralPath $data -Recurse -File -Force -ErrorAction SilentlyContinue |
    Where-Object { -not $_.Attributes.ToString().Contains('ReparsePoint') }
  ($items | Sort-Object FullName | ForEach-Object { "$($_.FullName)|$($_.LastWriteTimeUtc.Ticks)|$($_.Length)" }) -join "`n"
}

                                                                                            
                                                                              
function PrintTree($rootPid) {
  $all = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId, Name, CommandLine, CreationDate
  $startOf = @{}
  foreach ($c in $all) { $startOf[[int]$c.ProcessId] = $c.CreationDate }
  $perf = Get-CimInstance Win32_PerfRawData_PerfProc_Process | Select-Object IDProcess, WorkingSetPrivate
  $lines = New-Object System.Collections.Generic.List[string]
  $walk = {
    param($id, $depth)
    $me = $all | Where-Object ProcessId -eq $id | Select-Object -First 1
    if (-not $me) { return }
    $pf = $perf | Where-Object IDProcess -eq $id | Select-Object -First 1
    $mb = if ($pf) { [math]::Round($pf.WorkingSetPrivate / 1MB, 1) } else { 0 }
    $kind = ''
    if ($me.CommandLine -match '--type=([a-z-]+)') { $kind = " [$($Matches[1])]" }
    if ($me.CommandLine -match '--utility-sub-type=([A-Za-z.]+)') { $kind = " [$($Matches[1])]" }
    $lines.Add(("{0}{1} ({2}){3}  {4} MB private working set" -f ('  ' * $depth), $me.Name, $id, $kind, $mb))
    foreach ($c in $all) {
      if ($c.ParentProcessId -ne $id -or $c.ProcessId -eq $id) { continue }
      $ps = $startOf[[int]$id]; $cs = $c.CreationDate
      if ($ps -and $cs -and $cs -lt $ps) {
        $lines.Add(("{0}  (not ours: {1} ({2}) started before this parent, so the id was recycled)" -f ('  ' * $depth), $c.Name, $c.ProcessId))
        continue
      }
      & $walk $c.ProcessId ($depth + 1)
    }
  }
  & $walk $rootPid 0
  $lines -join "`n"
}

if ($TreeOnly) {
  $one = @(Get-Process wren -ErrorAction SilentlyContinue)
  if ($one.Count -eq 0) { Write-Host 'No wren is running.'; exit 1 }
  if ($one.Count -gt 1) { Write-Host "More than one wren is running ($($one.Count))."; exit 1 }
  $up = [math]::Round(((Get-Date) - $one[0].StartTime).TotalSeconds)
  Write-Host "Wren tree, app up $up seconds, exe $($one[0].Path):"
  Write-Host (PrintTree $one[0].Id)
  exit 0
}

                                                   
 
                                                                                      
                                                                                                
                                                                                              
                                                                                               
                                                                                               
                                                                                            
                                                                          
if ($Start) {
                                                                                               
  $running = @(Get-Process wren -ErrorAction SilentlyContinue)
  if ($running.Count -gt 0) {
    Write-Host "Asking the running instance (pid $($running[0].Id)) to quit."
    try { & $Exe quit | Out-Null } catch {}
    $waited = 0
    while ((Get-Process wren -ErrorAction SilentlyContinue) -and $waited -lt 15) {
      Start-Sleep -Seconds 1
      $waited++
    }
    $left = @(Get-Process wren -ErrorAction SilentlyContinue)
    if ($left.Count -gt 0) {
                                                                                              
                                                                                              
                            
      Write-Host "Wren is still running after being asked to quit $waited seconds ago (pid $($left[0].Id)). That is worth looking at, so this measurement stops rather than killing it. Quit it yourself and run this again."
      exit 1
    }
  }
                                                                                            
                                                                                              
                                                                                              
                                                              
  $started = if ($Autostart) {
    Start-Process -FilePath $Exe -ArgumentList '--autostart' -PassThru
  } else {
    Start-Process -FilePath $Exe -PassThru
  }
  Start-Sleep -Seconds 3
  if (-not (Get-Process -Id $started.Id -ErrorAction SilentlyContinue)) {
    Write-Host "Started $Exe but it is not running, so there is nothing to measure."
    exit 1
  }
  Write-Host "Measuring the instance this script started, pid $($started.Id)."
}

$procs = @(Get-Process wren -ErrorAction SilentlyContinue)
if ($procs.Count -eq 0) { Write-Host 'No wren is running. Start one, or pass -Start.'; exit 1 }
if ($procs.Count -gt 1) { Write-Host "More than one wren is running ($($procs.Count)). Measure one."; exit 1 }
$root = $procs[0].Id
$started = $procs[0].StartTime

Write-Host "Settling for $Settle s so the counters and WebView2 are past startup."
Start-Sleep -Seconds $Settle

$wa = Witness
$a = Snapshot $root
$t0 = Get-Date
Start-Sleep -Seconds $Window
$b = Snapshot $root
$wb = Witness
$t1 = Get-Date
$elapsed = ($t1 - $t0).TotalSeconds

$now = @(Get-Process wren -ErrorAction SilentlyContinue)
if ($now.Count -ne 1 -or $now[0].Id -ne $root -or $now[0].StartTime -ne $started) {
  Write-Host 'The app restarted during the window, so this is not an idle measurement. Run it again on a quiet machine.'
  exit 1
}

                                                                                               
                                                                                             
                                                                                         
$expected = @('wren', 'msedgewebview2', 'conhost')
$busy = @($b | Where-Object { $expected -notcontains $_.Name })
if ($busy.Count -gt 0) {
  Write-Host "Not idle: the app is running $(($busy | ForEach-Object { $_.Name }) -join ', '). Wait for it to finish and measure again."
  exit 1
}
if ($wa -ne $wb) {
  $before = @{}
  foreach ($l in ($wa -split "`n")) { if ($l) { $before[($l -split '\|')[0]] = $l } }
  $changed = @()
  foreach ($l in ($wb -split "`n")) {
    if (-not $l) { continue }
    $name = ($l -split '\|')[0]
    if ($before[$name] -ne $l) { $changed += (Split-Path $name -Leaf) }
  }
  if ($changed.Count -eq 0) { $changed = @('one of its files') }
  Write-Host "Not idle: the app wrote $(($changed | Select-Object -Unique) -join ', ') during the window, so something was using it. Measure again when it is left alone."
  exit 1
}
$audio = @($b | Where-Object { $_.Kind -like '*AudioService*' })
if ($audio.Count -gt 0) {
  Write-Host 'Not idle: the audio service is up, so something was speaking. Measure again once it is quiet.'
  exit 1
}

$join = foreach ($row in $b) {
  $old = $a | Where-Object Id -eq $row.Id | Select-Object -First 1
  $d = if ($old) { [math]::Round($row.CpuSec - $old.CpuSec, 3) } else { [math]::Round($row.CpuSec, 3) }
  $row | Select-Object Id, Name, Kind, PrivWSmb, Threads, @{ n = 'CpuSecInWindow'; e = { $d } }
}
$join | Sort-Object PrivWSmb -Descending | Format-Table -AutoSize | Out-String -Width 150 | Write-Host

$cpuDelta = (($b | Measure-Object CpuSec -Sum).Sum) - (($a | Measure-Object CpuSec -Sum).Sum)
$oneCore = [math]::Round($cpuDelta / $elapsed * 100, 3)

                                                                                           
                                                                                        
                                                                                 
 
                                                                                        
                                                              
 
 
 
 
 
 
 
$BUSY_PERCENT = 5
if ($oneCore -gt $BUSY_PERCENT) {
  $worst = $join | Sort-Object CpuSecInWindow -Descending | Select-Object -First 1
  Write-Host "Not idle: the app used $oneCore percent of one core during the window, and a resting figure here is under 1. The busiest part was $($worst.Name) $($worst.Kind) at $($worst.CpuSecInWindow) CPU-seconds and $($worst.PrivWSmb) MB. Measure again when it is left alone."
  exit 1
}

[pscustomobject]@{
  PrivateWorkingSetMB = [math]::Round((($b | Measure-Object PrivWSmb -Sum).Sum), 1)
  Processes           = $b.Count
  Threads             = ($b | Measure-Object Threads -Sum).Sum
  CpuPercentOneCore   = $oneCore
  CpuPercentSystem    = [math]::Round($oneCore / [Environment]::ProcessorCount, 4)
  WindowSeconds       = [math]::Round($elapsed, 1)
  SettleSeconds       = $Settle
  Exe                 = (Get-Process -Id $root).Path
  UptimeSeconds       = [math]::Round(((Get-Date) - $started).TotalSeconds)
} | Format-List
