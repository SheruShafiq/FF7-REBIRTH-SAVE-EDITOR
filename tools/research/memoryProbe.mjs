// Ticket 2 — P0 runtime-memory probe (READ-ONLY).
//
// Proves the koffi pipeline against a live FF7 Rebirth process:
//   1. Attach to ff7rebirth_.exe (PROCESS_VM_READ only).
//   2. Read the static anchor the CE table gives us: the "Unlock Hard Mode"
//      byte at module_base + 0x7106FF5 (no pointer chain — pure base+offset).
//   3. Page-tolerantly copy the whole .text section, then AOB-scan it for
//      several CE-table signatures and report each one's RVA.
//
// This script NEVER writes to the game. It only opens the process for reading.
//
// Usage (Administrator PowerShell, from the repo root, with the game running):
//   npm install --prefix tools/research   (once)
//   node tools/research/memoryProbe.mjs
//
// "OpenProcess failed (error 5 = access denied)" => run the terminal elevated.

import { execFileSync } from "node:child_process";
import koffi from "koffi";

const PROCESS_NAME = "ff7rebirth_";
const PROCESS_VM_READ = 0x0010;
const PROCESS_QUERY_INFORMATION = 0x0400; // required by VirtualQueryEx
const PROCESS_ACCESS = PROCESS_VM_READ | PROCESS_QUERY_INFORMATION;
const HARD_MODE_RVA = 0x7106ff5; // CE table: "Unlock Hard Mode" (static)

// CE-table AOB signatures (all aobscanmodule against ff7rebirth_.exe). "??"/"?"
// are wildcard bytes. `doc` is the address the table documents, when known.
const SIGNATURES = [
  { name: "partyxp (no wildcards — control)", sig: "44 8B B9 7C 05 00 00" },
  { name: "customchar", sig: "8A ?? ?? 3C ?? 73 ?? 0F B6 ?? 48 83 ?? ?? 48 03 ?? 44 8B", doc: 0xa67ac0 },
  { name: "basestatmult", sig: "89 8F ? ? ? ? 48 8D ? ? ? E8 ? ? ? ? 48 8D" },
  { name: "inventorycontrol", sig: "458B????442B????4489" },
  { name: "APmultiplier", sig: "4189????4C??????4488" },
  { name: "QuickWeaponProf", sig: "0F B7 ? 48 83 C4 ? C3 EB" },
];

// ── kernel32 bindings ─────────────────────────────────────────────────────────
const k32 = koffi.load("kernel32.dll");
const OpenProcess = k32.func("OpenProcess", "void *", ["uint32", "bool", "uint32"]);
const CloseHandle = k32.func("CloseHandle", "bool", ["void *"]);
const GetLastError = k32.func("GetLastError", "uint32", []);
const ReadProcessMemory = k32.func("ReadProcessMemory", "bool", ["void *", "uint64", "void *", "size_t", "void *"]);
const VirtualQueryEx = k32.func("VirtualQueryEx", "size_t", ["void *", "uint64", "void *", "size_t"]);

const MEM_COMMIT = 0x1000;
const MEM_PRIVATE = 0x20000;
const PAGE_GUARD = 0x100;
const READABLE_PROTECT = new Set([0x02, 0x04, 0x08, 0x20, 0x40]);

// Struct-base-relative offsets for the verified 1.0.0.5 character struct.
const FIELD_OFFSETS = {
  hp: 0x0, currenthp: 0x0, maxhp: 0x4,
  atk: 0x18, matk: 0x1c, def: 0x20, mdef: 0x24, luck: 0x28,
  str: 0x30, mag: 0x34, vit: 0x38, spr: 0x3c, speed: 0x40,
};

function fail(message) {
  console.error(`[probe] ${message}`);
  process.exit(1);
}

function findProcess() {
  const ps = [
    "$p = Get-Process -Name '" + PROCESS_NAME + "' -ErrorAction SilentlyContinue | Select-Object -First 1;",
    "if (-not $p) { Write-Output 'NONE'; exit }",
    "$m = $p.MainModule;",
    "$v = $m.FileVersionInfo;",
    "Write-Output ($p.Id.ToString() + '|' + $m.BaseAddress.ToInt64().ToString() + '|' + $m.ModuleMemorySize.ToString() + '|' + ($v.FileVersion) + '|' + ($v.ProductVersion) + '|' + $m.FileName)",
  ].join(" ");

  const out = execFileSync("powershell", ["-NoProfile", "-NonInteractive", "-Command", ps], { encoding: "utf8" }).trim();
  if (out === "NONE" || !out) {
    fail(`Process "${PROCESS_NAME}.exe" is not running. Launch the game and load a save first.`);
  }

  const [pid, base, size, fileVersion, productVersion, fileName] = out.split("|");
  return { pid: Number(pid), base: BigInt(base), size: Number(size), fileVersion, productVersion, fileName };
}

function readBytesInto(handle, address, buffer, length) {
  return ReadProcessMemory(handle, address, buffer, length, null);
}

function readBytes(handle, address, length) {
  const buffer = Buffer.alloc(length);
  return readBytesInto(handle, address, buffer, length) ? buffer : null;
}

// Page-tolerant region copy: tries 64KB blocks; on failure falls back to 4KB
// pages, leaving unreadable pages as zero. Returns { buffer, unreadablePages }.
function copyRegion(handle, base, rva, size) {
  const buffer = Buffer.alloc(size);
  const BLOCK = 0x10000;
  const PAGE = 0x1000;
  let unreadablePages = 0;

  // Fast path: most regions are fully readable in one call.
  if (readBytesInto(handle, base + BigInt(rva), buffer, size)) {
    return { buffer, unreadablePages: 0 };
  }

  for (let offset = 0; offset < size; offset += BLOCK) {
    const blockLen = Math.min(BLOCK, size - offset);
    const target = buffer.subarray(offset, offset + blockLen);
    if (readBytesInto(handle, base + BigInt(rva + offset), target, blockLen)) {
      continue;
    }
    // Fall back to page-sized reads within this block.
    for (let p = 0; p < blockLen; p += PAGE) {
      const pageLen = Math.min(PAGE, blockLen - p);
      const pageTarget = buffer.subarray(offset + p, offset + p + pageLen);
      if (!readBytesInto(handle, base + BigInt(rva + offset + p), pageTarget, pageLen)) {
        unreadablePages += 1;
      }
    }
  }
  return { buffer, unreadablePages };
}

function parseSignature(text) {
  const tokens = text.includes(" ") ? text.trim().split(/\s+/) : (text.match(/../g) ?? []);
  return tokens.map((token) => (token === "??" || token === "?" ? -1 : Number.parseInt(token, 16)));
}

function indexOfSignature(haystack, pattern, fromIndex = 0) {
  const last = haystack.length - pattern.length;
  for (let i = fromIndex; i <= last; i += 1) {
    let matched = true;
    for (let j = 0; j < pattern.length; j += 1) {
      if (pattern[j] !== -1 && haystack[i + j] !== pattern[j]) {
        matched = false;
        break;
      }
    }
    if (matched) {
      return i;
    }
  }
  return -1;
}

function countMatches(haystack, pattern, limit = 5) {
  const hits = [];
  let from = 0;
  while (hits.length < limit) {
    const hit = indexOfSignature(haystack, pattern, from);
    if (hit === -1) {
      break;
    }
    hits.push(hit);
    from = hit + 1;
  }
  return hits;
}

function parsePeTextSection(handle, base) {
  const header = readBytes(handle, base, 0x1000);
  if (!header || header.readUInt16LE(0) !== 0x5a4d) {
    return null;
  }
  const peOffset = header.readUInt32LE(0x3c);
  if (header.readUInt32LE(peOffset) !== 0x00004550) {
    return null;
  }
  const numberOfSections = header.readUInt16LE(peOffset + 6);
  const sizeOfOptionalHeader = header.readUInt16LE(peOffset + 20);
  const sectionTable = peOffset + 24 + sizeOfOptionalHeader;

  for (let i = 0; i < numberOfSections; i += 1) {
    const entry = sectionTable + i * 40;
    if (entry + 40 > header.length) {
      break;
    }
    const name = header.toString("latin1", entry, entry + 8).replace(/\0+$/, "");
    if (name === ".text") {
      return { virtualAddress: header.readUInt32LE(entry + 12), virtualSize: header.readUInt32LE(entry + 8) };
    }
  }
  return null;
}

// Character struct offset map FROM THE TABLE — to be verified live on 1.0.0.5.
const CHAR_FIELDS = [
  { off: 0x88, label: "EXP", type: "u32" },
  { off: 0x94, label: "Max HP", type: "u32" },
  { off: 0x98, label: "Max MP", type: "u32" },
  { off: 0x9c, label: "Attack", type: "u32" },
  { off: 0xa0, label: "Magic Attack", type: "u32" },
  { off: 0xa4, label: "Defense", type: "u32" },
  { off: 0xa8, label: "Magic Defense", type: "u32" },
  { off: 0xac, label: "Strength", type: "u32" },
  { off: 0xb0, label: "Magic", type: "u32" },
  { off: 0xb4, label: "Vitality", type: "u32" },
  { off: 0xb8, label: "Spirit", type: "u32" },
  { off: 0xbc, label: "Speed", type: "u32" },
  { off: 0xc0, label: "Luck", type: "u32" },
  { off: 0x3a8, label: "Current HP", type: "u32" },
  { off: 0x3ac, label: "Current MP", type: "u32" },
];

// Verify the char-struct offset map: given the live Current HP address from CE,
// assume struct base = hpAddr - 0x3A8 and dump every documented field so we can
// compare each against the in-game menu and see which offsets still hold.
function dumpCharStruct(handle, hpAddress) {
  const base = hpAddress - 0x3a8n;
  console.log(`[probe] dump: Current HP address = 0x${hpAddress.toString(16)} => assumed struct base = 0x${base.toString(16)}`);
  const cur = readBytes(handle, hpAddress, 4);
  console.log(`[probe] value at the HP address = ${cur ? cur.readUInt32LE(0) : "READ FAILED"}  (should equal your menu Current HP)`);
  console.log("[probe] documented fields (compare each to the menu — mismatches mean that offset drifted):");

  for (const field of CHAR_FIELDS) {
    const buffer = readBytes(handle, base + BigInt(field.off), 4);
    if (!buffer) {
      console.log(`[probe]   +0x${field.off.toString(16).padStart(4, "0")}  ${field.label.padEnd(14)} READ FAILED`);
      continue;
    }
    const asU32 = buffer.readUInt32LE(0);
    const asFloat = buffer.readFloatLE(0);
    const floatNote = asFloat > 0.0001 && asFloat < 1e9 ? `  (f32 ${asFloat.toFixed(2)})` : "";
    console.log(`[probe]   +0x${field.off.toString(16).padStart(4, "0")}  ${field.label.padEnd(14)} ${String(asU32).padStart(10)}${floatNote}`);
  }
  console.log("[probe] done — read-only.");
}

// Empirically map the struct: given the live Current HP address and the known
// values from the in-game menu, scan a window around it and report where each
// value actually lives (offset relative to the HP address). This re-derives the
// layout for 1.0.0.5 without trusting any table offset.
function findFields(handle, hpAddress, knownValues) {
  const WIN = 0x4000; // ±16KB around the HP address
  const start = hpAddress - BigInt(WIN);
  const { buffer } = copyRegion(handle, start, 0, WIN * 2);

  const hpHere = buffer.readUInt32LE(WIN);
  console.log(`[probe] find: HP address 0x${hpAddress.toString(16)} holds ${hpHere}. Scanning ±0x${WIN.toString(16)} for your menu values:`);

  for (const { key, value } of knownValues) {
    const offsets = [];
    for (let i = 0; i + 4 <= buffer.length; i += 1) {
      if (buffer.readUInt32LE(i) === value) {
        offsets.push(i - WIN); // signed offset relative to HP address
      }
    }
    offsets.sort((a, b) => Math.abs(a) - Math.abs(b));
    const shown = offsets.slice(0, 10).map((o) => (o < 0 ? `-0x${(-o).toString(16)}` : `+0x${o.toString(16)}`));
    const summary = offsets.length === 0
      ? "NOT FOUND in window"
      : `${offsets.length} match(es): ${shown.join(", ")}  (offset from HP address)`;
    console.log(`[probe]   ${key.padEnd(8)} = ${String(value).padStart(10)}  ->  ${summary}`);
  }
  console.log("[probe] done — read-only. Offsets shared by many fields cluster the stat block; that gives us the real layout.");
}

function parseKnownValues(args) {
  const known = [];
  for (const arg of args) {
    const match = arg.match(/^([a-zA-Z]+)=(\d+)$/);
    if (match) {
      known.push({ key: match[1].toLowerCase(), value: Number(match[2]) });
    }
  }
  return known;
}

// Verified 1.0.0.5 character-struct fields, relative to the struct base (= the
// Current HP address). Re-derived empirically; see README ticket 2.
const CHAR_FIELDS_V2 = [
  { off: 0x00, label: "Current HP" },
  { off: 0x04, label: "Max HP" },
  { off: 0x18, label: "Attack" },
  { off: 0x1c, label: "Magic Attack" },
  { off: 0x20, label: "Defense" },
  { off: 0x24, label: "Magic Defense" },
  { off: 0x28, label: "Luck" },
  { off: 0x30, label: "Strength" },
  { off: 0x34, label: "Magic" },
  { off: 0x38, label: "Vitality" },
  { off: 0x3c, label: "Spirit" },
  { off: 0x40, label: "Speed" },
];

function readU64(handle, address) {
  const buffer = readBytes(handle, address, 8);
  return buffer ? buffer.readBigUInt64LE(0) : null;
}

// Resolve a CE-style pointer chain and read the character struct from it.
// baseRva = static module offset (the green "ff7rebirth_.exe+XXXX"); offsets are
// applied outer-to-inner exactly as CE lists them (top offset first). The final
// resolved address should land on the struct base (the Current HP slot).
function resolveChain(handle, moduleBase, baseRva, offsets) {
  let pointer = moduleBase + BigInt(baseRva);
  console.log(`[probe] chain: base = ff7rebirth_.exe+0x${baseRva.toString(16)} = 0x${pointer.toString(16)}`);

  pointer = readU64(handle, pointer);
  if (pointer === null) {
    fail("could not read the static base pointer.");
  }
  console.log(`[probe]   [base] = 0x${pointer.toString(16)}`);

  for (let i = 0; i < offsets.length - 1; i += 1) {
    const next = readU64(handle, pointer + BigInt(offsets[i]));
    if (next === null) {
      fail(`chain broke dereferencing +0x${offsets[i].toString(16)} (level ${i}).`);
    }
    console.log(`[probe]   [..+0x${offsets[i].toString(16)}] = 0x${next.toString(16)}`);
    pointer = next;
  }

  const finalOffset = offsets.length > 0 ? offsets[offsets.length - 1] : 0;
  const structBase = pointer + BigInt(finalOffset);
  console.log(`[probe]   final struct base = 0x${structBase.toString(16)} (final offset +0x${finalOffset.toString(16)})`);

  console.log("[probe] reading the character struct through the chain:");
  for (const field of CHAR_FIELDS_V2) {
    const value = readBytes(handle, structBase + BigInt(field.off), 4);
    console.log(`[probe]   +0x${field.off.toString(16).padStart(2, "0")}  ${field.label.padEnd(14)} ${value ? value.readUInt32LE(0) : "READ FAILED"}`);
  }
  console.log("[probe] done — if Current HP matches the menu, the chain resolves correctly.");
}

// Enumerate committed, readable, PRIVATE (heap) regions via VirtualQueryEx.
function* enumerateHeapRegions(handle) {
  const mbi = Buffer.alloc(0x30);
  const MAX = 0x7fffffff0000n;
  let address = 0n;

  while (address < MAX) {
    const wrote = VirtualQueryEx(handle, address, mbi, 0x30);
    if (!wrote) {
      break;
    }
    const regionBase = mbi.readBigUInt64LE(0x00);
    const regionSize = mbi.readBigUInt64LE(0x18);
    if (regionSize === 0n) {
      break;
    }
    const state = mbi.readUInt32LE(0x20);
    const protect = mbi.readUInt32LE(0x24);
    const type = mbi.readUInt32LE(0x28);
    const readable = !(protect & PAGE_GUARD) && READABLE_PROTECT.has(protect & 0xff);

    if (state === MEM_COMMIT && type === MEM_PRIVATE && readable) {
      yield { base: regionBase, size: Number(regionSize) };
    }
    address = regionBase + regionSize;
  }
}

// Scan all heap regions for a 4-byte LE value; returns matching addresses.
function scanValue(handle, value, cap = 20000) {
  const needle = Buffer.alloc(4);
  needle.writeUInt32LE(value >>> 0);
  const CHUNK = 8 * 1024 * 1024;
  const hits = [];
  let bytesScanned = 0;

  for (const region of enumerateHeapRegions(handle)) {
    for (let off = 0; off < region.size; off += CHUNK - 3) {
      const len = Math.min(CHUNK, region.size - off);
      const { buffer } = copyRegion(handle, region.base + BigInt(off), 0, len);
      bytesScanned += len;
      let idx = buffer.indexOf(needle);
      while (idx !== -1) {
        hits.push(region.base + BigInt(off + idx));
        if (hits.length >= cap) {
          return { hits, bytesScanned, capped: true };
        }
        idx = buffer.indexOf(needle, idx + 1);
      }
    }
  }
  return { hits, bytesScanned, capped: false };
}

// Locate the character struct by its verified shape, no pointer chain or CE.
function locateStruct(handle, fields) {
  if (fields.maxhp === undefined) {
    fail("locate needs at least maxhp=<value>, plus a few stats for uniqueness (atk, matk, def, mdef).");
  }
  const validators = Object.entries(fields).filter(([key]) => key !== "maxhp" && key in FIELD_OFFSETS);

  console.log(`[probe] locate: scanning heap for Max HP=${fields.maxhp}, then validating ${validators.length} field(s)...`);
  const started = Date.now();
  const { hits, bytesScanned, capped } = scanValue(handle, fields.maxhp);
  console.log(`[probe] scanned ${(bytesScanned / 1024 / 1024).toFixed(0)}MB in ${((Date.now() - started) / 1000).toFixed(1)}s — ${hits.length} raw Max HP match(es)${capped ? " (capped)" : ""}.`);

  const matches = [];
  const nearMisses = [];
  for (const hit of hits) {
    const base = hit - BigInt(FIELD_OFFSETS.maxhp);
    let matched = 0;
    const actual = {};
    for (const [key, expected] of validators) {
      const buffer = readBytes(handle, base + BigInt(FIELD_OFFSETS[key]), 4);
      const value = buffer ? buffer.readUInt32LE(0) : null;
      actual[key] = value;
      if (value === expected) {
        matched += 1;
      }
    }
    if (matched === validators.length) {
      matches.push(base);
    } else if (matched >= validators.length - 1) {
      nearMisses.push({ base, actual });
    }
  }

  console.log(`[probe] ${matches.length} struct(s) matched the full shape:`);
  for (const base of matches) {
    console.log(`[probe]   struct base = 0x${base.toString(16)}`);
    for (const field of CHAR_FIELDS_V2) {
      const buffer = readBytes(handle, base + BigInt(field.off), 4);
      console.log(`[probe]     +0x${field.off.toString(16).padStart(2, "0")}  ${field.label.padEnd(14)} ${buffer ? buffer.readUInt32LE(0) : "?"}`);
    }
  }

  if (matches.length === 0) {
    console.log("[probe] no full shape match.");
    if (nearMisses.length > 0) {
      console.log(`[probe] ${nearMisses.length} near-miss(es) (Max HP + all but one stat). Compare to your menu — the differing field tells us what changed:`);
      for (const near of nearMisses.slice(0, 5)) {
        const fieldStr = validators.map(([key, expected]) => `${key}=${near.actual[key]}${near.actual[key] === expected ? "" : `(want ${expected})`}`).join("  ");
        console.log(`[probe]   0x${near.base.toString(16)}  ${fieldStr}`);
      }
    } else {
      console.log("[probe] not even a near-miss — Cloud's struct probably isn't loaded yet (be in-game, in the field), or you're on a different save.");
    }
  } else {
    console.log("[probe] done — shape-scan located the struct(s) with no pointer chain. Re-run after a game restart to confirm it still finds them.");
  }
}

// Value-independent re-acquisition: anchor only on the live Current HP, then
// keep addresses whose neighborhood looks like a character struct (plausible
// Max HP at +0x4, plausible derived stats at +0x18.., plausible base stats at
// +0x30..). Dumps each candidate's real values so we can see the true stats.
function isPlausibleCharStruct(handle, base, currentHp) {
  const read = (off) => {
    const buffer = readBytes(handle, base + BigInt(off), 4);
    return buffer ? buffer.readUInt32LE(0) : null;
  };
  const maxhp = read(0x4);
  if (maxhp === null || maxhp < currentHp || maxhp === 0 || maxhp > 300000) {
    return false;
  }
  for (const off of [0x18, 0x1c, 0x20, 0x24]) {
    const value = read(off);
    if (value === null || value < 1 || value > 99999) {
      return false;
    }
  }
  for (const off of [0x30, 0x34, 0x38, 0x3c, 0x40]) {
    const value = read(off);
    if (value === null || value < 1 || value > 999) {
      return false;
    }
  }
  return true;
}

function findStruct(handle, currentHp) {
  console.log(`[probe] findstruct: scanning heap for Current HP=${currentHp}, then shape-validating...`);
  const started = Date.now();
  const { hits, bytesScanned, capped } = scanValue(handle, currentHp, 60000);
  console.log(`[probe] scanned ${(bytesScanned / 1024 / 1024).toFixed(0)}MB in ${((Date.now() - started) / 1000).toFixed(1)}s — ${hits.length} raw match(es)${capped ? " (capped)" : ""}.`);

  const candidates = hits.filter((hit) => isPlausibleCharStruct(handle, hit, currentHp));
  console.log(`[probe] ${candidates.length} candidate character struct(s):`);
  for (const base of candidates.slice(0, 12)) {
    const parts = CHAR_FIELDS_V2.map((field) => {
      const buffer = readBytes(handle, base + BigInt(field.off), 4);
      return `${field.label}=${buffer ? buffer.readUInt32LE(0) : "?"}`;
    });
    console.log(`[probe]   0x${base.toString(16)}  ${parts.join("  ")}`);
  }
  if (candidates.length === 0) {
    console.log("[probe] no character-shaped struct around that HP value — tell me the exact Current HP shown in the menu right now, or it's in a memory type we're not scanning.");
  } else {
    console.log("[probe] done — these are the live structs. Compare the stats to your menu.");
  }
}

function main() {
  const mode = process.argv[2] ?? "scan";
  const proc = findProcess();
  console.log(`[probe] found ${PROCESS_NAME}.exe  pid=${proc.pid}  base=0x${proc.base.toString(16)}  size=${(proc.size / 1024 / 1024).toFixed(1)}MB`);
  console.log(`[probe] file=${proc.fileName}`);
  console.log(`[probe] fileVersion="${proc.fileVersion}"  productVersion="${proc.productVersion}"`);

  const handle = OpenProcess(PROCESS_ACCESS, false, proc.pid);
  if (!handle || koffi.address(handle) === 0n) {
    const err = GetLastError();
    fail(`OpenProcess failed (error ${err}${err === 5 ? " = access denied; run the terminal as Administrator" : ""}).`);
  }

  if (mode === "dump") {
    const raw = process.argv[3];
    if (!raw) {
      fail("usage: npm install --prefix tools/research   (once)
//   node tools/research/memoryProbe.mjs dump <Current-HP-address-from-CE, e.g. 0x1A2B3C4D500>");
    }
    const known = parseKnownValues(process.argv.slice(4));
    try {
      if (known.length > 0) {
        console.log("[probe] (note: menu values supplied — running 'find' instead of 'dump')");
        findFields(handle, BigInt(raw), known);
      } else {
        dumpCharStruct(handle, BigInt(raw));
      }
    } finally {
      CloseHandle(handle);
    }
    return;
  }

  if (mode === "find") {
    const raw = process.argv[3];
    const known = parseKnownValues(process.argv.slice(4));
    if (!raw || known.length === 0) {
      fail("usage: npm install --prefix tools/research   (once)
//   node tools/research/memoryProbe.mjs find 0x<HP-address> maxhp=1234 curmp=56 maxmp=78 atk=200 def=180 ...");
    }
    try {
      findFields(handle, BigInt(raw), known);
    } finally {
      CloseHandle(handle);
    }
    return;
  }

  if (mode === "findstruct") {
    const currentHp = Number.parseInt(process.argv[3] ?? "", 10);
    if (!Number.isInteger(currentHp) || currentHp <= 0) {
      fail("usage: npm install --prefix tools/research   (once)
//   node tools/research/memoryProbe.mjs findstruct <current-HP-shown-in-menu-right-now>");
    }
    try {
      findStruct(handle, currentHp);
    } finally {
      CloseHandle(handle);
    }
    return;
  }

  if (mode === "locate") {
    const fields = Object.fromEntries(parseKnownValues(process.argv.slice(3)).map(({ key, value }) => [key, value]));
    try {
      locateStruct(handle, fields);
    } finally {
      CloseHandle(handle);
    }
    return;
  }

  if (mode === "chain") {
    // usage: npm install --prefix tools/research   (once)
//   node tools/research/memoryProbe.mjs chain <baseRVA> <off0> <off1> ...
    // baseRVA and offsets are hex (CE's "ff7rebirth_.exe+ABC" => ABC), listed
    // top-to-bottom exactly as CE shows them.
    const rawBase = process.argv[3];
    const offsets = process.argv.slice(4).map((value) => Number.parseInt(value.replace(/^0x/i, ""), 16));
    if (!rawBase || offsets.some((value) => Number.isNaN(value))) {
      fail("usage: npm install --prefix tools/research   (once)
//   node tools/research/memoryProbe.mjs chain <baseRVAhex> <offset0hex> <offset1hex> ...  (CE order, top offset first)");
    }
    try {
      resolveChain(handle, proc.base, Number.parseInt(rawBase.replace(/^(0x|ff7rebirth_\.exe\+)/i, ""), 16), offsets);
    } finally {
      CloseHandle(handle);
    }
    return;
  }

  try {
    const hardMode = readBytes(handle, proc.base + BigInt(HARD_MODE_RVA), 1);
    console.log(hardMode
      ? `[probe] OK  read Hard Mode flag @ base+0x${HARD_MODE_RVA.toString(16)} = ${hardMode[0]}`
      : `[probe] WARN Hard Mode read failed (error ${GetLastError()})`);

    const section = parsePeTextSection(handle, proc.base);
    if (!section) {
      fail("could not parse .text section header.");
    }
    console.log(`[probe] .text RVA=0x${section.virtualAddress.toString(16)} size=${(section.virtualSize / 1024 / 1024).toFixed(1)}MB — copying...`);

    const { buffer, unreadablePages } = copyRegion(handle, proc.base, section.virtualAddress, section.virtualSize);
    console.log(`[probe] copied .text (${unreadablePages} unreadable 4KB page(s) skipped). Scanning ${SIGNATURES.length} signatures:`);

    for (const entry of SIGNATURES) {
      const pattern = parseSignature(entry.sig);
      const hits = countMatches(buffer, pattern);
      if (hits.length === 0) {
        console.log(`[probe]   MISS  ${entry.name}`);
        continue;
      }
      const rvas = hits.map((hit) => `0x${(section.virtualAddress + hit).toString(16)}`);
      const unique = hits.length === 1 ? "unique" : `${hits.length}+ hits`;
      const docNote = entry.doc
        ? (section.virtualAddress + hits[0] === entry.doc ? " — EXACT MATCH ✓" : ` — table doc 0x${entry.doc.toString(16)} (shifted)`)
        : "";
      console.log(`[probe]   HIT   ${entry.name}: ${rvas.join(", ")} (${unique})${docNote}`);
    }

    console.log("[probe] done — read-only, no writes were made.");
  } finally {
    CloseHandle(handle);
  }
}

main();
