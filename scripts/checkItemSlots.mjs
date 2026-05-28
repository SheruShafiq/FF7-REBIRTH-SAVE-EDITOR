import { readFileSync, readdirSync } from 'fs';

const ITEM_BASE = 0x4fa68;
const ITEM_LENGTH = 0x20;
const ITEM_SLOTS = 0x3e8;
const EMPTY = 0xffffffff;

const saveFiles = readdirSync('saves').filter(f => f.endsWith('.sav') && f.includes('ff7rebirth0')).sort();
for (const sf of saveFiles) {
  try {
    const buf = readFileSync('saves/' + sf);
    if (buf.length < ITEM_BASE + ITEM_SLOTS * ITEM_LENGTH) { console.log(sf + ' too small'); continue; }
    let occupied = 0;
    const typeCount = {};
    for (let slot = 0; slot < ITEM_SLOTS; slot++) {
      const base = ITEM_BASE + slot * ITEM_LENGTH;
      const index = buf.readUInt32LE(base + 0x8);
      if (index !== EMPTY) {
        occupied++;
        const type = buf.readUInt8(base + 0x2);
        typeCount[type] = (typeCount[type] || 0) + 1;
      }
    }
    const typeSummary = Object.entries(typeCount).map(([k, v]) => `t${Number(k).toString(16)}:${v}`).join(' ');
    console.log(sf.padEnd(25) + ' occupied:' + String(occupied).padStart(4) + '  ' + typeSummary);
  } catch (e) {
    console.log(sf + ' ERROR: ' + e.message);
  }
}
