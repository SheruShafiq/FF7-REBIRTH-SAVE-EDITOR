/**
 * Starts the packaged app (release/win-unpacked) once with a throw-away profile and
 * checks that its page comes up, that Windows sees the right name on the exe, and
 * that settings of version 1.3 are read (only the packaged app can show that).
 * It installs nothing.
 */
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const { productName, version } = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
const folder = path.join(root, "release", "win-unpacked");
const executable = path.join(folder, `${productName}.exe`);
const profile = mkdtempSync(path.join(os.tmpdir(), "ff7-smoke-"));
const logFile = path.join(profile, "logs", "editor.log");

function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

const details = JSON.parse(
  execFileSync(
    "powershell",
    ["-NoProfile", "-Command", "(Get-Item -LiteralPath $env:FF7_EXE).VersionInfo | Select-Object ProductName, FileVersion, CompanyName | ConvertTo-Json"],
    { encoding: "utf8", env: { ...process.env, FF7_EXE: executable } },
  ),
);
console.log("Windows shows:", details);

if (details.ProductName !== productName || !details.FileVersion.startsWith(version)) {
  fail(`The exe should be called "${productName}" ${version}.`);
}

if (!existsSync(path.join(folder, "THIRD_PARTY_NOTICES.md"))) {
  fail("THIRD_PARTY_NOTICES.md is missing next to the exe.");
}

const env = { ...process.env, FF7_TEST_DOCUMENTS: profile, FF7_TEST_USER_DATA: profile, PLAYWRIGHT_ELECTRON: "1" };
const electron = createRequire(import.meta.url)("electron");

execFileSync(electron, [path.join(root, "tests", "electron", "writeOldSettings.cjs")], { env, timeout: 120_000 });

const app = spawn(executable, [], { env, stdio: "ignore" });
const readLog = () => (existsSync(logFile) ? readFileSync(logFile, "utf8") : "");
// Windows checks a freshly built exe on its first start, which can take a while.
const deadline = Date.now() + 120_000;

while (!readLog().includes("Window shown") && app.exitCode === null && Date.now() < deadline) {
  await new Promise((resolve) => setTimeout(resolve, 250));
}

// A page that breaks while it starts reports that right after it is shown.
await new Promise((resolve) => setTimeout(resolve, 3000));

const log = readLog();
console.log(log);

if (app.exitCode !== null) fail(`The app ended by itself with code ${app.exitCode}.`);
if (!log.includes("Window shown")) fail("The window did not appear within two minutes.");
if (!/Read [1-9]\d* settings/.test(log)) fail("The settings of version 1.3 were not read.");
if (/ error /.test(log)) fail("The app logged an error while starting.");

try {
  execFileSync("taskkill", ["/pid", String(app.pid), "/T", "/F"], { stdio: "ignore" });
} catch {
  // It already ended.
}

try {
  rmSync(profile, { force: true, maxRetries: 5, recursive: true, retryDelay: 200 });
} catch {
  // Windows can hold the profile a little longer.
}

if (!process.exitCode) console.log("The packaged app starts.");
