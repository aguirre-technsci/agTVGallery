# Gera dist\agTVGallery.wgt (zip com config.xml na raiz do pacote). Windows PowerShell 5.1+ ou PowerShell 7.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$raiz = Split-Path -Parent $PSScriptRoot
$src  = Join-Path $raiz 'src'
$dist = Join-Path $raiz 'dist'
$saida = Join-Path $dist 'agTVGallery.wgt'
New-Item -ItemType Directory -Force $dist | Out-Null
if (Test-Path $saida) { Remove-Item $saida }
$zip = [System.IO.Compression.ZipFile]::Open($saida, 'Create')
try {
  Get-ChildItem $src -Recurse -File | ForEach-Object {
    $nome = $_.FullName.Substring($src.Length + 1).Replace('\', '/')   # barras normais dentro do zip
    [void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $_.FullName, $nome)
  }
} finally { $zip.Dispose() }
Write-Host "Gerado: $saida"
