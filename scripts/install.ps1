param(
  [switch]$PrintTarget
)

$ErrorActionPreference = 'Stop'

if (-not $env:APPDATA) {
  throw 'APPDATA environment variable is not set.'
}

$RepoDir = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$FerdiumDevDir = Join-Path $env:APPDATA 'Ferdium\recipes\dev'
$TargetLink = Join-Path $FerdiumDevDir 'asana-harvest'

if ($PrintTarget) {
  Write-Output $TargetLink
  exit 0
}

New-Item -ItemType Directory -Path $FerdiumDevDir -Force | Out-Null

if (Test-Path -LiteralPath $TargetLink) {
  $Existing = Get-Item -LiteralPath $TargetLink -Force
  if ($Existing.LinkType -eq 'SymbolicLink' -or $Existing.LinkType -eq 'Junction') {
    $Existing.Delete()
  } else {
    throw "Refusing to overwrite existing non-link: $TargetLink"
  }
}

New-Item -ItemType Junction -Path $TargetLink -Target $RepoDir | Out-Null
Write-Output "Linked $TargetLink -> $RepoDir"
Write-Output "Restart Ferdium and add 'Asana + Harvest' from Custom / Development recipes."
