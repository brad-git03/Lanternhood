$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$framework = Join-Path $env:WINDIR 'Microsoft.NET/Framework/v4.0.30319'
$compiler = Join-Path $framework 'csc.exe'
if (-not (Test-Path -LiteralPath $compiler)) {
    throw 'The Windows .NET Framework C# compiler was not found.'
}

$launcherPath = Join-Path $projectRoot 'Mobile Preview.exe'
& $compiler /nologo /target:winexe /optimize+ /reference:System.Windows.Forms.dll /reference:System.Drawing.dll "/out:$launcherPath" (Join-Path $PSScriptRoot 'MobilePreviewLauncher.cs')
if ($LASTEXITCODE -ne 0) { throw 'Mobile Preview launcher compilation failed.' }
Get-Item -LiteralPath $launcherPath
