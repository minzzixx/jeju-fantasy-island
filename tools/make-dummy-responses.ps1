# Generate dummy survey responses (tools/responses-dummy.json) from tools/dummy-config.json.
# Same seed -> same output. Each persona has its own answer tendencies, so persona names match their answers.
# All Korean text lives in the JSON config (this script is ASCII-only).
param(
  [string]$Config = 'tools\dummy-config.json',
  [string]$Out = 'tools\responses-dummy.json'
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding($false)
$cfg = ConvertFrom-Json ([IO.File]::ReadAllText((Join-Path $root $Config), $utf8))
$rng = New-Object System.Random([int]$cfg.seed)
$excl = @($cfg.exclusive)

function Get-Weights($base, $boost) {
  $h = [ordered]@{}
  foreach ($n in $base.PSObject.Properties.Name) {
    $w = [double]$base.$n
    if ($boost -and $boost.PSObject.Properties[$n]) { $w = $w * [double]$boost.$n }
    $h[$n] = $w
  }
  return $h
}
function Pick-One($h) {
  $tot = 0.0; foreach ($k in $h.Keys) { $tot += [double]$h[$k] }
  $x = $rng.NextDouble() * $tot
  $last = $null
  foreach ($k in $h.Keys) { $last = $k; $x -= [double]$h[$k]; if ($x -le 0) { return $k } }
  return $last
}
function Pick-Multi($h) {
  $k = 1; if ($rng.NextDouble() -lt [double]$cfg.pairProb) { $k = 2 }
  $res = @()
  for ($i = 0; $i -lt $k; $i++) {
    $c = Pick-One $h
    $res += $c
    if ($i -eq 0 -and ($excl -contains $c)) { return , ([object[]]@($c)) }
    $h.Remove($c)
    foreach ($e in $excl) { if ($h.Contains($e)) { $h.Remove($e) } }
    if ($h.Count -eq 0) { break }
  }
  # the leading comma stops PowerShell from unrolling a one-item array into a plain string
  return , ([object[]]$res)
}

$records = New-Object System.Collections.ArrayList
foreach ($p in $cfg.personas) {
  $used = @{}
  for ($n = 0; $n -lt [int]$p.count; $n++) {
    $q1 = Pick-One (Get-Weights $p.q1 $null)
    $q2 = Pick-One (Get-Weights $p.q2 $null)
    $q3 = Pick-One (Get-Weights $p.q3 $null)
    $q4 = Pick-Multi (Get-Weights $cfg.base.q4 $p.boost.q4)
    $q5 = Pick-One (Get-Weights $cfg.base.q5 $p.boost.q5)
    $q6 = Pick-Multi (Get-Weights $cfg.base.q6 $p.boost.q6)
    $q7 = Pick-One (Get-Weights $cfg.base.q7 $p.boost.q7)
    $q8 = Pick-Multi (Get-Weights $cfg.base.q8 $p.boost.q8)
    $q9 = Pick-Multi (Get-Weights $cfg.base.q9 $p.boost.q9)
    $q10 = ''
    if ($rng.NextDouble() -ge [double]$p.blank) {
      $w = [ordered]@{}
      for ($i = 0; $i -lt $cfg.pool.Count; $i++) {
        $e = $cfg.pool[$i]; $wt = 1.0
        foreach ($t in $e.tags) { if (@($p.themes) -contains $t) { $wt = 6.0 } }
        if ($used.ContainsKey($i)) { $wt = $wt * 0.25 }
        $w[[string]$i] = $wt
      }
      $pi = [int](Pick-One $w)
      $used[$pi] = 1
      $q10 = [string]$cfg.quotePrefix + [string]$cfg.pool[$pi].t
    }
    $a = New-Object System.Collections.ArrayList
    # explicit Add keeps the multi-select answers as nested arrays (a plain @(...) would flatten them)
    [void]$a.Add($q1); [void]$a.Add($q2); [void]$a.Add($q3); [void]$a.Add($q4); [void]$a.Add($q5)
    [void]$a.Add($q6); [void]$a.Add($q7); [void]$a.Add($q8); [void]$a.Add($q9); [void]$a.Add($q10)
    [void]$records.Add([ordered]@{ no = 0; persona = [string]$p.name; a = $a })
  }
}
# shuffle (Fisher-Yates) so personas are interleaved, then number 1..N
for ($i = $records.Count - 1; $i -gt 0; $i--) {
  $j = $rng.Next(0, $i + 1)
  $tmp = $records[$i]; $records[$i] = $records[$j]; $records[$j] = $tmp
}
for ($i = 0; $i -lt $records.Count; $i++) { $records[$i]['no'] = $i + 1 }

# Serialize by hand: ConvertTo-Json (PS 5.1) turns one-item arrays into plain strings, but multi-select answers must stay arrays.
function ConvertTo-JsonString($s) { return (ConvertTo-Json -InputObject ([string]$s) -Compress) }
$rowsJson = foreach ($r in $records) {
  $items = foreach ($v in $r['a']) {
    if ($v -is [array]) { '[' + ((@($v) | ForEach-Object { ConvertTo-JsonString $_ }) -join ',') + ']' } else { ConvertTo-JsonString $v }
  }
  '{"no":' + $r['no'] + ',"persona":' + (ConvertTo-JsonString $r['persona']) + ',"a":[' + ($items -join ',') + ']}'
}
$json = '[' + ($rowsJson -join ',') + ']'
$dest = Join-Path $root $Out
[IO.File]::WriteAllText($dest, $json, $utf8)
Write-Output ('wrote ' + $dest + ' rows=' + $records.Count + ' seed=' + $cfg.seed)
