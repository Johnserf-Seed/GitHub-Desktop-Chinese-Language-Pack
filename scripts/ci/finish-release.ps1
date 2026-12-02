[CmdletBinding()]
param([Parameter(Mandatory)][ValidatePattern('^\d+\.\d+\.\d+$')][string]$Version)
$ErrorActionPreference = 'Stop'
$tag = "v$Version"
$package = "app-$Version"
$name = "GitHubDesktop-$Version-zh-CN.zip"
$zip = Join-Path 'dist' $name
# Reconciliation may run after documentation or workflows changed on main.
git fetch origin "refs/tags/${tag}:refs/tags/${tag}"
if ($LASTEXITCODE -ne 0) { throw 'Missing release tag' }
git diff --quiet $tag HEAD -- $package
if ($LASTEXITCODE -ne 0) { throw 'Tagged package differs from main' }
if (-not (Test-Path -LiteralPath $zip)) {
    New-Item -ItemType Directory -Path dist -Force | Out-Null
    Compress-Archive -LiteralPath $package -DestinationPath $zip
}
$view = gh release view $tag --json isDraft,assets 2>&1
if ($LASTEXITCODE -eq 0) {
    $release = ($view | Out-String) | ConvertFrom-Json
    if (-not $release.isDraft) {
        if (-not ($release.assets | Where-Object { $_.name -eq $name -and $_.state -eq 'uploaded' })) { throw 'Published asset is missing' }
        return
    }
} else {
    if (($view | Out-String) -notmatch 'release not found|HTTP 404') { throw ($view | Out-String) }
    $notes = Join-Path $env:RUNNER_TEMP 'release-notes.md'
    "适用于 GitHub Desktop $Version（Windows x64）。下载 $name 并解压，退出 GitHub Desktop 后双击 $package/install.cmd。需要恢复英文时，运行同一目录中的 restore.cmd。" | Set-Content -LiteralPath $notes -Encoding utf8
    gh release create $tag --verify-tag --draft --title "GitHub Desktop $Version 简体中文汉化包" --notes-file $notes
    if ($LASTEXITCODE -ne 0) { throw 'Failed to create release draft' }
}
gh release upload $tag $zip --clobber
if ($LASTEXITCODE -ne 0) { throw 'Release upload failed' }
$assets = gh release view $tag --json assets | ConvertFrom-Json
$asset = @($assets.assets | Where-Object { $_.name -eq $name -and $_.state -eq 'uploaded' })
if ($asset.Count -ne 1 -or $asset[0].digest -ne ('sha256:' + (Get-FileHash -LiteralPath $zip).Hash)) {
    throw 'Uploaded attachment checksum mismatch'
}
gh release edit $tag --draft=false --latest
if ($LASTEXITCODE -ne 0) { throw 'Failed to publish the verified attachment' }
