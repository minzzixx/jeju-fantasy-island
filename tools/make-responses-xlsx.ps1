# Build docs/responses-dummy.xlsx from tools/responses-dummy.json (ASCII-only script; Korean text lives in JSON files)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$root = Split-Path -Parent $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding($false)
$data = [System.IO.File]::ReadAllText((Join-Path $PSScriptRoot 'responses-dummy.json'), $utf8) | ConvertFrom-Json
$meta = [System.IO.File]::ReadAllText((Join-Path $PSScriptRoot 'responses-headers.json'), $utf8) | ConvertFrom-Json
$out = Join-Path $root ($meta.outFile -replace '/', '\')

function Esc([string]$s) { [System.Security.SecurityElement]::Escape($s) }
function ColName([int]$n) { $s = ''; while ($n -gt 0) { $m = ($n - 1) % 26; $s = [char](65 + $m) + $s; $n = [int][math]::Floor(($n - 1) / 26) }; $s }
function Cell([int]$c, [int]$r, [string]$t, [int]$style) {
  "<c r=`"$(ColName $c)$r`" s=`"$style`" t=`"inlineStr`"><is><t xml:space=`"preserve`">$(Esc $t)</t></is></c>"
}
function Row([int]$r, $cells, [int]$style, [double]$ht) {
  $h = ''; if ($ht -gt 0) { $h = " ht=`"$ht`" customHeight=`"1`"" }
  $x = ''; for ($i = 0; $i -lt $cells.Count; $i++) { $x += Cell ($i + 1) $r ([string]$cells[$i]) $style }
  "<row r=`"$r`"$h>$x</row>"
}
function Sheet([string]$rows, [string]$cols, [bool]$freeze) {
  $pane = ''; if ($freeze) { $pane = '<sheetViews><sheetView workbookViewId="0"><pane xSplit="2" ySplit="1" topLeftCell="C2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews>' }
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' + $pane + $cols + '<sheetData>' + $rows + '</sheetData></worksheet>'
}

# sheet1: responses
$rows1 = Row 1 $meta.headers 1 48
$r = 2
foreach ($p in $data) {
  $cells = @([string]$p.no, [string]$p.persona)
  foreach ($a in $p.a) { if ($a -is [array]) { $cells += ($a -join ' | ') } else { $cells += [string]$a } }
  $rows1 += Row $r $cells 2 0
  $r++
}
$widths = @(6, 24, 26, 26, 22, 44, 24, 34, 18, 48, 40, 50)
$cols1 = '<cols>'
for ($i = 0; $i -lt $widths.Count; $i++) { $cols1 += "<col min=`"$($i + 1)`" max=`"$($i + 1)`" width=`"$($widths[$i])`" customWidth=`"1`"/>" }
$cols1 += '</cols>'

# sheet2: notes
$rows2 = ''; $n = 1
foreach ($line in $meta.notes) { $st = 2; if ($n -eq 1) { $st = 3 }; $rows2 += Row $n @($line) $st 0; $n++ }
$cols2 = '<cols><col min="1" max="1" width="110" customWidth="1"/></cols>'

$styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
  '<fonts count="3"><font><sz val="11"/><name val="Malgun Gothic"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Malgun Gothic"/></font><font><b/><sz val="12"/><color rgb="FFC0392B"/><name val="Malgun Gothic"/></font></fonts>' +
  '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0F6E8C"/><bgColor indexed="64"/></patternFill></fill></fills>' +
  '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFCCCCCC"/></left><right style="thin"><color rgb="FFCCCCCC"/></right><top style="thin"><color rgb="FFCCCCCC"/></top><bottom style="thin"><color rgb="FFCCCCCC"/></bottom><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
  '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>' +
  '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>'

$files = [ordered]@{
  '[Content_Types].xml' = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'
  '_rels/.rels' = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'
  'xl/workbook.xml' = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="' + (Esc $meta.sheet1) + '" sheetId="1" r:id="rId1"/><sheet name="' + (Esc $meta.sheet2) + '" sheetId="2" r:id="rId2"/></sheets></workbook>'
  'xl/_rels/workbook.xml.rels' = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'
  'xl/styles.xml' = $styles
  'xl/worksheets/sheet1.xml' = (Sheet $rows1 $cols1 $true)
  'xl/worksheets/sheet2.xml' = (Sheet $rows2 $cols2 $false)
}

if (Test-Path $out) { Remove-Item $out -Force }
$fs = [System.IO.File]::Open($out, [System.IO.FileMode]::Create)
$zip = New-Object System.IO.Compression.ZipArchive($fs, [System.IO.Compression.ZipArchiveMode]::Create)
foreach ($k in $files.Keys) {
  $e = $zip.CreateEntry($k)
  $s = $e.Open()
  $b = $utf8.GetBytes($files[$k])
  $s.Write($b, 0, $b.Length)
  $s.Close()
}
$zip.Dispose(); $fs.Close()
Write-Output ("wrote " + $out + " rows=" + ($r - 2))
