# Build report.html at the repo root: inlines a responses JSON into tools/report.template.html
# Usage:  make-report.ps1                       -> dummy data (tools/responses-dummy.json), dummy banner ON
#         make-report.ps1 -Data tools\responses.json -Real -Xlsx docs/settings.xlsx   -> real data, banner OFF
param(
  [string]$Data = 'tools\responses-dummy.json',
  [switch]$Real,
  [string]$Xlsx = 'docs/responses-dummy.xlsx'
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding($false)
$tpl  = [System.IO.File]::ReadAllText((Join-Path $PSScriptRoot 'report.template.html'), $utf8)
$dataPath = $Data
if (-not [System.IO.Path]::IsPathRooted($dataPath)) { $dataPath = Join-Path $root $Data }
$json = [System.IO.File]::ReadAllText($dataPath, $utf8).Trim().Replace('</', '<\/')
foreach ($m in @('/*DATA*/[]', '/*DUMMY*/true', '/*XLSX*/"docs/responses.xlsx"')) {
  if (-not $tpl.Contains($m)) { throw "marker not found in template: $m" }
}
$dummy = 'true'; if ($Real) { $dummy = 'false' }
$html = $tpl.Replace('/*DATA*/[]', $json).Replace('/*DUMMY*/true', $dummy).Replace('/*XLSX*/"docs/responses.xlsx"', ('"' + $Xlsx + '"'))
[System.IO.File]::WriteAllText((Join-Path $root 'report.html'), $html, $utf8)
Write-Output ('wrote report.html, bytes=' + $html.Length + ', dummy=' + $dummy)
