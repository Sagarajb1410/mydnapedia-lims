# Sets up the live MyDNAPedia LIMS on a Windows Server (2016, 2019, 2022 or 2025).
# Start it with SETUP-WINDOWS-SERVER.bat (right-click, Run as administrator) from
# the unzipped LIMS folder. It:
#   1. installs Node.js 22 if needed,
#   2. copies the LIMS to C:\MyDNAPedia\app (data lives in C:\MyDNAPedia\data),
#   3. installs Caddy, which gets and renews the https certificate on its own,
#   4. starts both when the server boots, and restarts them if they stop,
#   5. opens ports 80 and 443 in Windows Firewall,
#   6. shows the first admin sign-in,
#   7. optionally runs a demo copy with dummy data at its own address
#      (for example demo.mydnapedia.org), fully separate from the real data.
# Running it again is safe: it keeps the data and only updates the program.
param(
  [string]$Domain = '',
  [string]$AdminEmail = '',
  [string]$DemoDomain = '',
  [string]$Root = 'C:\MyDNAPedia'
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

function Step($n, $text) { Write-Host ''; Write-Host "== $n/7 $text" -ForegroundColor Cyan }
function Fail($text) { Write-Host ''; Write-Host "  $text" -ForegroundColor Red; Write-Host ''; exit 1 }

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) { Fail 'Please right-click SETUP-WINDOWS-SERVER.bat and choose "Run as administrator".' }

$Src = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
if (-not (Test-Path (Join-Path $Src 'src\server.js'))) { Fail 'Run this from inside the unzipped LIMS folder (deploy\windows).' }

$App = Join-Path $Root 'app'
$Data = Join-Path $Root 'data'
$DemoData = Join-Path $Root 'demo-data'
$CaddyDir = Join-Path $Root 'caddy'
$SettingsFile = Join-Path $Root 'settings.txt'

# Earlier answers are kept, so an update needs no typing.
$saved = @{}
if (Test-Path $SettingsFile) {
  foreach ($line in Get-Content $SettingsFile) { if ($line -match '^([A-Z_]+)=(.*)$') { $saved[$Matches[1]] = $Matches[2] } }
}
if (-not $Domain -and $saved['DOMAIN']) {
  # The address can be changed here (for example to a new IP); Enter keeps it.
  Write-Host ''
  $typed = Read-Host "  Address people use: $($saved['DOMAIN'])   (press Enter to keep it, or type a new one)"
  $Domain = if ($typed.Trim()) { $typed } else { $saved['DOMAIN'] }
}
if (-not $AdminEmail) { $AdminEmail = $saved['ADMIN_EMAIL'] }
$askDemo = -not $DemoDomain -and -not $saved.ContainsKey('DEMO_DOMAIN')
if (-not $DemoDomain) { $DemoDomain = $saved['DEMO_DOMAIN'] }
# Changing between a web address and an IP asks about the demo again.
# Plain http: an IP (optionally with :port), or any name with a :port.
$HttpPattern = '^(\d{1,3}(\.\d{1,3}){3}(:\d{1,5})?|[a-z0-9-]+(\.[a-z0-9-]+)+:\d{1,5})$'
$wasIp = ($saved['DOMAIN'] -match $HttpPattern)
if ($saved['DOMAIN'] -and $Domain -and $wasIp -ne (($Domain -replace '^https?://', '' -replace '/.*$', '').Trim().ToLower() -match $HttpPattern)) {
  $DemoDomain = ''; $askDemo = $true
}
if (-not $Domain) {
  Write-Host ''
  Write-Host '  The address people will use:' -ForegroundColor Yellow
  Write-Host '   - a web address such as  lims.mydnapedia.org  (secure https, reachable from anywhere;' -ForegroundColor Yellow
  Write-Host '     its DNS "A" record must already point to this server''s public IP address), or' -ForegroundColor Yellow
  Write-Host '   - this server''s IP such as  10.20.30.2 , or an IP or name with a port such as  admin.mydnapedia.org:8080' -ForegroundColor Yellow
  Write-Host '     (plain http, not encrypted: meant for an office network or VPN).' -ForegroundColor Yellow
  $Domain = Read-Host '  Address'
}
$Domain = ($Domain -replace '^https?://', '' -replace '/.*$', '').Trim().ToLower()
# An IP address (with an optional :port), or a name with a :port such as
# admin.mydnapedia.org:8080, means plain http on that port, no certificate.
$IpMode = $Domain -match $HttpPattern
$WebPort = 80
if ($IpMode) {
  $IpHost = $Domain.Split(':')[0]
  if ($Domain.Contains(':')) { $WebPort = [int]$Domain.Split(':')[1] }
  if ($IpHost -match '^\d{1,3}(\.\d{1,3}){3}$') { foreach ($part in $IpHost.Split('.')) { if ([int]$part -gt 255) { Fail "`"$Domain`" is not an IP address." } } }
  if ($WebPort -lt 1 -or $WebPort -gt 65535) { Fail "`"$WebPort`" is not a port number." }
  if ($WebPort -eq 80) { $Domain = $IpHost }
  $DemoWebPort = if ($WebPort -eq 8081) { 8082 } else { 8081 }
} elseif ($Domain -notmatch '^[a-z0-9-]+(\.[a-z0-9-]+)+$') { Fail "`"$Domain`" is not a web address like lims.mydnapedia.org or an IP like 10.20.30.2" }
$Scheme = if ($IpMode) { 'http' } else { 'https' }
if (-not $AdminEmail) { $AdminEmail = Read-Host '  Your email (the first admin sign-in)' }
$AdminEmail = $AdminEmail.Trim()
if ($AdminEmail -notmatch '^[^@\s]+@[^@\s]+\.[^@\s]+$') { Fail "`"$AdminEmail`" is not an email address." }
if ($askDemo) {
  Write-Host ''
  Write-Host '  Optional: a demo copy with dummy data, for training and showing partners.' -ForegroundColor Yellow
  if ($IpMode) {
    $yes = Read-Host "  Add a demo copy at http://${IpHost}:$DemoWebPort ? (y/N)"
    $DemoDomain = if ($yes -match '^\s*y') { "${IpHost}:$DemoWebPort" } else { '' }
  } else {
    Write-Host '  Its address needs its own DNS "A" record to this server, for example  demo.mydnapedia.org' -ForegroundColor Yellow
    $DemoDomain = Read-Host '  Demo address (press Enter for no demo)'
  }
}
if (-not $DemoDomain) { $DemoDomain = '' }
$DemoDomain = ($DemoDomain -replace '^https?://', '' -replace '/.*$', '').Trim().ToLower()
if ($IpMode -and $DemoDomain) { $DemoDomain = "${IpHost}:$DemoWebPort" }
if (-not $IpMode -and $DemoDomain -and $DemoDomain -notmatch '^[a-z0-9-]+(\.[a-z0-9-]+)+$') { Fail "`"$DemoDomain`" is not a web address like demo.mydnapedia.org" }
if ($DemoDomain -and $DemoDomain -eq $Domain) { Fail 'The demo needs a different address from the real LIMS.' }

# ---------------------------------------------------------------------------
Step 1 'Node.js 22'
function NodeOk {
  $node = Get-Command node -ErrorAction SilentlyContinue
  if (-not $node) { return $false }
  $v = (& node -p 'process.versions.node').Trim().Split('.')
  return ([int]$v[0] -gt 22) -or ([int]$v[0] -eq 22 -and [int]$v[1] -ge 13)
}
if (-not (NodeOk)) {
  $index = Invoke-RestMethod 'https://nodejs.org/dist/index.json'
  $rel = $index | Where-Object { $_.lts -and $_.version -like 'v22.*' } | Select-Object -First 1
  if (-not $rel) { Fail 'Could not find Node.js 22 on nodejs.org. Install the LTS version from https://nodejs.org by hand, then run this again.' }
  $msi = Join-Path $env:TEMP "node-$($rel.version)-x64.msi"
  Write-Host "  Downloading Node.js $($rel.version)..."
  Invoke-WebRequest "https://nodejs.org/dist/$($rel.version)/node-$($rel.version)-x64.msi" -OutFile $msi
  Start-Process msiexec.exe -ArgumentList "/i `"$msi`" /qn /norestart" -Wait
  $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
  if (-not (NodeOk)) { Fail 'Node.js did not install. Install the LTS version from https://nodejs.org by hand, then run this again.' }
}
$NodeExe = (Get-Command node).Source
Write-Host "  Node.js $(& node -p 'process.versions.node') at $NodeExe"

# ---------------------------------------------------------------------------
Step 2 'A free port for the LIMS'
# Windows can reserve ports (Hyper-V, WSL, Docker). Pick one it allows and nothing uses.
function PortFree($p) {
  $reserved = cmd /c "netsh int ipv4 show excludedportrange protocol=tcp 2>nul" | ForEach-Object {
    if ($_ -match '^\s*(\d+)\s+(\d+)') { @{ a = [int]$Matches[1]; b = [int]$Matches[2] } }
  }
  foreach ($r in $reserved) { if ($p -ge $r.a -and $p -le $r.b) { return $false } }
  $used = Get-NetTCPConnection -State Listen -LocalPort $p -ErrorAction SilentlyContinue
  return -not $used
}
$Port = 0
if ($saved['PORT']) { $Port = [int]$saved['PORT'] }
# An earlier install is stopped first (the task, then the programs it started).
foreach ($t in 'MyDNAPedia LIMS', 'MyDNAPedia Demo', 'MyDNAPedia Caddy') {
  if (Get-ScheduledTask -TaskName $t -ErrorAction SilentlyContinue) { Stop-ScheduledTask -TaskName $t -ErrorAction SilentlyContinue }
}
Get-CimInstance Win32_Process -Filter "Name='cmd.exe' OR Name='node.exe' OR Name='caddy.exe'" | Where-Object {
  ($_.CommandLine -like '*run-lims.cmd*') -or ($_.CommandLine -like '*run-demo.cmd*') -or ($_.CommandLine -like '*run-caddy.cmd*') -or
  ($_.CommandLine -like '*src\server.js*' -and $_.CommandLine -notlike '*--open*') -or ($_.ExecutablePath -like "$Root\*")
} | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Start-Sleep -Seconds 2
$public = if ($IpMode) { @($WebPort, $DemoWebPort) } else { @(80, 443) }
# The web ports must be free. Another program (TSplus, IIS, or a LIMS test copy
# started by hand) holding them would stop Caddy, so say which one and stop here.
$needFree = if ($IpMode) { @($WebPort) + $(if ($DemoDomain) { @($DemoWebPort) } else { @() }) } else { @(80, 443) }
foreach ($p in $needFree) {
  $holder = Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($holder) {
    $proc = Get-Process -Id $holder.OwningProcess -ErrorAction SilentlyContinue
    $what = if ($proc) { "$($proc.ProcessName) (process $($proc.Id))" } else { "process $($holder.OwningProcess)" }
    Fail "Port $p is already used by $what. Close that program or move it to another port (for TSplus: Admin Tool, Web, Web Server), then run this again."
  }
}
if (-not $Port -or ($public -contains $Port) -or -not (PortFree $Port)) {
  $Port = 0
  foreach ($p in 8080, 8088, 8800, 9090, 4300, 5080, 18080, 28080) { if (($public -notcontains $p) -and (PortFree $p)) { $Port = $p; break } }
  if (-not $Port) { Fail 'No free port found for the LIMS.' }
}
Write-Host "  The LIMS will listen on 127.0.0.1:$Port (only Caddy talks to it)."
$DemoPort = 0
if ($DemoDomain) {
  if ($saved['DEMO_PORT'] -and [int]$saved['DEMO_PORT'] -ne $Port -and ($public -notcontains [int]$saved['DEMO_PORT']) -and (PortFree ([int]$saved['DEMO_PORT']))) { $DemoPort = [int]$saved['DEMO_PORT'] }
  else { foreach ($p in 8090, 8099, 8899, 9091, 4301, 5081, 18081, 28081) { if ($p -ne $Port -and ($public -notcontains $p) -and (PortFree $p)) { $DemoPort = $p; break } } }
  if (-not $DemoPort) { Fail 'No free port found for the demo.' }
  Write-Host "  The demo will listen on 127.0.0.1:$DemoPort."
}

# ---------------------------------------------------------------------------
Step 3 'The LIMS program'
New-Item -ItemType Directory -Force -Path $Root, $App, $Data, $CaddyDir | Out-Null
if ((Test-Path (Join-Path $Data 'lims.sqlite')) -and (Test-Path (Join-Path $App 'src\backup.js'))) {
  # Updating: today's backup is written first, with the version being replaced.
  $env:DATA_DIR = $Data
  & $NodeExe --no-warnings (Join-Path $App 'src\backup.js')
  if ($LASTEXITCODE -ne 0) { Fail 'The backup before updating failed, so nothing was changed. Send a photo of this window to Claude.' }
  Remove-Item Env:DATA_DIR
}
if ((Resolve-Path $Src).Path.TrimEnd('\') -ne (Resolve-Path $App).Path.TrimEnd('\')) {
  # /MIR keeps the program identical to the zip; data is outside it and never touched.
  robocopy $Src $App /MIR /XD data data-own node_modules .git /NFL /NDL /NJH /NJS /NP | Out-Null
  if ($LASTEXITCODE -ge 8) { Fail "Copying the program to $App failed (robocopy code $LASTEXITCODE)." }
}
# Only administrators and the system may read client data.
icacls $Data /inheritance:r /grant:r 'SYSTEM:(OI)(CI)F' 'Administrators:(OI)(CI)F' | Out-Null

@"
DOMAIN=$Domain
ADMIN_EMAIL=$AdminEmail
PORT=$Port
DEMO_DOMAIN=$DemoDomain
DEMO_PORT=$DemoPort
"@ | Set-Content -Encoding ASCII $SettingsFile

$runLims = Join-Path $Root 'run-lims.cmd'
@"
@echo off
rem Started by the "MyDNAPedia LIMS" scheduled task. Do not edit; run the setup again instead.
set LIMS_STAGE=live
set HOST=127.0.0.1
set PORT=$Port
set DATA_DIR=$Data
set STORAGE=local
set FIRST_ADMIN_EMAIL=$AdminEmail
set PUBLIC_URL=${Scheme}://$Domain
set SECURE_COOKIES=$(if ($IpMode) { '0' } else { '1' })
cd /d "$App"
rem If the LIMS ever stops, it is started again after 5 seconds.
:again
"$NodeExe" --no-warnings src\server.js >> "$Data\lims.log" 2>&1
ping -n 6 127.0.0.1 >nul
goto again
"@ | Set-Content -Encoding ASCII $runLims

$runDemo = Join-Path $Root 'run-demo.cmd'
if ($DemoDomain) {
  New-Item -ItemType Directory -Force -Path $DemoData | Out-Null
@"
@echo off
rem Started by the "MyDNAPedia Demo" scheduled task: dummy data only, separate from the real LIMS.
set HOST=127.0.0.1
set PORT=$DemoPort
set DATA_DIR=$DemoData
set STORAGE=local
set SECURE_COOKIES=$(if ($IpMode) { '0' } else { '1' })
set NIGHTLY_BACKUP=0
set PUBLIC_URL=${Scheme}://$DemoDomain
cd /d "$App"
:again
"$NodeExe" --no-warnings src\server.js --demo >> "$DemoData\demo.log" 2>&1
ping -n 6 127.0.0.1 >nul
goto again
"@ | Set-Content -Encoding ASCII $runDemo
}

# ---------------------------------------------------------------------------
Step 4 $(if ($IpMode) { 'Caddy (passes the office network address to the LIMS)' } else { 'Caddy (https certificate, fetched and renewed automatically)' })
$CaddyExe = Join-Path $CaddyDir 'caddy.exe'
if (-not (Test-Path $CaddyExe)) {
  Write-Host '  Downloading Caddy...'
  Invoke-WebRequest 'https://caddyserver.com/api/download?os=windows&arch=amd64' -OutFile $CaddyExe
}
function IpSite($addr, $p) {
  # Office network: plain http, so no https-only header and no certificate.
  "http://$addr {`r`n`tencode gzip`r`n`trequest_body {`r`n`t`tmax_size 60MB`r`n`t}`r`n`theader {`r`n`t`tX-Frame-Options `"SAMEORIGIN`"`r`n`t`tReferrer-Policy `"same-origin`"`r`n`t}`r`n`treverse_proxy 127.0.0.1:$p`r`n}`r`n"
}
if ($IpMode) {
  $caddyfile = IpSite $Domain $Port
  if ($DemoDomain) { $caddyfile = $caddyfile + "`r`n" + (IpSite $DemoDomain $DemoPort) }
} else {
$caddyfile = (Get-Content -Raw (Join-Path $App 'deploy\Caddyfile')).Replace('{DOMAIN}', $Domain).Replace('127.0.0.1:3000', "127.0.0.1:$Port")
if ($DemoDomain) {
  $demoSite = (Get-Content -Raw (Join-Path $App 'deploy\Caddyfile')).Replace('{DOMAIN}', $DemoDomain).Replace('127.0.0.1:3000', "127.0.0.1:$DemoPort")
  $caddyfile = $caddyfile.TrimEnd() + "`r`n`r`n" + $demoSite
}
}
Set-Content -Encoding ASCII (Join-Path $CaddyDir 'Caddyfile') $caddyfile
# Caddy writes its normal messages to the error stream, which Windows PowerShell
# treats as a failure while errors stop the script. Only its exit code counts.
$ErrorActionPreference = 'Continue'
$check = & $CaddyExe validate --config (Join-Path $CaddyDir 'Caddyfile') --adapter caddyfile 2>&1 | ForEach-Object { "$_" }
$checkCode = $LASTEXITCODE
$ErrorActionPreference = 'Stop'
if ($checkCode -ne 0) { $check | Select-Object -Last 5 | ForEach-Object { Write-Host "  $_" }; Fail 'The Caddy settings are not valid. Send a photo of this window to Claude.' }

$runCaddy = Join-Path $Root 'run-caddy.cmd'
@"
@echo off
rem Started by the "MyDNAPedia Caddy" scheduled task. Certificates are kept in $CaddyDir\data.
set XDG_DATA_HOME=$CaddyDir\data
set XDG_CONFIG_HOME=$CaddyDir\config
cd /d "$CaddyDir"
:again
"$CaddyExe" run --config Caddyfile --adapter caddyfile >> "$CaddyDir\caddy.log" 2>&1
ping -n 6 127.0.0.1 >nul
goto again
"@ | Set-Content -Encoding ASCII $runCaddy

# ---------------------------------------------------------------------------
Step 5 'Start on boot, restart if stopped'
function AddTask($name, $cmd) {
  $action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument "/c `"$cmd`""
  $trigger = New-ScheduledTaskTrigger -AtStartup
  $principal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
  $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
    -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew
  Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Force | Out-Null
  Start-ScheduledTask -TaskName $name
}
AddTask 'MyDNAPedia LIMS' $runLims
if ($DemoDomain) { AddTask 'MyDNAPedia Demo' $runDemo }
elseif (Get-ScheduledTask -TaskName 'MyDNAPedia Demo' -ErrorAction SilentlyContinue) { Unregister-ScheduledTask -TaskName 'MyDNAPedia Demo' -Confirm:$false }
AddTask 'MyDNAPedia Caddy' $runCaddy

# ---------------------------------------------------------------------------
$webPorts = if ($IpMode) { @($WebPort) + $(if ($DemoDomain) { @($DemoWebPort) } else { @() }) } else { @(80, 443) }
Step 6 "Windows Firewall: allow web traffic (ports $($webPorts -join ' and '))"
foreach ($p in $webPorts) {
  $name = "MyDNAPedia LIMS https $p"
  if (-not (Get-NetFirewallRule -DisplayName $name -ErrorAction SilentlyContinue)) {
    New-NetFirewallRule -DisplayName $name -Direction Inbound -Protocol TCP -LocalPort $p -Action Allow | Out-Null
  }
}
if (-not $IpMode) { Write-Host '  Done. If your server provider has its own firewall (for example an Azure or AWS "security group"), open ports 80 and 443 there too.' }
else { Write-Host "  Done. If your server provider has its own firewall (for example an AWS or Azure `"security group`"), allow port $($webPorts -join ' and ') there too." }

# ---------------------------------------------------------------------------
Step 7 'Checking'
$ok = $false
for ($i = 0; $i -lt 30; $i++) {
  Start-Sleep -Seconds 1
  try { Invoke-WebRequest "http://127.0.0.1:$Port/" -UseBasicParsing -MaximumRedirection 0 -ErrorAction Stop | Out-Null; $ok = $true; break }
  catch { if ($_.Exception.Response) { $ok = $true; break } }
}
if (-not $ok) { Fail "The LIMS did not start. Its messages are in $Data\lims.log. Send a photo of that file to Claude." }
Write-Host '  The LIMS is running.' -ForegroundColor Green

$first = Join-Path $Data 'FIRST-SIGN-IN.txt'
Write-Host ''
Write-Host "  Open  ${Scheme}://$Domain  in a browser." -ForegroundColor Green
if ($DemoDomain) { Write-Host "  Demo with dummy data:  ${Scheme}://$DemoDomain   (every demo account uses the password test1234)" -ForegroundColor Green }
Write-Host "  Sign-in links to send:  ${Scheme}://$Domain/franchise   ${Scheme}://$Domain/counsellor   ${Scheme}://$Domain/staff"
if ($IpMode) { Write-Host '  This address uses plain http: nothing is encrypted. Use it on an office network or VPN, not the open internet.' }
else { Write-Host '  The https certificate can take a minute or two the first time.' }
if (Test-Path $first) {
  Write-Host ''
  Get-Content $first | ForEach-Object { Write-Host "  $_" -ForegroundColor Yellow }
  Write-Host "  (saved in $first)"
}
Write-Host ''
