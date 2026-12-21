# Reads clips.json (id,text,voice) with the Windows Korean voice (Heami) and writes raw_<id>.wav.
# Per-sentence pitch and pauses (SSML) make it sound less robotic. calm: low/soft/long pauses. cute: high/bright/short pauses.
# Usage: powershell -File tts.ps1 clips.json  (runs offline; nothing is sent out)
param([string]$ClipsFile = "clips.json")
Add-Type -AssemblyName System.Speech
$clips = Get-Content -Raw -Encoding UTF8 $ClipsFile | ConvertFrom-Json
$out = (Get-Location).Path
function Esc([string]$t) { [System.Security.SecurityElement]::Escape($t) }
foreach ($c in $clips) {
  $parts = [regex]::Split([string]$c.text, '(?<=[\.\!\?,])\s*') | Where-Object { $_ -ne '' }
  $sb = ''
  foreach ($p in $parts) {
    $last = $p.Substring($p.Length - 1)
    if ($c.voice -eq 'cute') {
      $pitch = if ($last -eq '!') { '+24%' } elseif ($last -eq ',') { '+12%' } elseif ($last -eq '?') { '+26%' } else { '+16%' }
      $range = '+40%'; $rate = '+0%'
      $brk = if ($last -in '.', '!', '?') { '220ms' } else { '90ms' }
    } else {
      $pitch = if ($last -eq ',') { '-1%' } else { '-4%' }
      $range = '-15%'; $rate = '+0%'
      $brk = if ($last -in '.', '!', '?') { '260ms' } else { '110ms' }
    }
    $sb += "<prosody pitch=`"$pitch`" range=`"$range`" rate=`"$rate`">$(Esc $p)</prosody><break time=`"$brk`"/>"
  }
  $ssml = "<speak version=`"1.0`" xmlns=`"http://www.w3.org/2001/10/synthesis`" xml:lang=`"ko-KR`">$sb</speak>"
  $s = New-Object System.Speech.Synthesis.SpeechSynthesizer
  $s.SelectVoice("Microsoft Heami Desktop")
  $s.SetOutputToWaveFile((Join-Path $out ("raw_{0}.wav" -f $c.id)))
  $s.SpeakSsml($ssml)
  $s.Dispose()
}
"ok " + $clips.Count
