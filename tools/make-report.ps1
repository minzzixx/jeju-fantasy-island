# Build report.html at the repo root by inlining tools/responses-dummy.json into tools/report.template.html
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding($false)
$tpl  = [System.IO.File]::ReadAllText((Join-Path $PSScriptRoot 'report.template.html'), $utf8)
$json = [System.IO.File]::ReadAllText((Join-Path $PSScriptRoot 'responses-dummy.json'), $utf8).Trim()
$json = $json.Replace('</', '<\/')
$marker = '/*DATA*/[]'
if (-not $tpl.Contains($marker)) { throw 'marker not found in template' }
$html = $tpl.Replace($marker, $json)
[System.IO.File]::WriteAllText((Join-Path $root 'report.html'), $html, $utf8)
Write-Output ('wrote report.html, bytes=' + $html.Length)
