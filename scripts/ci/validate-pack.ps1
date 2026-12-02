[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Archive,
    [Parameter(Mandatory)][string]$OriginalApp,
    [Parameter(Mandatory)][string]$Version
)
$ErrorActionPreference = 'Stop'
if ($Version -notmatch '^\d+\.\d+\.\d+$') { throw 'Invalid package version' }
$work = Join-Path ([IO.Path]::GetTempPath()) ('validate-desktop-' + [guid]::NewGuid().ToString('N'))
$fixture = New-Item -ItemType Directory -Path "$work/fixture/app-$Version/resources/app" -Force
Expand-Archive -LiteralPath $Archive -DestinationPath "$work/unpacked"
$package = "$work/unpacked/app-$Version"
$manifest = Get-Content "$package/manifest.json" -Raw -Encoding UTF8 | ConvertFrom-Json
if ($manifest.version -ne $Version) { throw 'ZIP version mismatch' }
foreach ($file in 'package.json','main.js','renderer.js') {
    Copy-Item -LiteralPath (Join-Path $OriginalApp $file) -Destination $fixture.FullName
}
function Assert-Files([string]$directory, [string]$kind) {
    foreach ($file in 'main.js','renderer.js') {
        if ((Get-FileHash -LiteralPath (Join-Path $directory $file)).Hash -ne $manifest.files.$file.$kind) {
            throw "Unexpected $kind for $file"
        }
    }
}
Assert-Files $fixture.FullName originalSha256
& "$package/install.ps1" -AppPath $fixture.FullName
Assert-Files $fixture.FullName translatedSha256
& "$package/install.ps1" -AppPath $fixture.FullName
Assert-Files "$($fixture.FullName)/.zh-cn-backup" originalSha256
& "$package/restore.ps1" -AppPath $fixture.FullName
Assert-Files $fixture.FullName originalSha256
