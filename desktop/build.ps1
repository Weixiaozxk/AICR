param([switch]$SideBySide)
$output = if ($SideBySide) { 'dist\BoardLens-1.5.1.exe' } else { 'dist\AICR.exe' }
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot)
$build = New-Item -ItemType Directory -Force .build
New-Item -ItemType Directory -Force dist | Out-Null
$node = (Get-Command node.exe).Source
$version = & $node -v
if ((& $node -p process.arch) -ne 'x64') { throw 'Expected x64 Node.js' }
$license = "$build/node-$version-LICENSE.txt"
if (!(Test-Path $license)) {
    Invoke-WebRequest "https://raw.githubusercontent.com/nodejs/node/$version/LICENSE" -OutFile $license
}
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
Add-Type -AssemblyName System.Drawing
$bundle = "$build\bundle.zip"
$stream = [IO.File]::Create($bundle)
$zip = [IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Create)
function Add-BundleFile($file,$name) {
    [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,(Resolve-Path $file).Path,$name) | Out-Null
}
try {
    Add-BundleFile $node 'node.exe'
    Add-BundleFile $license 'node-LICENSE.txt'
    Add-BundleFile LICENSE 'LICENSE.txt'
    foreach ($file in 'ui.mjs','review.mjs','index.html','product.css','pipeline.mjs','pipeline.js','local-ci.mjs','environment.mjs','folder.mjs','delivery.mjs','workspace.js') { Add-BundleFile "review/$file" "review/$file" }
    Get-ChildItem review/rules/*.json | ForEach-Object { Add-BundleFile $_.FullName "review/rules/$($_.Name)" }
} finally { $zip.Dispose(); $stream.Dispose() }

$bitmap = [Drawing.Bitmap]::new(64,64)
$g = [Drawing.Graphics]::FromImage($bitmap)
$g.SmoothingMode = 'AntiAlias'
$g.Clear([Drawing.Color]::FromArgb(49,95,235))
$pen = [Drawing.Pen]::new([Drawing.Color]::White,5)
$g.DrawLines($pen,[Drawing.Point[]]@('21,17','7,32','21,47'))
$g.DrawLines($pen,[Drawing.Point[]]@('43,17','57,32','43,47'))
$g.DrawLine($pen,37,11,27,53)
$icon = [Drawing.Icon]::FromHandle($bitmap.GetHicon())
$out = [IO.File]::Create("$build\app.ico")
$icon.Save($out)
$out.Dispose()
$icon.Dispose()
$g.Dispose()
$bitmap.Dispose()
$pen.Dispose()
& "$env:WINDIR/Microsoft.NET/Framework64/v4.0.30319/csc.exe" /nologo /target:winexe /platform:x64 /codepage:65001 /optimize+ "/out:$output" "/win32icon:$build\app.ico" "/resource:$bundle,bundle" /reference:System.IO.Compression.dll /reference:System.IO.Compression.FileSystem.dll desktop\AICR.cs
if ($LASTEXITCODE) { throw 'Compilation failed' }
Get-Item $output
