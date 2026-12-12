param([Parameter(Mandatory=$true)][ValidatePattern('^candidate-[0-9]+$')][string]$Revision)
$ErrorActionPreference='Stop'
$src='C:/Dev/presence-realm-upgrade'
$dest=Join-Path $PSScriptRoot $Revision
if(Test-Path -LiteralPath $dest){throw "Revision directory already exists"}
$runtime='presence-app/runtimes/realm'
New-Item -ItemType Directory -Force -Path "$dest/$runtime","$dest/flora-fauna/backend/app/services" | Out-Null
foreach ($name in 'dist','client','assets','server','shared','integrations','scripts','worlds','contracts','package.json','package-lock.json') {
  Copy-Item -Recurse -LiteralPath "$src/$runtime/$name" -Destination "$dest/$runtime"
}
Copy-Item -LiteralPath "$src/flora-fauna/backend/app/services/presence_experience_manifest.py" -Destination "$dest/flora-fauna/backend/app/services/"
$rows=Get-ChildItem -File -Recurse $dest | Sort-Object FullName | ForEach-Object {
 [ordered]@{path=$_.FullName.Substring($dest.Length+1).Replace('\','/');sha256=(Get-FileHash -LiteralPath $_.FullName).Hash.ToLowerInvariant()}
}
$rows | ConvertTo-Json -Depth 3 | Set-Content -Encoding utf8 "$dest/fingerprint.json"
(Get-FileHash -LiteralPath "$dest/fingerprint.json").Hash
python "$dest/$runtime/scripts/manifest.py" verify
