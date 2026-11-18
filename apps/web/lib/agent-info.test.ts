import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { AGENT_SHA256 } from "./agent-info";

const source = resolve(__dirname, "../../../agent/sentinela-agent.ps1");
const published = resolve(__dirname, "../public/downloads/sentinela-agent.ps1");

describe("agent download", () => {
  it("the downloadable copy is identical to agent/sentinela-agent.ps1", () => {
    expect(readFileSync(published).equals(readFileSync(source))).toBe(true);
  });
  it("the hash shown in the dashboard is the real SHA-256 of the file", () => {
    expect(createHash("sha256").update(readFileSync(published)).digest("hex")).toBe(AGENT_SHA256);
  });
});

// ---------------------------------------------------------------- coletor sem instalação (área de transferência)
import { buildClipboardAuditOneLiner, CLIPBOARD_PREFIX } from "./agent-info";

describe("buildClipboardAuditOneLiner", () => {
  const cmd = buildClipboardAuditOneLiner();

  it("is a single line that fits comfortably in a paste", () => {
    expect(cmd).not.toMatch(/[\r\n]/);
    expect(cmd.length).toBeLessThan(4000);
  });

  it("only reads: no download, no file written, no persistence, no code execution from text", () => {
    for (const bad of [
      "Invoke-RestMethod", "Invoke-WebRequest", "Invoke-Expression", "iex ", "DownloadString", "Start-BitsTransfer", "curl", "wget", "Net.WebClient",
      "Register-ScheduledTask", "schtasks", "New-Service", "sc.exe", "reg add", "Set-ItemProperty", "New-ItemProperty",
      "Out-File", "Set-Content", "Add-Content", "New-Item", "Remove-Item", "Set-MpPreference", "Add-MpPreference", "Set-ExecutionPolicy", "-EncodedCommand", "FromBase64String",
    ]) {
      expect(cmd.toLowerCase(), bad).not.toContain(bad.toLowerCase());
    }
  });

  it("copies the evidence to the clipboard with the agreed prefix and says what to do next", () => {
    expect(CLIPBOARD_PREFIX).toBe("SENTINELA_B64:");
    expect(cmd).toContain("Set-Clipboard");
    expect(cmd).toContain(CLIPBOARD_PREFIX);
    expect(cmd).toContain("ToBase64String");
    expect(cmd).toContain("ConvertTo-Json -Depth 5 -Compress");
    expect(cmd).toContain("Volte ao navegador e cole no Sentinela");
  });

  it("builds exactly the ingest contract of the worker (same fields as the downloadable agent)", () => {
    for (const field of ["module='windows'", "collector_version=", "collected_at=", "device_ref=", "summary=", "machine="]) expect(cmd).toContain(field);
    for (const field of ["os_supported", "last_update_days", "av_active", "av_age_days", "user_is_local_admin", "is_laptop", "bitlocker"]) expect(cmd).toContain(`${field}=`);
  });

  it("never sends the machine name, user name or e-mail: only the SHA-256 of the name", () => {
    expect(cmd).toContain("SHA256");
    expect(cmd).not.toMatch(/hostname\s*=|computername\s*=|username\s*=|\$env:USERNAME|\$env:COMPUTERNAME/i);
  });

  it("runs in a child scope, so it leaves nothing behind in the person's PowerShell window", () => {
    expect(cmd.startsWith("& {")).toBe(true);
    expect(cmd.endsWith("}")).toBe(true);
  });

  it("never makes a port scan or touches the network", () => {
    expect(cmd).not.toMatch(/Test-NetConnection|Net\.Sockets|TcpClient|nmap|Get-NetTCPConnection|Resolve-DnsName/i);
  });
});
