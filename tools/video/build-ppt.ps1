# Builds the presentation deck with PowerPoint (COM). ASCII-only source; Korean text comes from ppt-text.json (UTF-8).
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)   # project root (two levels up from tools\video)
$DT = Get-Content -Raw -Encoding UTF8 (Join-Path $PSScriptRoot 'ppt-text.json') | ConvertFrom-Json
$FNT = $DT.font
$outDir = Join-Path $root 'docs'; $outDir = Join-Path $outDir ([string][char]0xBC1C + [char]0xD45C + [char]0xC790 + [char]0xB8CC)  # docs\<balpyo jaryo>
New-Item -ItemType Directory -Force $outDir | Out-Null
$outFile = Join-Path $outDir 'present.pptx'
$qr = Join-Path $root 'docs\qr-poster.png'
$cap = Get-ChildItem (Join-Path $root 'docs') -Directory | ? { Test-Path (Join-Path $_.FullName '02_*.jpg') } | Select -First 1
$video = Join-Path $PSScriptRoot 'build\demo_ppt.mp4'

function RGB($h) { $r=[Convert]::ToInt32($h.Substring(0,2),16); $g=[Convert]::ToInt32($h.Substring(2,2),16); $b=[Convert]::ToInt32($h.Substring(4,2),16); return $r + 256*$g + 65536*$b }
$DARK = RGB '2F5D44'; $INK = RGB '1F3A2B'; $MINT = RGB 'E8F4EC'; $WHITE = RGB 'FFFFFF'; $ORANGE = RGB 'F2994A'; $SOFT = RGB 'D6EBDD'; $MUTE = RGB '5C7A68'; $SKY = RGB 'DFF1F7'

$app = New-Object -ComObject PowerPoint.Application
$pres = $app.Presentations.Add(0)   # no window
$pres.PageSetup.SlideWidth = 960; $pres.PageSetup.SlideHeight = 540
$blank = $pres.SlideMaster.CustomLayouts.Item(7)

function NewSlide($bg, $notes) {
  $s = $pres.Slides.AddSlide($pres.Slides.Count + 1, $blank)
  $s.FollowMasterBackground = 0; $s.Background.Fill.Solid(); $s.Background.Fill.ForeColor.RGB = $bg
  $s.NotesPage.Shapes.Placeholders.Item(2).TextFrame.TextRange.Text = $notes
  return $s
}
function Txt($s, $text, $l, $t, $w, $h, $size, $color, $bold = $false, $align = 1, $name = '') {
  $b = $s.Shapes.AddTextbox(1, $l, $t, $w, $h)
  $tf = $b.TextFrame; $tf.WordWrap = -1; $tf.AutoSize = 0
  $tf.MarginLeft = 0; $tf.MarginRight = 0; $tf.MarginTop = 0; $tf.MarginBottom = 0
  $r = $tf.TextRange; $r.Text = $text; $r.Font.Name = $FNT; $r.Font.Size = $size; $r.Font.Color.RGB = $color; $r.Font.Bold = [int]$bold * -1
  $r.ParagraphFormat.Alignment = $align; $tf.VerticalAnchor = 3
  $b.Height = [single]$h
  if ($name) { $b.Name = $name }
  return $b
}
function Box($s, $l, $t, $w, $h, $fill, $round = $true, $line = $null) {
  $shp = $s.Shapes.AddShape($(if ($round) { 5 } else { 1 }), $l, $t, $w, $h)
  $shp.Fill.ForeColor.RGB = $fill; if ($line -eq $null) { $shp.Line.Visible = 0 } else { $shp.Line.ForeColor.RGB = $line; $shp.Line.Weight = 1.25 }
  if ($round) { $shp.Adjustments.Item(1) = 0.12 }
  return $shp
}
function Pill($s, $text, $l, $t, $w, $fill, $color) {
  $p = Box $s $l $t $w 34 $fill; $p.Adjustments.Item(1) = 0.5
  $r = $p.TextFrame.TextRange; $r.Text = $text; $r.Font.Name = $FNT; $r.Font.Size = 16; $r.Font.Bold = -1; $r.Font.Color.RGB = $color
  return $p
}
function Title($s, $tag, $title) { Pill $s $tag 48 34 ($tag.Length * 14 + 40) $ORANGE $WHITE | Out-Null; Txt $s $title 48 82 864 64 40 $INK $true 1 'title' | Out-Null }

# ---------- cover ----------
$s = NewSlide $DARK $DT.cover.notes
Txt $s $DT.cover.t1 60 130 560 80 56 $WHITE $true | Out-Null
Txt $s $DT.cover.t2 60 215 560 70 46 (RGB 'F6D58E') $true | Out-Null
Txt $s $DT.cover.t3 60 330 560 40 22 $SOFT | Out-Null
$bx = Box $s 650 110 260 290 $WHITE
if (Test-Path $qr) { $pic = $s.Shapes.AddPicture($qr, 0, -1, 668, 128, 224, 224); $pic.LockAspectRatio = -1 }
Txt $s ([string][char]0xD83D + [char]0xDCF1 + ' QR') 650 362 260 30 18 $INK $true 2 | Out-Null

# ---------- 1 problem ----------
$s = NewSlide $MINT $DT.s1.notes
Title $s $DT.s1.tag $DT.s1.title
$lead = Txt $s ($DT.s1.lead1 + $DT.s1.lead2 + $DT.s1.lead3) 48 160 864 40 22 $INK
$st = $DT.s1.lead1.Length; $lead.TextFrame.TextRange.Characters($st + 1, $DT.s1.lead2.Length).Font.Color.RGB = $ORANGE; $lead.TextFrame.TextRange.Characters($st + 1, $DT.s1.lead2.Length).Font.Bold = -1
for ($i = 0; $i -lt 4; $i++) {
  $col = $i % 2; $row = [math]::Floor($i / 2)
  $l = 48 + $col * 440; $t = 215 + $row * 104
  Box $s $l $t 424 90 $WHITE | Out-Null
  Txt $s ($DT.s1.cards[$i][0]) ($l + 20) ($t + 12) 384 36 21 $INK $true | Out-Null
  Txt $s ($DT.s1.cards[$i][1]) ($l + 20) ($t + 50) 384 28 17 $MUTE | Out-Null
}
$sb = Box $s 48 438 864 56 $DARK; $r = $sb.TextFrame.TextRange; $r.Text = $DT.s1.stat; $r.Font.Name = $FNT; $r.Font.Size = 20; $r.Font.Bold = -1; $r.Font.Color.RGB = $WHITE

# ---------- 2 solution ----------
$s = NewSlide $MINT $DT.s2.notes
Title $s $DT.s2.tag $DT.s2.title
$lead = Txt $s ($DT.s2.lead1 + $DT.s2.lead2 + $DT.s2.lead3) 48 160 864 40 22 $INK
$st = $DT.s2.lead1.Length; $lead.TextFrame.TextRange.Characters($st + 1, $DT.s2.lead2.Length).Font.Color.RGB = $ORANGE; $lead.TextFrame.TextRange.Characters($st + 1, $DT.s2.lead2.Length).Font.Bold = -1
for ($i = 0; $i -lt 4; $i++) {
  $t = 212 + $i * 54
  Box $s 48 $t 340 46 $WHITE | Out-Null; Txt $s ($DT.s2.rows[$i][0]) 66 ($t + 6) 310 34 19 $MUTE | Out-Null
  Txt $s ([string][char]0x25B6) 396 ($t + 6) 40 34 20 $ORANGE $true 2 | Out-Null
  Box $s 444 $t 468 46 $SOFT | Out-Null; Txt $s ($DT.s2.rows[$i][1]) 462 ($t + 6) 440 34 20 $INK $true | Out-Null
}
$sb = Box $s 48 442 864 52 $DARK; $r = $sb.TextFrame.TextRange; $r.Text = $DT.s2.safe; $r.Font.Name = $FNT; $r.Font.Size = 18; $r.Font.Bold = -1; $r.Font.Color.RGB = $WHITE

# ---------- 3 demo order + photos ----------
$s = NewSlide $MINT $DT.s3.notes
Title $s $DT.s3.tag $DT.s3.title
for ($i = 0; $i -lt 4; $i++) {
  $t = 160 + $i * 74
  Box $s 48 $t 400 66 $WHITE | Out-Null
  $c = Box $s 60 ($t + 13) 40 40 $ORANGE; $c.Adjustments.Item(1) = 0.5; $r = $c.TextFrame.TextRange; $r.Text = ($DT.s3.steps[$i][0]); $r.Font.Name = $FNT; $r.Font.Size = 20; $r.Font.Bold = -1; $r.Font.Color.RGB = $WHITE
  Txt $s ($DT.s3.steps[$i][1]) 114 ($t + 8) 326 26 19 $INK $true | Out-Null
  Txt $s ($DT.s3.steps[$i][2]) 114 ($t + 36) 326 24 13 $MUTE | Out-Null
}
for ($i = 0; $i -lt 4; $i++) {
  $col = $i % 2; $row = [math]::Floor($i / 2)
  $l = 468 + $col * 226; $t = 164 + $row * 140
  Box $s ($l - 4) ($t - 4) 222 134 $WHITE | Out-Null
  $pc = $s.Shapes.AddPicture((Join-Path $PSScriptRoot ('build\ppt_ph' + ($i + 1) + '.jpg')), 0, -1, $l, $t, 214, 120.4)
}
Txt $s $DT.s3.note 48 466 864 36 17 $MUTE $false 1 | Out-Null

# ---------- 3-2 demo video ----------
$s = NewSlide (RGB '102418') $DT.s3v.notes
$vid = $s.Shapes.AddMediaObject2($video, 0, -1, 0, 0, 960, 540)
$vid.Name = 'demo_video'
$vid.AnimationSettings.PlaySettings.PlayOnEntry = 0
Pill $s $DT.s3v.tag 24 16 220 $ORANGE $WHITE | Out-Null

# ---------- 4 learned ----------
$s = NewSlide $MINT $DT.s4.notes
Title $s $DT.s4.tag $DT.s4.title
for ($i = 0; $i -lt 3; $i++) {
  $t = 170 + $i * 110
  Box $s 48 $t 864 92 $WHITE | Out-Null
  $c = Box $s 70 ($t + 16) 60 60 $SOFT; $c.Adjustments.Item(1) = 0.5
  Txt $s ($DT.s4.items[$i][0]) 70 ($t + 16) 60 60 30 $INK $false 2 | Out-Null
  Txt $s ($DT.s4.items[$i][1]) 156 ($t + 16) 730 60 28 $INK $true | Out-Null
}

# ---------- 5 closing ----------
$s = NewSlide $DARK $DT.s5.notes
Pill $s $DT.s5.tag 48 34 150 $ORANGE $WHITE | Out-Null
Txt $s $DT.s5.t1 60 120 560 70 50 $WHITE $true | Out-Null
Txt $s $DT.s5.t2 60 190 560 64 44 (RGB 'F6D58E') $true | Out-Null
Txt $s $DT.s5.tagline 60 280 560 60 24 $SOFT | Out-Null
Txt $s $DT.s5.url 60 400 840 28 17 $WHITE | Out-Null
Txt $s $DT.s5.todo 60 436 840 28 16 $SOFT | Out-Null
Box $s 690 100 220 250 $WHITE | Out-Null
if (Test-Path $qr) { $pic = $s.Shapes.AddPicture($qr, 0, -1, 704, 114, 192, 192); $pic.LockAspectRatio = -1 }
Txt $s ([string][char]0xD83D + [char]0xDCF1 + ' QR') 690 314 220 28 17 $INK $true 2 | Out-Null

$pres.SaveAs($outFile)
$pres.Close(); $app.Quit()
[System.Runtime.InteropServices.Marshal]::ReleaseComObject($app) | Out-Null
"saved: $outFile"
