param(
    [ValidateSet('All', 'Windows', 'Android')][string]$Platform = 'All',
    [string]$AndroidSdk = $env:ANDROID_HOME,
    [string]$NodeLicense
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$build = Join-Path $root '.build'
$output = Join-Path $root 'dist'
New-Item -ItemType Directory -Force $build, $output | Out-Null

function Invoke-Checked {
    param([string]$Executable, [string[]]$Arguments)
    & $Executable @Arguments
    if ($LASTEXITCODE -ne 0) { throw "${Executable} failed with exit code $LASTEXITCODE" }
}

function Remove-BuildStage {
    param([string]$Stage, [string]$Parent)
    $full = (Resolve-Path -LiteralPath $Stage).Path
    $directory = (Resolve-Path -LiteralPath $Parent).Path.TrimEnd('\', '/')
    if ((Split-Path -Parent $full) -ne $directory -or (Split-Path -Leaf $full) -notmatch '^papanda-[0-9a-f]{32}$') {
        throw 'Unexpected build staging path.'
    }
    Remove-Item -LiteralPath $full -Recurse -Force
}

function Confirm-SharedAssets {
    param([string]$Archive, [string]$Prefix)
    $appDir = Join-Path $root 'app'
    $zip = [System.IO.Compression.ZipFile]::OpenRead($Archive)
    try {
        foreach ($file in Get-ChildItem -LiteralPath $appDir -Recurse -File) {
            $relative = [System.IO.Path]::GetRelativePath($appDir, $file.FullName).Replace('\', '/')
            $entry = $zip.GetEntry("$Prefix/$relative")
            if (!$entry) { throw "Archive is missing $Prefix/$relative" }
            $stream = $entry.Open()
            try { $actual = (Get-FileHash -InputStream $stream -Algorithm SHA256).Hash }
            finally { $stream.Dispose() }
            if ($actual -ne (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash) {
                throw "Archived $Prefix/$relative differs from the source"
            }
        }
    } finally { $zip.Dispose() }
}

function Build-Windows {
    $node = (Get-Command node.exe -ErrorAction Stop).Source
    $version = & $node --version
    if ($version -notmatch '^v(\d+)\.' -or [int]$Matches[1] -lt 22) { throw 'Node.js 22 or newer is required.' }
    $cpu = & $node -p 'process.arch'
    $stage = Join-Path $build "papanda-$([guid]::NewGuid().ToString('N'))"
    New-Item -ItemType Directory -Force (Join-Path $stage 'platform/windows') | Out-Null
    Copy-Item -LiteralPath (Join-Path $root 'app') -Destination $stage -Recurse
    Copy-Item -LiteralPath (Join-Path $root 'platform/windows/server.mjs') -Destination (Join-Path $stage 'platform/windows')
    $guides = @('START_WINDOWS.bat', 'README.md', 'ARCHITECTURE.md', 'DEVELOPMENT.md',
        'ROADMAP.md', 'TESTS.md', 'CHANGELOG.md') | ForEach-Object { Join-Path $root $_ }
    Copy-Item -LiteralPath $guides -Destination $stage
    $docs = Join-Path $stage 'docs'
    New-Item -ItemType Directory $docs | Out-Null
    Copy-Item -LiteralPath (Join-Path $root 'docs/AUDIT_0.1.md') -Destination $docs

    if ($NodeLicense) {
        $license = (Resolve-Path -LiteralPath $NodeLicense).Path
        if ((Get-Item -LiteralPath $license).Length -lt 10000) { throw 'Supply the full official Node.js LICENSE for the installed Node version.' }
        $runtime = Join-Path $stage 'runtime'
        New-Item -ItemType Directory $runtime | Out-Null
        Copy-Item -LiteralPath $node -Destination (Join-Path $runtime 'node.exe')
        Copy-Item -LiteralPath $license -Destination (Join-Path $runtime 'LICENSE.txt')
    } else {
        Write-Host 'The Windows archive uses an installed Node.js. Pass -NodeLicense to bundle the runtime.'
    }
    $file = Join-Path $output "Papanda-Guitar-0.2.0-Windows-$cpu.zip"
    [System.IO.Compression.ZipFile]::CreateFromDirectory($stage, "$file.tmp")
    Confirm-SharedAssets "$file.tmp" 'app'
    Move-Item -LiteralPath "$file.tmp" -Destination $file -Force
    Remove-BuildStage $stage $build
    Write-Host $file
}

function Build-Android {
    if (!$AndroidSdk) { $AndroidSdk = $env:ANDROID_SDK_ROOT }
    if (!$AndroidSdk) { $AndroidSdk = Join-Path $env:LOCALAPPDATA 'Android/Sdk' }
    $tools = Join-Path $AndroidSdk 'build-tools/35.0.0'
    $androidJar = Join-Path $AndroidSdk 'platforms/android-35/android.jar'
    if (!(Test-Path -LiteralPath $androidJar) -or !(Test-Path -LiteralPath (Join-Path $tools 'aapt2.exe'))) {
        throw 'Install Android SDK packages platforms;android-35 and build-tools;35.0.0, or pass -AndroidSdk.'
    }
    $null = Get-Command javac.exe, jar.exe, keytool.exe -ErrorAction Stop
    # Some SDK Windows executables cannot open a workspace path containing Cyrillic.
    $tempRoot = [System.IO.Path]::GetTempPath()
    $stage = Join-Path $tempRoot "papanda-$([guid]::NewGuid().ToString('N'))"
    $classes = Join-Path $stage 'classes'
    New-Item -ItemType Directory -Force $classes | Out-Null
    try { Build-AndroidPackage $stage $classes $tools $androidJar }
    finally { Remove-BuildStage $stage $tempRoot }
}

function Build-AndroidPackage {
    param([string]$Stage, [string]$Classes, [string]$Tools, [string]$AndroidJar)
    $source = Join-Path $Stage 'android'
    $assets = Join-Path $Stage 'assets'
    Copy-Item -LiteralPath (Join-Path $root 'platform/android') -Destination $source -Recurse
    Copy-Item -LiteralPath (Join-Path $root 'app') -Destination $assets -Recurse
    $res = Join-Path $stage 'resources.zip'
    $unsigned = Join-Path $stage 'unsigned.apk'
    $aligned = Join-Path $stage 'aligned.apk'
    Invoke-Checked (Join-Path $tools 'aapt2.exe') @('compile', '--dir', (Join-Path $source 'res'), '-o', $res)
    Invoke-Checked (Join-Path $tools 'aapt2.exe') @('link', '-I', $androidJar, '--manifest',
        (Join-Path $source 'AndroidManifest.xml'), '-o', $unsigned, $res)
    Invoke-Checked 'javac.exe' @('--release', '8', '-encoding', 'UTF-8', '-cp', $androidJar, '-d', $classes,
        (Join-Path $source 'src/MainActivity.java'))
    $bytecode = @(Get-ChildItem -LiteralPath $classes -Recurse -Filter '*.class' | ForEach-Object { $_.FullName })
    Invoke-Checked (Join-Path $tools 'd8.bat') (@('--min-api', '29', '--lib', $androidJar, '--output', $stage) + $bytecode)
    # jar uses forward slashes in ZIP entry names even on Windows.
    Invoke-Checked 'jar.exe' @('uf', $unsigned, '-C', $stage, 'classes.dex', '-C', $stage, 'assets')
    Invoke-Checked (Join-Path $tools 'zipalign.exe') @('-f', '4', $unsigned, $aligned)
    $key = Join-Path $stage 'papanda-test.jks'
    $persistentKey = Join-Path $build 'papanda-test.jks'
    if (Test-Path -LiteralPath $persistentKey) {
        Copy-Item -LiteralPath $persistentKey -Destination $key
    } else {
        Invoke-Checked 'keytool.exe' @('-genkeypair', '-keystore', $key, '-storepass', 'android',
            '-keypass', 'android', '-alias', 'papanda-test', '-keyalg', 'RSA', '-keysize', '2048',
            '-validity', '10000', '-dname', 'CN=Papanda Guitar Test', '-noprompt')
        Copy-Item -LiteralPath $key -Destination $persistentKey
    }
    $signed = Join-Path $stage 'signed.apk'
    Invoke-Checked (Join-Path $tools 'apksigner.bat') @('sign', '--ks', $key, '--ks-key-alias', 'papanda-test',
        '--ks-pass', 'pass:android', '--key-pass', 'pass:android', '--out', $signed, $aligned)
    Invoke-Checked (Join-Path $tools 'apksigner.bat') @('verify', '--min-sdk-version', '29', '--verbose', $signed)
    Confirm-SharedAssets $signed 'assets'
    $file = Join-Path $output 'Papanda-Guitar-0.2.0-Android.apk'
    Move-Item -LiteralPath $signed -Destination $file -Force
    Write-Host $file
}

if ($Platform -ne 'Android') { Build-Windows }
if ($Platform -ne 'Windows') { Build-Android }
Get-ChildItem -LiteralPath $output -File | Get-FileHash -Algorithm SHA256
