#!/usr/bin/env node
import { execFileSync, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const githubOwner = "SheruShafiq";
const githubRepo = "FF7-REBIRTH-SAVE-EDITOR";
const rawArgs = process.argv.slice(2);
const checkTokenOnly = rawArgs.includes("--check-token-only");
const args = rawArgs.filter(arg => arg !== "--check-token-only");

main().catch(error => {
  console.error(`\nDesktop build failed: ${error.message}`);
  process.exitCode = 1;
});

async function main() {
  const publishMode = getPublishMode(args);

  if (publishMode != null && publishMode !== "never") {
    await configureGithubPublishToken();
  }

  if (checkTokenOnly) {
    return;
  }

  await runNpm(["run", "build:renderer:desktop"]);
  await runNpm(["run", "build:electron"]);
  await run(process.execPath, [path.join(rootDir, "node_modules", "electron-builder", "cli.js"), "--win", ...args]);
}

async function configureGithubPublishToken() {
  const candidates = collectGithubTokenCandidates();

  if (candidates.length === 0) {
    throw new Error(
      `GitHub release publishing needs GH_TOKEN or GITHUB_TOKEN. Set it in the current shell, Windows user environment, or Windows system environment before running the desktop publish build.`
    );
  }

  const failures = [];

  for (const candidate of candidates) {
    try {
      const result = await validateGithubToken(candidate.value);
      applyGithubToken(candidate);
      console.log(`GitHub release token accepted from ${candidate.source}.`);

      if (result.scopes && shouldWarnAboutScopes(result.scopes, result.privateRepo)) {
        console.warn(
          `GitHub accepted the token, but its classic scopes are "${result.scopes}". Release publishing usually needs ${
            result.privateRepo ? "repo" : "repo or public_repo"
          } scope, or a fine-grained token with Contents read/write access.`
        );
      }

      return;
    } catch (error) {
      failures.push(`${candidate.source}: ${error.message}`);
      console.log(`GitHub token from ${candidate.source} was not usable: ${error.message}`);
    }
  }

  throw new Error(
    `GitHub rejected every available release token for ${githubOwner}/${githubRepo}. ${failures.join(
      " "
    )} Create a new token with access to this repository and Contents read/write permission, then update GH_TOKEN.`
  );
}

function collectGithubTokenCandidates() {
  const candidates = [];
  const seenValues = new Set();
  const names = ["GITHUB_RELEASE_TOKEN", "GH_TOKEN", "GITHUB_TOKEN"];

  for (const name of names) {
    addTokenCandidate(candidates, seenValues, process.env[name], `process env ${name}`, name);
  }

  if (process.platform === "win32") {
    for (const name of names) {
      for (const entry of readWindowsEnvironmentValues(name)) {
        addTokenCandidate(candidates, seenValues, entry.value, `${entry.source} ${name}`, name);
      }
    }
  }

  return candidates;
}

function addTokenCandidate(candidates, seenValues, rawValue, source, name) {
  const value = typeof rawValue === "string" ? rawValue.trim() : "";
  if (!value || seenValues.has(value)) {
    return;
  }

  seenValues.add(value);
  candidates.push({ name, source, value });
}

function readWindowsEnvironmentValues(name) {
  return [
    {
      source: "Windows user environment",
      key: "HKCU\\Environment",
    },
    {
      source: "Windows system environment",
      key: "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment",
    },
  ]
    .map(entry => ({ source: entry.source, value: readRegistryValue(entry.key, name) }))
    .filter(entry => entry.value);
}

function readRegistryValue(key, name) {
  try {
    const output = execFileSync("reg", ["query", key, "/v", name], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
    });
    const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = output.match(new RegExp(`^\\s*${escapedName}\\s+REG_\\w+\\s+(.+?)\\s*$`, "im"));
    return match?.[1]?.trim();
  } catch {
    return undefined;
  }
}

function applyGithubToken(candidate) {
  if (candidate.name === "GITHUB_RELEASE_TOKEN") {
    process.env.GITHUB_RELEASE_TOKEN = candidate.value;
    return;
  }

  delete process.env.GITHUB_RELEASE_TOKEN;
  process.env.GH_TOKEN = candidate.value;
  process.env.GITHUB_TOKEN = candidate.value;
}

async function validateGithubToken(token) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);

  try {
    const response = await fetch(`https://api.github.com/repos/${githubOwner}/${githubRepo}`, {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "User-Agent": "ff7-rebirth-save-editor-desktop-build",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(describeGithubFailure(response.status, await githubMessage(response)));
    }

    const repo = await response.json();
    return {
      privateRepo: Boolean(repo.private),
      scopes: response.headers.get("x-oauth-scopes")?.trim() ?? "",
    };
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error("GitHub API check timed out.", { cause: error });
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

async function githubMessage(response) {
  try {
    const body = await response.json();
    return typeof body.message === "string" ? body.message : "";
  } catch {
    return "";
  }
}

function describeGithubFailure(status, message) {
  const suffix = message ? ` (${message})` : "";

  switch (status) {
    case 401:
      return `GitHub returned 401 Unauthorized${suffix}; the token is expired, revoked, mistyped, or not a real GitHub token.`;
    case 403:
      return `GitHub returned 403 Forbidden${suffix}; the token is valid but does not have enough access for this repository.`;
    case 404:
      return `GitHub returned 404 Not Found${suffix}; the token cannot access ${githubOwner}/${githubRepo}.`;
    default:
      return `GitHub returned HTTP ${status}${suffix}.`;
  }
}

function shouldWarnAboutScopes(scopes, privateRepo) {
  const scopeList = scopes
    .split(",")
    .map(scope => scope.trim())
    .filter(Boolean);

  if (scopeList.length === 0) {
    return false;
  }

  return privateRepo ? !scopeList.includes("repo") : !scopeList.includes("repo") && !scopeList.includes("public_repo");
}

function getPublishMode(argv) {
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === "--publish") {
      const value = argv[index + 1];
      return value && !value.startsWith("-") ? value : "always";
    }

    if (arg.startsWith("--publish=")) {
      return arg.slice("--publish=".length) || "always";
    }
  }

  return null;
}

function runNpm(commandArgs) {
  const npmCliPath = findNpmCliPath();

  if (npmCliPath) {
    return run(process.execPath, [npmCliPath, ...commandArgs]);
  }

  return run("npm", commandArgs, { shell: process.platform === "win32" });
}

function findNpmCliPath() {
  const envPath = process.env.npm_execpath;
  if (envPath && existsSync(envPath) && !envPath.toLowerCase().endsWith(".cmd")) {
    return envPath;
  }

  const nodeAdjacentPath = path.join(path.dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js");
  return existsSync(nodeAdjacentPath) ? nodeAdjacentPath : undefined;
}

function run(command, commandArgs, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, commandArgs, {
      cwd: rootDir,
      env: process.env,
      stdio: "inherit",
      windowsHide: true,
      ...options,
    });

    child.on("error", reject);
    child.on("exit", code => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`${command} ${commandArgs.join(" ")} exited with code ${code}.`));
      }
    });
  });
}
