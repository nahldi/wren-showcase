param(
  [Parameter(Mandatory = $true)][string]$Dir,
  [string]$Out = '',
  [int]$Columns = 6,
  [int]$Width = 360,
  [string]$Crop = '',
  [int]$Max = 60
)
                                                                
                                                                                       
                                                                                           
                                                                                            
                                                    
 
                                                       
                                                         
Add-Type -AssemblyName System.Drawing
$frames = @(Get-ChildItem -LiteralPath $Dir -File | Where-Object { $_.Name -match '^f\d{4}-(\d+)\.(jpg|png)$' } | Sort-Object Name)
if (-not $frames.Count) { "no frames named f0000-000000.jpg in $Dir"; exit 1 }
$all = $frames.Count
if ($all -gt $Max) {
  $step = ($all - 1) / ($Max - 1)
  $frames = @(0..($Max - 1) | ForEach-Object { $frames[[int][Math]::Round($_ * $step)] })
}
if (-not $Out) { $Out = Join-Path $Dir 'contact.jpg' }
$cut = $null
if ($Crop) {
  $p = $Crop.Split(',') | ForEach-Object { [int]$_ }
  if ($p.Count -ne 4 -or $p[2] -le 0 -or $p[3] -le 0) { "-Crop takes x,y,w,h"; exit 1 }
  $cut = New-Object System.Drawing.Rectangle($p[0], $p[1], $p[2], $p[3])
}
$first = [System.Drawing.Image]::FromFile($frames[0].FullName)
try {
  $srcW = if ($cut) { $cut.Width } else { $first.Width }
  $srcH = if ($cut) { $cut.Height } else { $first.Height }
} finally { $first.Dispose() }
$thumbH = [int][Math]::Round($srcH * $Width / $srcW)
$label = 18
$rows = [int][Math]::Ceiling($frames.Count / $Columns)
$sheet = New-Object System.Drawing.Bitmap(($Columns * ($Width + 4) + 4), ($rows * ($thumbH + $label + 4) + 4))
$g = [System.Drawing.Graphics]::FromImage($sheet)
$font = New-Object System.Drawing.Font('Segoe UI', 9)
$ink = [System.Drawing.Brushes]::White
try {
  $g.Clear([System.Drawing.Color]::FromArgb(24, 24, 24))
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  for ($i = 0; $i -lt $frames.Count; $i++) {
    $f = $frames[$i]
    $x = 4 + ($i % $Columns) * ($Width + 4)
    $y = 4 + [Math]::Floor($i / $Columns) * ($thumbH + $label + 4)
    $img = [System.Drawing.Image]::FromFile($f.FullName)
    try {
      $src = if ($cut) { $cut } else { New-Object System.Drawing.Rectangle(0, 0, $img.Width, $img.Height) }
      $g.DrawImage($img, (New-Object System.Drawing.Rectangle($x, ($y + $label), $Width, $thumbH)), $src, [System.Drawing.GraphicsUnit]::Pixel)
    } finally { $img.Dispose() }
    $ms = [int]([regex]::Match($f.Name, '^f\d{4}-(\d+)').Groups[1].Value)
    $g.DrawString(('{0:N2} s' -f ($ms / 1000)), $font, $ink, $x, $y)
  }
  $codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
  $q = New-Object System.Drawing.Imaging.EncoderParameters(1)
  $q.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]85)
  $sheet.Save($Out, $codec, $q)
} finally {
  $font.Dispose(); $g.Dispose(); $sheet.Dispose()
}
"contact sheet $Out`: $($frames.Count) of $all frames, $Columns a row, $Width px wide each"
