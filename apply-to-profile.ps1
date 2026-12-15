param(
    [string]$Target = (Join-Path $env:USERPROFILE '.dsh\profiles\desktop\node_modules\dsh-usage-chart')
)
# Sync this local fork's changed browser/host bundles + sources into the installed
# profile package. Then reload `include:dsh-usage-chart` (plugin_manager) or
# restart DSH. The original 1.2.0 package is kept at ..\usage-chart-backup-1.2.0.
$ErrorActionPreference = 'Stop'
if (-not (Test-Path (Join-Path $Target 'package.json'))) {
    throw "Target does not look like the installed dsh-usage-chart: $Target"
}
$files = @(
    'src\client\display.ts',
    'src\client\chart\RoundBars.tsx',
    'src\client\UsageIndicator.tsx',
    'src\client\UsagePanel.tsx',
    'src\client\i18n.ts',
    'src\client\styles.ts',
    'src\pricing\source.ts',
    'lib\client.js',
    'lib\client.js.map',
    'lib\index.js',
    'lib\index.js.map'
)
foreach ($rel in $files) {
    $from = Join-Path $PSScriptRoot $rel
    $to = Join-Path $Target $rel
    if (-not (Test-Path $from)) { throw "Missing local file: $from" }
    New-Item -ItemType Directory -Force -Path (Split-Path $to) | Out-Null
    Copy-Item -LiteralPath $from -Destination $to -Force
}
Write-Host "Copied $($files.Count) files to $Target"
Write-Host 'Now reload the plugin (plugin_manager set_plugin include:dsh-usage-chart enabled=true) or refresh DSH.'
