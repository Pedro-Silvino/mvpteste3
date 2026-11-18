// Public SHA-256 of apps/web/public/downloads/sentinela-agent.ps1 (shown in the dashboard so the IT team can verify the download).
// Update together with the script: apps/web/lib/agent-info.test.ts fails when they drift apart.
export const AGENT_SHA256 = "2c39a847f08a46c23d921583c3662e50b292055eec6456aae4a64260d7ca22c1";
export const AGENT_VERSION = "1.0.0";

// ---------------------------------------------------------------- coletor sem instalação (área de transferência)
// One line to paste in PowerShell. Read-only: it downloads nothing, writes no file, installs nothing and opens no connection.
// It builds the SAME summary as agent/sentinela-agent.ps1 (the contract validated by worker/app/ingest.py), turns it into
// Base64 and puts it in the clipboard; the person pastes it back in the browser. The machine name only leaves as a SHA-256.
export const CLIPBOARD_PREFIX = "SENTINELA_B64:";
export const CLIPBOARD_COLLECTOR_VERSION = "1.0.0-clip";

export function buildClipboardAuditOneLiner(): string {
  // Everything runs inside & { ... }: variables and $ErrorActionPreference die with it and never change the person's session.
  const body = [
    "$ErrorActionPreference='SilentlyContinue'",
    "$s={param($b) try{& $b}catch{$null}}",
    "$os=& $s {Get-CimInstance Win32_OperatingSystem}",
    "$bd=if($os){[int]$os.BuildNumber}else{$null}",
    "$sup=$null;if($bd -ne $null){if($bd -ge 22000){$sup=$true}elseif($bd -ge 10240){$sup=([datetime]::UtcNow -lt [datetime]'2025-10-15')}else{$sup=$false}}",
    "$hf=& $s {Get-HotFix|Where-Object{$_.InstalledOn}|Sort-Object InstalledOn -Descending|Select-Object -First 1}",
    "$upd=$null;if($hf){$upd=[int][math]::Max(0,([datetime]::Now-$hf.InstalledOn).TotalDays)}",
    "$av=$null;$age=$null;$d=& $s {Get-MpComputerStatus}",
    "if($d -and $d.AntivirusEnabled -and $d.RealTimeProtectionEnabled){$av=$true;$age=[int]$d.AntivirusSignatureAge}else{$p=& $s {@(Get-CimInstance -Namespace root/SecurityCenter2 -ClassName AntiVirusProduct)};if($p -and $p.Count -gt 0){$on=$p|Where-Object{($_.productState -band 0x1000) -ne 0}|Select-Object -First 1;if($on){$av=$true;$age=$(if(($on.productState -band 0x10) -eq 0){0}else{30})}else{$av=$false;$age=0}}elseif($d){$av=$false;$age=0}}",
    "$sid=New-Object Security.Principal.SecurityIdentifier('S-1-5-32-544')",
    "$adm=& $s {[bool]([Security.Principal.WindowsIdentity]::GetCurrent().Groups|Where-Object{$_.Value -eq $sid.Value})}",
    "$lap=$null;$ch=& $s {(Get-CimInstance Win32_SystemEnclosure).ChassisTypes};$bt=& $s {@(Get-CimInstance Win32_Battery)}",
    "if($ch){$lap=[bool](@($ch)|Where-Object{$_ -in 8,9,10,11,12,14,18,21,30,31,32})}elseif($bt -ne $null){$lap=($bt.Count -gt 0)}",
    "$bl=$null;$v=& $s {Get-BitLockerVolume -MountPoint $env:SystemDrive -ErrorAction Stop};if($v){$bl=($v.ProtectionStatus -eq 'On' -or [int]$v.ProtectionStatus -eq 1)}",
    "$h=[Security.Cryptography.SHA256]::Create();$ref=($h.ComputeHash([Text.Encoding]::UTF8.GetBytes([Environment]::MachineName.ToLowerInvariant()))|ForEach-Object{$_.ToString('x2')}) -join ''",
    `$o=[ordered]@{module='windows';collector_version='${CLIPBOARD_COLLECTOR_VERSION}';collected_at=[datetime]::UtcNow.ToString('o');device_ref=$ref;summary=[ordered]@{machine=[ordered]@{os_supported=$sup;last_update_days=$upd;av_active=$av;av_age_days=$age;user_is_local_admin=$adm;is_laptop=$lap;bitlocker=$bl}}}`,
    "$j=$o|ConvertTo-Json -Depth 5 -Compress",
    `Set-Clipboard -Value ('${CLIPBOARD_PREFIX}'+[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($j)))`,
    "Write-Host 'OK! Evidencia copiada. Volte ao navegador e cole no Sentinela.'",
  ].join(";");
  return `& {${body}}`;
}
