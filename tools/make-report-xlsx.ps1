# Build report.xlsx: one sheet per question, tally table + native Excel chart linked to the table cells.
# Edit the yellow cells in Excel -> ratios (formulas) and the chart update.
# All Korean text lives in tools/report-xlsx-config.json (kept out of this ASCII-only script).
param(
  [string]$Config = 'tools\report-xlsx-config.json',
  [string]$DataFile = ''
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$utf8 = New-Object System.Text.UTF8Encoding($false)
$inv = [Globalization.CultureInfo]::InvariantCulture
$cfg = [IO.File]::ReadAllText((Join-Path $root $Config), $utf8) | ConvertFrom-Json
$L = $cfg.labels
$dataRel = $cfg.dataFile; if ($DataFile) { $dataRel = $DataFile }
$dataPath = $dataRel; if (-not [IO.Path]::IsPathRooted($dataPath)) { $dataPath = Join-Path $root ($dataRel -replace '/', '\') }
$parsed = ConvertFrom-Json ([IO.File]::ReadAllText($dataPath, $utf8))
$data = @($parsed | ForEach-Object { $_ })
$N = $data.Count

function X($s) { [System.Security.SecurityElement]::Escape([string]$s) }
function Num($d) { ([double]$d).ToString('R', $inv) }
function ColL($i) { [string][char](64 + $i) }
function CS($ref, $s, $t) { '<c r="{0}" s="{1}" t="inlineStr"><is><t xml:space="preserve">{2}</t></is></c>' -f $ref, $s, (X $t) }
function CN($ref, $s, $v) { '<c r="{0}" s="{1}"><v>{2}</v></c>' -f $ref, $s, (Num $v) }
function CF($ref, $s, $f, $v) { '<c r="{0}" s="{1}"><f>{2}</f><v>{3}</v></c>' -f $ref, $s, (X $f), (Num $v) }
$XMLDECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
$PAL = @('0F6E8C', '2AA6C8', '2E8B57', 'F0A52B', 'E07A5F', '8D6BB8')

# ---- tally (same rules as report.html: ordered questions keep their order, others sort by count) ----
function Get-Tally($qi, $order) {
  $m = [ordered]@{}
  foreach ($r in $data) {
    foreach ($v in @($r.a[$qi])) {
      if ($v) { if ($m.Contains([string]$v)) { $m[[string]$v] = $m[[string]$v] + 1 } else { $m[[string]$v] = 1 } }
    }
  }
  $items = @()
  if ($order) {
    foreach ($o in $order) { $c = 0; if ($m.Contains($o)) { $c = $m[$o] }; $items += [pscustomobject]@{ k = $o; v = $c } }
  } else {
    $i = 0
    $tmp = foreach ($k in $m.Keys) { [pscustomobject]@{ k = $k; v = $m[$k]; i = $i }; $i++ }
    $items = @($tmp | Sort-Object @{ Expression = 'v'; Descending = $true }, i)
  }
  return $items
}

# ---- chart xml ----
function Get-StrCache($arr) {
  $s = '<c:strCache><c:ptCount val="' + $arr.Count + '"/>'
  for ($i = 0; $i -lt $arr.Count; $i++) { $s += '<c:pt idx="' + $i + '"><c:v>' + (X $arr[$i]) + '</c:v></c:pt>' }
  return $s + '</c:strCache>'
}
function Get-NumCache($arr) {
  $s = '<c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="' + $arr.Count + '"/>'
  for ($i = 0; $i -lt $arr.Count; $i++) { $s += '<c:pt idx="' + $i + '"><c:v>' + (Num $arr[$i]) + '</c:v></c:pt>' }
  return $s + '</c:numCache>'
}
function New-ChartXml($kind, $title, $sheet, $r1, $r2, $cats, $vals, $serName) {
  $q = "'" + $sheet + "'!"
  $catF = $q + '$A$' + $r1 + ':$A$' + $r2
  $valF = $q + '$B$' + $r1 + ':$B$' + $r2
  $serF = $q + '$B$' + ($r1 - 1)
  $ttl = '<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1200" b="1"/></a:pPr><a:r><a:rPr lang="ko-KR" sz="1200" b="1"/><a:t>' + (X $title) + '</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/>'
  $tx = '<c:tx><c:strRef><c:f>' + (X $serF) + '</c:f>' + (Get-StrCache @($serName)) + '</c:strRef></c:tx>'
  $cat = '<c:cat><c:strRef><c:f>' + (X $catF) + '</c:f>' + (Get-StrCache $cats) + '</c:strRef></c:cat>'
  $val = '<c:val><c:numRef><c:f>' + (X $valF) + '</c:f>' + (Get-NumCache $vals) + '</c:numRef></c:val>'
  $dl0 = '<c:dLbls><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr><c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>'
  $dl1 = '<c:dLbls><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr><c:showLegendKey val="0"/><c:showVal val="0"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="1"/><c:showBubbleSize val="0"/><c:showLeaderLines val="1"/></c:dLbls>'
  if ($kind -eq 'donut') {
    $dpt = ''
    for ($i = 0; $i -lt $cats.Count; $i++) {
      $dpt += '<c:dPt><c:idx val="' + $i + '"/><c:bubble3D val="0"/><c:spPr><a:solidFill><a:srgbClr val="' + $PAL[$i % $PAL.Count] + '"/></a:solidFill></c:spPr></c:dPt>'
    }
    $plot = '<c:doughnutChart><c:varyColors val="1"/><c:ser><c:idx val="0"/><c:order val="0"/>' + $tx + $dpt + $dl1 + $cat + $val + '</c:ser><c:firstSliceAng val="0"/><c:holeSize val="55"/></c:doughnutChart>'
    $legend = '<c:legend><c:legendPos val="r"/><c:overlay val="0"/></c:legend>'
  } else {
    $dir = 'col'; $catPos = 'b'; $valPos = 'l'; $catOri = 'minMax'; $crosses = 'autoZero'
    if ($kind -ne 'column') { $dir = 'bar'; $catPos = 'l'; $valPos = 'b'; $catOri = 'maxMin'; $crosses = 'max' }
    $ser = '<c:ser><c:idx val="0"/><c:order val="0"/>' + $tx + '<c:spPr><a:solidFill><a:srgbClr val="0F6E8C"/></a:solidFill></c:spPr><c:invertIfNegative val="0"/>' + $dl0 + $cat + $val + '</c:ser>'
    $plot = '<c:barChart><c:barDir val="' + $dir + '"/><c:grouping val="clustered"/><c:varyColors val="0"/>' + $ser + '<c:gapWidth val="60"/><c:axId val="111111"/><c:axId val="222222"/></c:barChart>' +
      '<c:catAx><c:axId val="111111"/><c:scaling><c:orientation val="' + $catOri + '"/></c:scaling><c:delete val="0"/><c:axPos val="' + $catPos + '"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="222222"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>' +
      '<c:valAx><c:axId val="222222"/><c:scaling><c:orientation val="minMax"/><c:min val="0"/></c:scaling><c:delete val="0"/><c:axPos val="' + $valPos + '"/><c:majorGridlines><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="D9E6EA"/></a:solidFill></a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="111111"/><c:crosses val="' + $crosses + '"/><c:crossBetween val="between"/></c:valAx>'
    $legend = ''
  }
  return $XMLDECL + '<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><c:roundedCorners val="0"/><c:chart>' + $ttl + '<c:plotArea><c:layout/>' + $plot + '</c:plotArea>' + $legend + '<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart></c:chartSpace>'
}
function New-DrawingXml($row2) {
  return $XMLDECL + '<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><xdr:twoCellAnchor><xdr:from><xdr:col>4</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>1</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>14</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>' + $row2 + '</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="2" name="Chart 1"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId1"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor></xdr:wsDr>'
}
function New-SheetXml($rows, $lastRow, $selected) {
  $sel = ''; if ($selected) { $sel = ' tabSelected="1"' }
  $sd = ''
  foreach ($k in ($rows.Keys | Sort-Object { [int]$_ })) { $sd += '<row r="' + $k + '">' + ($rows[$k] -join '') + '</row>' }
  return $XMLDECL + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><dimension ref="A1:C' + $lastRow + '"/><sheetViews><sheetView showGridLines="0"' + $sel + ' workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols><col min="1" max="1" width="48" customWidth="1"/><col min="2" max="3" width="13" customWidth="1"/><col min="4" max="4" width="3" customWidth="1"/></cols><sheetData>' + $sd + '</sheetData><drawing r:id="rId1"/></worksheet>'
}

# ---- build all sheets ----
$sheets = @(); $charts = @(); $drawings = @()
$idx = 0
foreach ($q in $cfg.questions) {
  $idx++
  $name = [string]$q.sheet
  $rows = @{}
  $rows[1] = @(CS 'A1' 1 $q.title)
  $r1 = 5
  if ($q.chart -eq 'free') {
    # clusters of free-text answers
    $clean = [regex]::new([string]$cfg.cleanRe)
    $quotes = [ordered]@{}
    foreach ($r in $data) {
      $t = $clean.Replace([string]$r.a[$q.qi], '').Trim()
      if ($t) { if ($quotes.Contains($t)) { $quotes[$t] = $quotes[$t] + 1 } else { $quotes[$t] = 1 } }
    }
    $cl = [ordered]@{}
    foreach ($t in $quotes.Keys) {
      $g = [string]$L.other
      foreach ($gr in $cfg.groups) { if ($t -match [string]$gr.re) { $g = [string]$gr.name; break } }
      if (-not $cl.Contains($g)) { $cl[$g] = New-Object System.Collections.ArrayList }
      [void]$cl[$g].Add([pscustomobject]@{ t = $t; n = $quotes[$t] })
    }
    $ci = 0
    $clist = foreach ($g in $cl.Keys) { $tot = 0; foreach ($e in $cl[$g]) { $tot += $e.n }; [pscustomobject]@{ g = $g; tot = $tot; i = $ci }; $ci++ }
    $clist = @($clist | Sort-Object @{ Expression = 'tot'; Descending = $true }, i)
    $k = $clist.Count
    $rLast = $r1 + $k - 1
    $dHdr = 23; $d0 = 24
    $drows = @()
    foreach ($c in $clist) {
      $di = 0
      $sorted = foreach ($e in $cl[$c.g]) { [pscustomobject]@{ g = $c.g; t = $e.t; n = $e.n; i = $di }; $di++ }
      $drows += @($sorted | Sort-Object @{ Expression = 'n'; Descending = $true }, i)
    }
    $d1 = $d0 + $drows.Count - 1
    $sumAll = 0; foreach ($c in $clist) { $sumAll += $c.tot }
    $rows[2] = @((CS 'A2' 7 $L.nFree), (CF 'B2' 12 ('SUM(B{0}:B{1})' -f $r1, $rLast) $sumAll))
    $rows[3] = @(CS 'A3' 6 $L.hintFree)
    $rows[4] = @((CS 'A4' 2 $L.topic), (CS 'B4' 2 $L.people), (CS 'C4' 2 $L.ratio))
    for ($i = 0; $i -lt $k; $i++) {
      $r = $r1 + $i
      $rows[$r] = @((CS ('A' + $r) 3 $clist[$i].g),
        (CF ('B' + $r) 11 ('SUMIF($A${0}:$A${1},A{2},$B${0}:$B${1})' -f $d0, $d1, $r) $clist[$i].tot),
        (CF ('C' + $r) 5 ('IF($B$2=0,0,B{0}/$B$2)' -f $r) ($clist[$i].tot / [double]$sumAll)))
    }
    $rows[22] = @(CS 'A22' 6 ($L.source -f $N))
    $rows[$dHdr] = @((CS ('A' + $dHdr) 2 $L.topic), (CS ('B' + $dHdr) 2 $L.times), (CS ('C' + $dHdr) 2 $L.sent))
    for ($i = 0; $i -lt $drows.Count; $i++) {
      $r = $d0 + $i
      $rows[$r] = @((CS ('A' + $r) 3 $drows[$i].g), (CN ('B' + $r) 4 $drows[$i].n), (CS ('C' + $r) 3 $drows[$i].t))
    }
    $lastRow = $d1
    $cats = @($clist | ForEach-Object { $_.g }); $vals = @($clist | ForEach-Object { $_.tot })
    $kind = 'hbar'; $row2 = 21
    $chartXml = New-ChartXml $kind $q.title $name $r1 $rLast $cats $vals $L.people
  } else {
    $order = $null; if ($q.order) { $order = @($q.order) }
    $items = @(Get-Tally $q.qi $order)
    $k = $items.Count
    $rLast = $r1 + $k - 1
    $sum = 0; foreach ($it in $items) { $sum += $it.v }
    $multi = [bool]$q.multi
    if ($multi) {
      $rows[2] = @((CS 'A2' 7 $L.n), (CN 'B2' 12 $N))
      $rows[3] = @(CS 'A3' 6 $L.hintMulti)
      $den = $N
    } else {
      $rows[2] = @((CS 'A2' 7 $L.n), (CF 'B2' 12 ('SUM(B{0}:B{1})' -f $r1, $rLast) $sum))
      $rows[3] = @(CS 'A3' 6 $L.hintSingle)
      $den = $sum
    }
    $rows[4] = @((CS 'A4' 2 $L.opt), (CS 'B4' 2 $L.cnt), (CS 'C4' 2 $L.ratio))
    for ($i = 0; $i -lt $k; $i++) {
      $r = $r1 + $i
      $rt = 0; if ($den -gt 0) { $rt = $items[$i].v / [double]$den }
      $rows[$r] = @((CS ('A' + $r) 3 $items[$i].k), (CN ('B' + $r) 4 $items[$i].v), (CF ('C' + $r) 5 ('IF($B$2=0,0,B{0}/$B$2)' -f $r) $rt))
    }
    $next = $rLast + 1
    if (-not $multi) {
      $rows[$next] = @((CS ('A' + $next) 8 $L.total), (CF ('B' + $next) 9 ('SUM(B{0}:B{1})' -f $r1, $rLast) $sum), (CF ('C' + $next) 10 ('SUM(C{0}:C{1})' -f $r1, $rLast) 1))
      $next++
    }
    $rows[$next + 1] = @(CS ('A' + ($next + 1)) 6 ($L.source -f $N))
    $lastRow = $next + 1
    $cats = @($items | ForEach-Object { $_.k }); $vals = @($items | ForEach-Object { $_.v })
    $row2 = 21
    $chartXml = New-ChartXml $q.chart $q.title $name $r1 $rLast $cats $vals $L.cnt
  }
  $sheets += [pscustomobject]@{ name = $name; xml = (New-SheetXml $rows $lastRow ($idx -eq 1)) }
  $charts += $chartXml
  $drawings += (New-DrawingXml $row2)
}

# ---- static parts ----
$styles = $XMLDECL + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="0.0%"/></numFmts>' +
  '<fonts count="5"><font><sz val="11"/><name val="Malgun Gothic"/></font><font><b/><sz val="11"/><name val="Malgun Gothic"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Malgun Gothic"/></font><font><b/><sz val="14"/><color rgb="FF0A4A5F"/><name val="Malgun Gothic"/></font><font><i/><sz val="10"/><color rgb="FF6B7F88"/><name val="Malgun Gothic"/></font></fonts>' +
  '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0F6E8C"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF3CC"/><bgColor indexed="64"/></patternFill></fill></fills>' +
  '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFB7CBD2"/></left><right style="thin"><color rgb="FFB7CBD2"/></right><top style="thin"><color rgb="FFB7CBD2"/></top><bottom style="thin"><color rgb="FFB7CBD2"/></bottom><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="13">' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
  '<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
  '<xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>' +
  '<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>' +
  '<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>' +
  '<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
  '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
  '<xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"/>' +
  '<xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>' +
  '<xf numFmtId="164" fontId="1" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>' +
  '<xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>' +
  '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'

$ct = $XMLDECL + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
for ($i = 1; $i -le $sheets.Count; $i++) {
  $ct += '<Override PartName="/xl/worksheets/sheet' + $i + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
  $ct += '<Override PartName="/xl/drawings/drawing' + $i + '.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>'
  $ct += '<Override PartName="/xl/charts/chart' + $i + '.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>'
}
$ct += '</Types>'
$rootRels = $XMLDECL + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'
$wb = $XMLDECL + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>'
$wbRels = $XMLDECL + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
for ($i = 1; $i -le $sheets.Count; $i++) {
  $wb += '<sheet name="' + (X $sheets[$i - 1].name) + '" sheetId="' + $i + '" r:id="rId' + $i + '"/>'
  $wbRels += '<Relationship Id="rId' + $i + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + $i + '.xml"/>'
}
$wb += '</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>'
$wbRels += '<Relationship Id="rId' + ($sheets.Count + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'

$out = Join-Path $root ($cfg.outFile -replace '/', '\')
if (Test-Path $out) { Remove-Item $out -Force }
$fs = [IO.File]::Open($out, [IO.FileMode]::Create)
$zip = New-Object IO.Compression.ZipArchive($fs, [IO.Compression.ZipArchiveMode]::Create)
function Add-Entry($path, $text) {
  $e = $zip.CreateEntry($path)
  $s = $e.Open(); $b = $utf8.GetBytes($text); $s.Write($b, 0, $b.Length); $s.Close()
}
Add-Entry '[Content_Types].xml' $ct
Add-Entry '_rels/.rels' $rootRels
Add-Entry 'xl/workbook.xml' $wb
Add-Entry 'xl/_rels/workbook.xml.rels' $wbRels
Add-Entry 'xl/styles.xml' $styles
for ($i = 1; $i -le $sheets.Count; $i++) {
  Add-Entry ('xl/worksheets/sheet' + $i + '.xml') $sheets[$i - 1].xml
  Add-Entry ('xl/worksheets/_rels/sheet' + $i + '.xml.rels') ($XMLDECL + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing' + $i + '.xml"/></Relationships>')
  Add-Entry ('xl/drawings/drawing' + $i + '.xml') $drawings[$i - 1]
  Add-Entry ('xl/drawings/_rels/drawing' + $i + '.xml.rels') ($XMLDECL + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart' + $i + '.xml"/></Relationships>')
  Add-Entry ('xl/charts/chart' + $i + '.xml') $charts[$i - 1]
}
$zip.Dispose(); $fs.Dispose()
Write-Output ('wrote ' + $out + ' sheets=' + $sheets.Count + ' respondents=' + $N)
