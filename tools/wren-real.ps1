                                                                                            
 
                                                                  
                                                                
                                                                          
                                                                                              
 
                                                                                       
                                                                                       
                                                                                    
 
 
 
 
param(
  [ValidateSet('status', 'quit', 'launch', 'install')] [string]$Action = 'status',
  [string]$Setup = '',
  [switch]$Test,
  [switch]$Outside,
  [string]$Out = ''
)

$exe = Join-Path $env:USERPROFILE 'AppData\Local\Wren\wren.exe'
$data = Join-Path $env:USERPROFILE 'AppData\Roaming\Wren'

if (-not $Outside) {
  $out = Join-Path $env:TEMP ("wren-real-{0}.txt" -f [guid]::NewGuid().ToString('N'))
  $cmd = "powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Action $Action -Outside -Out `"$out`""
  if ($Setup) { $cmd += " -Setup `"$Setup`"" }
  if ($Test) { $cmd += ' -Test' }
  $r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $cmd; CurrentDirectory = $env:USERPROFILE }
  if ($r.ReturnValue -ne 0) { "could not start the outside run: Win32_Process Create returned $($r.ReturnValue)"; exit 1 }
  $deadline = (Get-Date).AddSeconds($(if ($Action -eq 'install') { 240 } else { 60 }))
  while ((Get-Date) -lt $deadline -and (Get-CimInstance Win32_Process -Filter "ProcessId=$($r.ProcessId)")) { Start-Sleep -Milliseconds 250 }
  if (Get-CimInstance Win32_Process -Filter "ProcessId=$($r.ProcessId)") { "the outside run (pid $($r.ProcessId)) is still going; its notes so far:" }
  if (Test-Path -LiteralPath $out) { Get-Content -LiteralPath $out; Remove-Item -LiteralPath $out } else { 'the outside run wrote nothing' }
  exit 0
}

                                                                         
function Note([string]$s) { Add-Content -LiteralPath $Out -Value $s -Encoding utf8 }
function Running { @(Get-CimInstance Win32_Process -Filter "Name='wren.exe'" | Where-Object { $_.ExecutablePath -ieq $exe }) }
function QuitReal {
  $p = Running
  if (-not $p) { Note 'real Wren not running'; return }
                                             
  $q = & $exe quit 2>&1
                                                                                    
                                                                             
  for ($i = 0; $i -lt 100 -and (Running); $i++) { Start-Sleep -Milliseconds 100 }
  Note "quit: $q; still running: $([bool](Running))"
}
function Hash { if (Test-Path -LiteralPath $exe) { (Get-FileHash -Algorithm SHA256 -LiteralPath $exe).Hash } else { 'no exe' } }

try {
  switch ($Action) {
    'status' {
      Note "real exe: $exe, SHA256 $(Hash)"
      Note "running: $((Running | ForEach-Object { $_.ProcessId }) -join ', ')"
      $last = Select-String -LiteralPath (Join-Path $data 'logs\wren.log') -Pattern 'Wren build \d+' -ErrorAction SilentlyContinue | Select-Object -Last 1
      Note "last start in the real log: $($last.Line)"
      Note "test channel file: $(Test-Path -LiteralPath (Join-Path $data 'test-channel.json'))"
    }
    'quit' { QuitReal }
    'launch' {
      if (Running) { Note "already running: $((Running | ForEach-Object { $_.ProcessId }) -join ', ')"; break }
      if ($Test) { $env:WREN_TEST_CHANNEL = '1' } else { Remove-Item Env:WREN_TEST_CHANNEL -ErrorAction SilentlyContinue }
      $launchedAt = Get-Date
      Start-Process -FilePath $exe
      $ok = $false
                                                                    
                                                                                
       
      for ($i = 0; $i -lt 600 -and -not $ok; $i++) {
        Start-Sleep -Milliseconds 100
        $b = Get-Content -LiteralPath (Join-Path $data 'bridge.json') -Raw -ErrorAction SilentlyContinue | ConvertFrom-Json -ErrorAction SilentlyContinue
        if ($b -and (Running | Where-Object { $_.ProcessId -eq $b.pid })) {
          if (-not $Test) { $ok = $true }
          else {
            $t = Get-Content -LiteralPath (Join-Path $data 'test-channel.json') -Raw -ErrorAction SilentlyContinue | ConvertFrom-Json -ErrorAction SilentlyContinue
            if ($t -and $t.pid -eq $b.pid) { $ok = $true }
          }
        }
      }
      Note "launched real Wren (test channel: $([bool]$Test)): pid $((Running | ForEach-Object { $_.ProcessId }) -join ', '), up: $ok, after $([math]::Round(((Get-Date) - $launchedAt).TotalSeconds, 1)) s"
    }
    'install' {
      if (-not (Test-Path -LiteralPath $Setup)) { Note "no installer at $Setup"; break }
      QuitReal
                                                                     
      Start-Sleep -Seconds 3
      $p = Start-Process -FilePath $Setup -ArgumentList '/S' -Wait -PassThru
      Note "installer exit $($p.ExitCode)"
      Start-Sleep -Milliseconds 1500
      if (Running) { Note "relaunched by the installer; quitting it"; QuitReal }
      $sha = Hash
      $f = Get-Item -LiteralPath $exe
      Note "installed $exe, $($f.Length) bytes, written $($f.LastWriteTime), SHA256 $sha"
                                                                                               
                                                                                                  
      $lnk = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Wren.lnk'
      $sh = New-Object -ComObject WScript.Shell
      $target = if (Test-Path -LiteralPath $lnk) { $sh.CreateShortcut($lnk).TargetPath } else { '' }
      if ($target -ieq $exe) { Note "desktop shortcut ok: $lnk -> $target" } else {
        $sc = $sh.CreateShortcut($lnk); $sc.TargetPath = $exe; $sc.WorkingDirectory = Split-Path $exe -Parent; $sc.IconLocation = "$exe,0"; $sc.Description = 'Wren'; $sc.Save()
        Note "desktop shortcut was '$target'; now $lnk -> $($sh.CreateShortcut($lnk).TargetPath)"
      }
      $build = ''
      $bf = Join-Path (Split-Path $PSScriptRoot -Parent) 'src-tauri\BUILD'
      if (Test-Path -LiteralPath $bf) { $build = (Get-Content -LiteralPath $bf -TotalCount 1).Trim() }
      $when = [DateTimeOffset]::Now.ToOffset([TimeSpan]::FromHours(-5)).ToString('yyyy-MM-dd HH:mm')
      $row = @{ build = $build; sha256 = $sha; bytes = $f.Length; installed = "$when CDT"; exe = $exe } | ConvertTo-Json -Compress
      $logs = Join-Path $data 'logs'
      if (-not (Test-Path -LiteralPath $logs)) { New-Item -ItemType Directory -Path $logs | Out-Null }
      [IO.File]::AppendAllText((Join-Path $logs 'installs.jsonl'), "$row`n", (New-Object System.Text.UTF8Encoding $false))
      Note "logged build $build to $logs\installs.jsonl"
    }
  }
} catch {
  Note "failed: $($_.Exception.Message)"
}
