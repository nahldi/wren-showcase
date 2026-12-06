                                                                          
                                                                                    
                                                                                   
 
                                                                                     
                                                                                                                                   
 
                                                                                          
 
 
param(
  [Parameter(Mandatory = $true)] [string]$Line,
  [int]$Seconds = 120
)
$dir = Join-Path $env:TEMP 'claude'
$out = Join-Path $dir ("outside-run-{0}.txt" -f [guid]::NewGuid().ToString('N').Substring(0, 8))
$cmd = "cmd.exe /d /c `"$Line > `"$out`" 2>&1`""
$r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $cmd; CurrentDirectory = $env:USERPROFILE }
if ($r.ReturnValue -ne 0) { "could not start the outside run: Win32_Process Create returned $($r.ReturnValue)"; exit 1 }
$deadline = (Get-Date).AddSeconds($Seconds)
while ((Get-Date) -lt $deadline -and (Get-CimInstance Win32_Process -Filter "ProcessId=$($r.ProcessId)")) { Start-Sleep -Milliseconds 250 }
if (Get-CimInstance Win32_Process -Filter "ProcessId=$($r.ProcessId)") { "the outside run (pid $($r.ProcessId)) is still going after $Seconds s; its output so far:" }
if (Test-Path -LiteralPath $out) {
  Get-Content -LiteralPath $out
  Remove-Item -LiteralPath $out
} else { 'the outside run left no output file' }
