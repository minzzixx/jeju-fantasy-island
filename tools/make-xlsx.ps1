# Builds the survey Excel template(s) described in tools/survey-data.json.
# No Excel / Python needed: an .xlsx is a zip of XML files, written here with .NET.
# Usage (from repo root):  powershell -ExecutionPolicy Bypass -File tools/make-xlsx.ps1
# NOTE: keep this file ASCII-only. All Korean text lives in survey-data.json (UTF-8).

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$repo = Split-Path -Parent $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding($false)
$data = [System.IO.File]::ReadAllText((Join-Path $PSScriptRoot 'survey-data.json'), $utf8) | ConvertFrom-Json

function Esc([string]$s) { [System.Security.SecurityElement]::Escape($s) }

function ColName([int]$n) {
  $s = ''
  while ($n -gt 0) { $m = ($n - 1) % 26; $s = [string][char](65 + $m) + $s; $n = [math]::Floor(($n - 1) / 26) }
  $s
}

# cell helpers -> XML string. $style: 0 normal, 1 header, 2 body(wrap), 3 label, 4 example/guide
function CStr([string]$ref, [string]$text, [int]$style) {
  if ($text -eq '' -or $null -eq $text) { return "<c r=`"$ref`" s=`"$style`"/>" }
  "<c r=`"$ref`" s=`"$style`" t=`"inlineStr`"><is><t xml:space=`"preserve`">$(Esc $text)</t></is></c>"
}
function CNum([string]$ref, $num, [int]$style) { "<c r=`"$ref`" s=`"$style`"><v>$num</v></c>" }

function RowXml([int]$r, [string[]]$cells, [double]$ht) {
  $h = ''
  if ($ht -gt 0) { $h = " ht=`"$ht`" customHeight=`"1`"" }
  "<row r=`"$r`"$h>" + ($cells -join '') + '</row>'
}

$styles = @'
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="3">
<font><sz val="11"/><name val="Malgun Gothic"/></font>
<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Malgun Gothic"/></font>
<font><b/><sz val="11"/><color rgb="FF0A4A62"/><name val="Malgun Gothic"/></font>
</fonts>
<fills count="4">
<fill><patternFill patternType="none"/></fill>
<fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF0F6E8C"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFD9EFF5"/><bgColor indexed="64"/></patternFill></fill>
</fills>
<borders count="2">
<border><left/><right/><top/><bottom/><diagonal/></border>
<border><left style="thin"><color rgb="FFCFE3E9"/></left><right style="thin"><color rgb="FFCFE3E9"/></right><top style="thin"><color rgb="FFCFE3E9"/></top><bottom style="thin"><color rgb="FFCFE3E9"/></bottom><diagonal/></border>
</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="5">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>
'@

function SheetXml([string]$sheetData, [string]$cols, [string]$extra, [bool]$freeze) {
  $view = '<sheetViews><sheetView workbookViewId="0"/></sheetViews>'
  if ($freeze) { $view = '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' }
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
  $view + '<sheetFormatPr defaultRowHeight="18"/>' + $cols + "<sheetData>$sheetData</sheetData>" + $extra + '</worksheet>'
}

function BuildWorkbook($tpl, [string]$outPath) {
  $hdr = $data.headers
  $names = $data.sheetNames
  $maxOpt = 12

  # ---- sheet 1: questions
  $rows = New-Object System.Collections.ArrayList
  $cells = @()
  for ($i = 0; $i -lt $hdr.Count; $i++) { $cells += (CStr ((ColName ($i + 1)) + '1') $hdr[$i] 1) }
  [void]$rows.Add((RowXml 1 $cells 36))
  $r = 2
  foreach ($q in $tpl.rows) {
    $c = @()
    $c += (CStr "A$r" ([string]$q.no) 2)
    $c += (CStr "B$r" ([string]$q.type) 2)
    $c += (CStr "C$r" ([string]$q.question) 2)
    $c += (CStr "D$r" ([string]$q.required) 2)
    if ("$($q.max)" -ne '') { $c += (CNum "E$r" $q.max 2) } else { $c += (CStr "E$r" '' 2) }
    for ($k = 0; $k -lt $maxOpt; $k++) {
      $v = ''
      if ($k -lt @($q.options).Count) { $v = [string]@($q.options)[$k] }
      $c += (CStr ((ColName (6 + $k)) + "$r") $v 2)
    }
    [void]$rows.Add((RowXml $r $c 0))
    $r++
  }
  $widths = @(8, 12, 48, 12, 14) + (@(26) * $maxOpt)
  $colsXml = '<cols>'
  for ($i = 0; $i -lt $widths.Count; $i++) { $n = $i + 1; $colsXml += "<col min=`"$n`" max=`"$n`" width=`"$($widths[$i])`" customWidth=`"1`"/>" }
  $colsXml += '</cols>'
  $typeList = ($data.types -join ',')
  $dv = '<dataValidations count="2">' +
    "<dataValidation type=`"list`" allowBlank=`"1`" showErrorMessage=`"1`" sqref=`"B2:B300`"><formula1>&quot;$(Esc $typeList)&quot;</formula1></dataValidation>" +
    '<dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="D2:D300"><formula1>"O,X"</formula1></dataValidation>' +
    '</dataValidations>'
  $sheet1 = SheetXml ($rows -join '') $colsXml $dv $true

  # ---- sheet 2: form info
  $l = $data.infoLabels
  $info = (RowXml 1 @((CStr 'A1' $l.title 3), (CStr 'B1' $tpl.title 2)) 24) +
          (RowXml 2 @((CStr 'A2' $l.description 3), (CStr 'B2' $tpl.description 2)) 60) +
          (RowXml 3 @((CStr 'A3' $l.version 3), (CStr 'B3' $data.templateVersion 2)) 24)
  $sheet2 = SheetXml $info '<cols><col min="1" max="1" width="16" customWidth="1"/><col min="2" max="2" width="80" customWidth="1"/></cols>' '' $false

  # ---- sheet 3: guide
  $g = ''
  $gr = 1
  foreach ($line in $data.guide) { $g += (RowXml $gr @((CStr "A$gr" $line 4)) 0); $gr++ }
  $sheet3 = SheetXml $g '<cols><col min="1" max="1" width="110" customWidth="1"/></cols>' '' $false

  $ct = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'
  $rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'
  $wb = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>' +
    "<sheet name=`"$(Esc $names.questions)`" sheetId=`"1`" r:id=`"rId1`"/>" +
    "<sheet name=`"$(Esc $names.info)`" sheetId=`"2`" r:id=`"rId2`"/>" +
    "<sheet name=`"$(Esc $names.guide)`" sheetId=`"3`" r:id=`"rId3`"/>" +
    '</sheets></workbook>'
  $wbRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/><Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'

  $dir = Split-Path -Parent $outPath
  if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force $dir | Out-Null }
  if (Test-Path $outPath) { Remove-Item $outPath -Force }
  $fs = [System.IO.File]::Open($outPath, [System.IO.FileMode]::Create)
  $zip = New-Object System.IO.Compression.ZipArchive($fs, [System.IO.Compression.ZipArchiveMode]::Create)
  $parts = [ordered]@{
    '[Content_Types].xml'        = $ct
    '_rels/.rels'                = $rels
    'xl/workbook.xml'            = $wb
    'xl/_rels/workbook.xml.rels' = $wbRels
    'xl/styles.xml'              = $styles
    'xl/worksheets/sheet1.xml'   = $sheet1
    'xl/worksheets/sheet2.xml'   = $sheet2
    'xl/worksheets/sheet3.xml'   = $sheet3
  }
  foreach ($k in $parts.Keys) {
    $e = $zip.CreateEntry($k, [System.IO.Compression.CompressionLevel]::Optimal)
    $sw = New-Object System.IO.StreamWriter($e.Open(), $utf8)
    $sw.Write($parts[$k]); $sw.Close()
  }
  $zip.Dispose(); $fs.Dispose()
  Write-Host "created $outPath"
}

foreach ($t in $data.templates) {
  BuildWorkbook $t (Join-Path $repo ($t.path -replace '/', '\'))
}
