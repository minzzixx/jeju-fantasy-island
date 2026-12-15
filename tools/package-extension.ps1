# Zips chrome-extension/ into dist/jeju-form-filler-v<version>.zip (version read from manifest.json).
# Usage (from repo root):  powershell -ExecutionPolicy Bypass -File tools/package-extension.ps1
# NOTE: keep this file ASCII-only.

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$repo = Split-Path -Parent $PSScriptRoot
$src = Join-Path $repo 'chrome-extension'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$manifest = [System.IO.File]::ReadAllText((Join-Path $src 'manifest.json'), $utf8) | ConvertFrom-Json
$version = $manifest.version

$distDir = Join-Path $repo 'dist'
New-Item -ItemType Directory -Force $distDir | Out-Null
$out = Join-Path $distDir "jeju-form-filler-v$version.zip"
if (Test-Path $out) { Remove-Item $out -Force }

$fs = [System.IO.File]::Open($out, [System.IO.FileMode]::Create)
$zip = New-Object System.IO.Compression.ZipArchive($fs, [System.IO.Compression.ZipArchiveMode]::Create)
$srcFull = (Resolve-Path $src).Path.TrimEnd('\')
Get-ChildItem $src -Recurse -File | ForEach-Object {
  $rel = $_.FullName.Substring($srcFull.Length + 1).Replace('\', '/')
  [void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $_.FullName, $rel, [System.IO.Compression.CompressionLevel]::Optimal)
}
$zip.Dispose(); $fs.Dispose()
Write-Host "created $out (version $version)"
