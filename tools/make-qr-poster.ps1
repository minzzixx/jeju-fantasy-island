Add-Type -AssemblyName System.Drawing
$hex = 'fe7b3149bfc176ee66106ea0f902cbb74a41c465dba5484bbaec13eef92907faaaaaaafe0010bb6800764f3faf0334f86ac7ddd7d226c292d116167c172730d9bed0736a109f31049afdf580e21b51fa275282ed9e43086c7c93ea699de96d850b8d0e5a9302f7f2ff0cb7ab6e08495fec5854269b4c8a226cf55a1675c2f502b24d217ad3ed903019f33d237bc3718a23d93e3cd3e86960089a1ec87081f079ef727c7c6b2a6834fe807e8ca5c47f8fe8736ad0548a42513ba3ea6aaff5d78b27d86eeaa6e0925b05d776359afe5212cbc10'
$n = 41
$bits = -join ($hex.ToCharArray() | ForEach-Object { [Convert]::ToString([Convert]::ToInt32([string]$_, 16), 2).PadLeft(4, '0') })

$W = 1080; $H = 1600
$SCALE = 2   # 2160x3200 pixels; all coordinates below stay in the 1080x1600 design grid
$bmp = New-Object System.Drawing.Bitmap ($W * $SCALE), ($H * $SCALE)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.ScaleTransform($SCALE, $SCALE)
$g.PixelOffsetMode = 'HighQuality'   # keeps QR modules flush, with no hairline gaps
$g.SmoothingMode = 'AntiAlias'; $g.TextRenderingHint = 'AntiAlias'

function Col($hex6, $a = 255) { $r = [Convert]::ToInt32($hex6.Substring(0,2),16); $gg = [Convert]::ToInt32($hex6.Substring(2,2),16); $b = [Convert]::ToInt32($hex6.Substring(4,2),16); [System.Drawing.Color]::FromArgb($a, $r, $gg, $b) }
function Brush($hex6, $a = 255) { New-Object System.Drawing.SolidBrush (Col $hex6 $a) }
function RoundRect($x, $y, $w, $h, $r) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $r * 2
  $p.AddArc($x, $y, $d, $d, 180, 90); $p.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $p.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90); $p.AddArc($x, $y + $h - $d, $d, $d, 90, 90); $p.CloseFigure(); $p
}
function CenterText($text, $font, $brush, $cx, $y) {
  $sf = New-Object System.Drawing.StringFormat; $sf.Alignment = 'Center'
  $g.DrawString($text, $font, $brush, [single]$cx, [single]$y, $sf)
}

# 하늘
$rect = New-Object System.Drawing.Rectangle 0, 0, $W, $H
$sky = New-Object System.Drawing.Drawing2D.LinearGradientBrush $rect, (Col 'a6dcf2'), (Col 'fff4d6'), 90
$g.FillRectangle($sky, $rect)
# 해
$g.FillEllipse((Brush 'ffe27a' 90), 880, 20, 190, 190)
$g.FillEllipse((Brush 'ffd45a'), 913, 53, 124, 124)
# 구름
foreach ($c in @(@(60,90,200,70), @(110,60,150,80), @(780,330,180,60), @(830,305,120,70), @(40,380,170,56))) { $g.FillEllipse((Brush 'ffffff' 230), $c[0], $c[1], $c[2], $c[3]) }

# 제목
$fTitle = New-Object System.Drawing.Font 'Malgun Gothic', 66, ([System.Drawing.FontStyle]::Bold), 'Pixel'
$fTitle = New-Object System.Drawing.Font 'Malgun Gothic', 62, ([System.Drawing.FontStyle]::Bold)
CenterText '환상의 섬, 제주' $fTitle (Brush '2f5a43') 500 70
# 부제 알약
$pill = RoundRect 290 190 500 96 48
$g.FillPath((Brush 'f7a43a'), $pill)
$fSub = New-Object System.Drawing.Font 'Malgun Gothic', 40, ([System.Drawing.FontStyle]::Bold)
CenterText '오름 탐험대' $fSub (Brush 'ffffff') 540 208

# 언덕 (뒤→앞)
$g.FillEllipse((Brush '7fb878'), -260, 1180, 900, 700)
$g.FillEllipse((Brush '6aa866'), 520, 1220, 900, 700)
$g.FillEllipse((Brush '96cc86'), -120, 1160, 1320, 640)
# 바다 띠
$g.FillRectangle((Brush '5fa8d3'), 0, 1550, $W, 50)
$g.FillEllipse((Brush '96cc86'), -120, 1150, 1320, 600)

# QR 카드 (그림자 + 흰 카드)
$cardX = 152; $cardY = 330; $cardW = 776; $cardH = 776
$g.FillPath((Brush '000000' 40), (RoundRect ($cardX + 8) ($cardY + 14) $cardW $cardH 64))
$g.FillPath((Brush 'ffffff'), (RoundRect $cardX $cardY $cardW $cardH 64))
$pen = New-Object System.Drawing.Pen (Col 'f7c873'), 10
$g.DrawPath($pen, (RoundRect $cardX $cardY $cardW $cardH 64))

# QR 칸 (스캔이 잘 되도록 칸은 꽉 찬 네모, 색만 진한 초록)
$px = 16; $qx = $cardX + 60; $qy = $cardY + 60
$dark = Brush '1f3a2a'
for ($r = 0; $r -lt $n; $r++) { for ($c = 0; $c -lt $n; $c++) {
  if ($bits[$r * $n + $c] -eq '1') { $g.FillRectangle($dark, $qx + $c * $px, $qy + $r * $px, $px, $px) } } }
# 귀여운 오름 친구 (왼쪽 언덕 위)
$g.FillEllipse((Brush 'ffffff' 255), 120, 1180, 0, 0)
$fs = New-Object System.Drawing.Font 'Malgun Gothic', 40, ([System.Drawing.FontStyle]::Bold)
# 얼굴: 눈 두 개 + 볼터치 + 웃는 입
$g.FillEllipse((Brush '2b2b2b'), 330, 1210, 26, 34); $g.FillEllipse((Brush '2b2b2b'), 430, 1210, 26, 34)
$g.FillEllipse((Brush 'ffffff'), 338, 1214, 9, 9); $g.FillEllipse((Brush 'ffffff'), 438, 1214, 9, 9)
$g.FillEllipse((Brush 'ff9eb0' 200), 292, 1248, 50, 30); $g.FillEllipse((Brush 'ff9eb0' 200), 446, 1248, 50, 30)
$mp = New-Object System.Drawing.Pen (Col '2b2b2b'), 6; $mp.StartCap = 'Round'; $mp.EndCap = 'Round'
$g.DrawArc($mp, 366, 1236, 40, 28, 20, 140)
# 나무
$g.FillRectangle((Brush '8a6a4a'), 952, 1235, 18, 50); $g.FillEllipse((Brush '3d7d4f'), 916, 1170, 90, 86)
# 꽃
foreach ($f in @(@(110,1480,'ffe27a'), @(190,1510,'ffffff'), @(700,1490,'e6b3f5'), @(930,1500,'ffe27a'), @(990,1470,'ffffff'))) {
  $g.FillEllipse((Brush $f[2]), $f[0], $f[1], 26, 26); $g.FillEllipse((Brush 'f7a43a'), $f[0] + 8, $f[1] + 8, 10, 10) }

# 안내 문구
$fMsg = New-Object System.Drawing.Font 'Malgun Gothic', 36, ([System.Drawing.FontStyle]::Bold)
CenterText '카메라로 찰칵! 놀러 와요' $fMsg (Brush '2f5a43') 540 1136
# 폰 안내 알약 두 개
$fBadge = New-Object System.Drawing.Font 'Malgun Gothic', 24, ([System.Drawing.FontStyle]::Bold)
$g.FillPath((Brush 'ffffff' 235), (RoundRect 110 1330 400 62 31)); $g.FillPath((Brush 'ffffff' 235), (RoundRect 570 1330 400 62 31))
CenterText 'iPhone : 카메라 앱' $fBadge (Brush '3a3a3a') 310 1346
CenterText 'Android : 카메라 앱' $fBadge (Brush '3a3a3a') 770 1346
$fTip = New-Object System.Drawing.Font 'Malgun Gothic', 22
CenterText '열린 화면에서 "홈 화면에 추가"하면 앱처럼 쓸 수 있어요' $fTip (Brush '2f5a43') 540 1422

$out = 'C:\Users\user\Desktop\1일차 - 기획\docs\qr-poster.png'
$bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()
(Get-Item $out).Length



