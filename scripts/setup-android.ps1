param([string]$AndroidSdk = $env:ANDROID_HOME)

$ErrorActionPreference = 'Stop'
if (!$AndroidSdk) { $AndroidSdk = $env:ANDROID_SDK_ROOT }
if (!$AndroidSdk) { $AndroidSdk = Join-Path $env:LOCALAPPDATA 'Android/Sdk' }
$null = Get-Command java.exe, javac.exe -ErrorAction Stop
$manager = Join-Path $AndroidSdk 'cmdline-tools/latest/bin/sdkmanager.bat'
if (!(Test-Path -LiteralPath (Join-Path $AndroidSdk 'platforms/android-35/android.jar')) -or
    !(Test-Path -LiteralPath (Join-Path $AndroidSdk 'build-tools/35.0.0/aapt2.exe')) -or
    !(Test-Path -LiteralPath (Join-Path $AndroidSdk 'platform-tools/adb.exe'))) {
    if (!(Test-Path -LiteralPath $manager)) { throw 'Install Android SDK Command-line Tools (latest) first.' }
    & $manager "--sdk_root=$AndroidSdk" 'platform-tools' 'platforms;android-35' 'build-tools;35.0.0'
    if ($LASTEXITCODE -ne 0) { throw "sdkmanager failed with exit code $LASTEXITCODE" }
}
Write-Host "Android SDK ready at $AndroidSdk"
