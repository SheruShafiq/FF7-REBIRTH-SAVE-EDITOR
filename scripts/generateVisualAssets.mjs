import { promises as fs } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const root = process.cwd();
const assetRoot = path.join(root, "public", "game-assets");

const characters = [
  { id: "cloud", label: "Cloud", accent: "#8ee9ff", hair: "#f2d377", skin: "#f2c6a2", outfit: "#151926", weapon: "sword", mood: "sharp" },
  { id: "aerith", label: "Aerith", accent: "#ff9fbd", hair: "#7b4a34", skin: "#f5c8aa", outfit: "#b23b52", mood: "soft" },
  { id: "tifa", label: "Tifa", accent: "#ffffff", hair: "#17151a", skin: "#f1bea0", outfit: "#111923", mood: "clean" },
  { id: "barret", label: "Barret", accent: "#81e1ff", hair: "#15120f", skin: "#7e4a2f", outfit: "#273442", mood: "broad" },
  { id: "red-xiii", label: "Red XIII", accent: "#ffb35f", hair: "#ba4a25", skin: "#bd512b", outfit: "#3a1911", mood: "beast" },
  { id: "yuffie", label: "Yuffie", accent: "#9dffcd", hair: "#1f1b1d", skin: "#efc0a2", outfit: "#245b45", mood: "nimble" },
  { id: "cait-sith", label: "Cait Sith", accent: "#ffe082", hair: "#24202a", skin: "#1d1b24", outfit: "#3c2e50", mood: "cat" },
  { id: "zack", label: "Zack", accent: "#77c5ff", hair: "#171820", skin: "#efbd9e", outfit: "#192136", weapon: "sword", mood: "hero" },
  { id: "sephiroth", label: "Sephiroth", accent: "#d8f6ff", hair: "#e8edf1", skin: "#efd1bd", outfit: "#151822", weapon: "blade", mood: "long" },
];

const sections = [
  { id: "general", accent: "#79eaff", icon: "clock" },
  { id: "party", accent: "#a4f3ff", icon: "party" },
  { id: "materia", accent: "#52f779", icon: "orb" },
  { id: "weapons", accent: "#9bd5ff", icon: "sword" },
  { id: "inventory", accent: "#68c9ff", icon: "crate" },
  { id: "item-transmuter", accent: "#f1d071", icon: "chip" },
  { id: "enemy-intel", accent: "#ff736d", icon: "scanner" },
  { id: "challenges", accent: "#ffe184", icon: "trophy" },
  { id: "mini-games", accent: "#b093ff", icon: "cards" },
  { id: "events", accent: "#78e0ff", icon: "flag" },
  { id: "experimental-progress", accent: "#ff8dd2", icon: "hex" },
];

await ensureDirs();
await writePng(path.join(assetRoot, "backgrounds", "menu-bg.png"), menuBackgroundSvg(1920, 1080), 1920, 1080);
await writePng(path.join(assetRoot, "rebirth-background.png"), menuBackgroundSvg(1920, 1080, true), 1920, 1080);

for (const character of characters) {
  await writePng(path.join(assetRoot, "characters", "portraits", `${character.id}.png`), portraitSvg(character), 512, 512);
  await writePng(path.join(assetRoot, "characters", "renders", `${character.id}.png`), renderSvg(character), 512, 1600);
}

for (const section of sections) {
  await writePng(path.join(assetRoot, "sections", `${section.id}.png`), sectionSvg(section), 960, 420);
  await writePng(path.join(assetRoot, "section-icons", `${section.id}.png`), sectionIconSvg(section), 512, 512);
}

async function ensureDirs() {
  await Promise.all([
    fs.mkdir(path.join(assetRoot, "backgrounds"), { recursive: true }),
    fs.mkdir(path.join(assetRoot, "characters", "portraits"), { recursive: true }),
    fs.mkdir(path.join(assetRoot, "characters", "renders"), { recursive: true }),
    fs.mkdir(path.join(assetRoot, "section-icons"), { recursive: true }),
    fs.mkdir(path.join(assetRoot, "sections"), { recursive: true }),
  ]);
}

async function writePng(filePath, svg, width, height) {
  await sharp(Buffer.from(svg))
    .resize(width, height, { fit: "cover" })
    .png({ compressionLevel: 9, adaptiveFiltering: true })
    .toFile(filePath);
}

function svgShell(width, height, body, defs = "") {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <filter id="softGlow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="12" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <filter id="fineNoise" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="3" seed="11"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="table" tableValues="0 0.12"/></feComponentTransfer></filter>
    ${defs}
  </defs>
  ${body}
</svg>`;
}

function menuBackgroundSvg(width, height, alt = false) {
  const defs = `
    <radialGradient id="bgA" cx="${alt ? "46%" : "58%"}" cy="42%" r="72%"><stop stop-color="${alt ? "#8a2742" : "#16407c"}" stop-opacity="0.56"/><stop offset="0.52" stop-color="#061b3a" stop-opacity="0.62"/><stop offset="1" stop-color="#020712"/></radialGradient>
    <linearGradient id="bgB" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#012d68"/><stop offset="0.45" stop-color="#0b1740"/><stop offset="1" stop-color="#030712"/></linearGradient>
    <linearGradient id="life" x1="0" y1="1" x2="1" y2="0"><stop stop-color="#58e4ff" stop-opacity="0"/><stop offset="0.5" stop-color="#8ff7ff" stop-opacity="0.58"/><stop offset="1" stop-color="#58e4ff" stop-opacity="0"/></linearGradient>`;

  const stars = Array.from({ length: 180 }, (_, i) => {
    const x = pseudo(i, 0) * width;
    const y = pseudo(i, 1) * height;
    const r = 0.6 + pseudo(i, 2) * 1.7;
    const o = 0.15 + pseudo(i, 3) * 0.45;
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}" fill="#bdfcff" opacity="${o.toFixed(2)}"/>`;
  }).join("");

  const silhouettes = characters.slice(0, 4).map((character, index) => {
    const x = 170 + index * 420;
    const scale = [1.08, 0.9, 0.96, 1][index];
    return `<g opacity="${0.13 + index * 0.03}" transform="translate(${x} ${height * 0.28}) scale(${scale})">
      ${humanSilhouette(character, 0, 0, 260, 760)}
    </g>`;
  }).join("");

  const body = `
    <rect width="${width}" height="${height}" fill="url(#bgB)"/>
    <rect width="${width}" height="${height}" fill="url(#bgA)"/>
    <path d="M-80 ${height * 0.72} C ${width * 0.2} ${height * 0.52}, ${width * 0.38} ${height * 1.08}, ${width + 80} ${height * 0.24}" stroke="url(#life)" stroke-width="18" fill="none" opacity="0.38" filter="url(#softGlow)"/>
    <path d="M${width * 0.08} ${height + 40} C ${width * 0.28} ${height * 0.52}, ${width * 0.62} ${height * 0.62}, ${width * 0.9} -60" stroke="#4eeaff" stroke-width="3" fill="none" opacity="0.2"/>
    <g opacity="0.38">${stars}</g>
    <g opacity="0.18">
      ${grid(width, height, 96, "#8cf3ff")}
    </g>
    ${silhouettes}
    <rect width="${width}" height="${height}" fill="#030712" opacity="0.28"/>
    <rect width="${width}" height="${height}" filter="url(#fineNoise)" opacity="0.7"/>
  `;

  return svgShell(width, height, body, defs);
}

function portraitSvg(character) {
  const defs = `<radialGradient id="pbg" cx="50%" cy="42%" r="70%"><stop stop-color="${character.accent}" stop-opacity="0.38"/><stop offset="0.55" stop-color="#0a2f68" stop-opacity="0.72"/><stop offset="1" stop-color="#020816"/></radialGradient>`;
  const face = character.mood === "beast" ? beastPortrait(character) : character.mood === "cat" ? catPortrait(character) : humanPortrait(character);

  return svgShell(512, 512, `
    <rect width="512" height="512" fill="url(#pbg)"/>
    <path d="M40 434 C118 352, 390 342, 474 430 L512 512 L0 512 Z" fill="#020713" opacity="0.88"/>
    <circle cx="256" cy="250" r="180" fill="none" stroke="${character.accent}" stroke-opacity="0.16" stroke-width="18"/>
    <circle cx="256" cy="250" r="214" fill="none" stroke="#bffaff" stroke-opacity="0.12" stroke-width="2"/>
    ${face}
    <path d="M52 458 L460 458" stroke="${character.accent}" stroke-width="3" opacity="0.52"/>
    <rect width="512" height="512" filter="url(#fineNoise)" opacity="0.42"/>
  `, defs);
}

function humanPortrait(character) {
  const hair = character.hair;
  const accent = character.accent;
  const skin = character.skin;
  const longHair = character.mood === "long" || character.id === "aerith" || character.id === "tifa";
  const broad = character.mood === "broad";
  const hairPath = character.id === "cloud"
    ? `<path d="M132 206 L192 72 L220 168 L274 54 L280 166 L360 92 L326 202 L398 180 L344 244 L168 246 Z" fill="${hair}"/>`
    : character.mood === "long"
      ? `<path d="M126 128 C230 30, 410 86, 382 308 C368 418, 176 446, 124 316 C92 238, 98 176, 126 128 Z" fill="${hair}"/>`
      : `<path d="M148 134 C224 74, 334 86, 374 152 C400 198, 382 280, 346 322 C298 380, 186 370, 148 312 C110 252, 104 174, 148 134 Z" fill="${hair}"/>`;

  return `
    <ellipse cx="256" cy="468" rx="${broad ? 160 : 122}" ry="96" fill="${character.outfit}"/>
    ${longHair ? `<path d="M130 164 C112 278, 124 382, 210 426 L304 426 C392 380, 408 246, 364 138 Z" fill="${hair}" opacity="0.92"/>` : ""}
    ${hairPath}
    <ellipse cx="256" cy="238" rx="${broad ? 92 : 78}" ry="${broad ? 104 : 108}" fill="${skin}"/>
    <path d="M184 224 C214 206, 230 210, 244 220" stroke="#1f2c38" stroke-width="8" stroke-linecap="round" opacity="0.7"/>
    <path d="M268 220 C292 208, 318 210, 340 226" stroke="#1f2c38" stroke-width="8" stroke-linecap="round" opacity="0.7"/>
    <circle cx="224" cy="246" r="7" fill="#06111b"/>
    <circle cx="300" cy="246" r="7" fill="#06111b"/>
    <path d="M220 300 C248 320, 286 320, 318 302" stroke="#7b3d37" stroke-width="8" stroke-linecap="round" fill="none" opacity="0.55"/>
    ${broad ? `<path d="M176 280 C218 350, 300 350, 340 280 C314 374, 206 376, 176 280 Z" fill="#16100e" opacity="0.82"/>` : ""}
    <path d="M176 156 C214 188, 282 190, 356 164" stroke="${hair}" stroke-width="38" stroke-linecap="round"/>
    <path d="M152 430 C206 392, 308 388, 366 430" stroke="${accent}" stroke-width="8" opacity="0.54" filter="url(#softGlow)"/>
  `;
}

function beastPortrait(character) {
  return `
    <path d="M122 284 C132 140, 292 84, 396 162 C314 158, 262 190, 236 238 C284 228, 350 244, 400 308 C304 294, 214 326, 154 414 C132 372, 118 328, 122 284 Z" fill="${character.skin}"/>
    <path d="M196 134 L226 44 L260 144 Z" fill="${character.skin}"/>
    <path d="M310 132 L386 64 L354 168 Z" fill="${character.skin}"/>
    <path d="M248 224 C296 204, 344 212, 388 250" stroke="#2c130c" stroke-width="15" stroke-linecap="round" fill="none"/>
    <circle cx="306" cy="228" r="10" fill="#06111b"/>
    <path d="M158 384 C222 322, 320 320, 390 372" stroke="${character.accent}" stroke-width="8" fill="none" opacity="0.58" filter="url(#softGlow)"/>
  `;
}

function catPortrait(character) {
  return `
    <ellipse cx="256" cy="440" rx="132" ry="92" fill="${character.outfit}"/>
    <path d="M146 240 L180 110 L232 188 Z" fill="${character.hair}"/>
    <path d="M366 240 L332 110 L280 188 Z" fill="${character.hair}"/>
    <ellipse cx="256" cy="258" rx="116" ry="112" fill="${character.hair}"/>
    <ellipse cx="218" cy="254" rx="16" ry="22" fill="#ffe082"/>
    <ellipse cx="294" cy="254" rx="16" ry="22" fill="#ffe082"/>
    <path d="M244 302 L268 302 L256 320 Z" fill="#ffd2e4"/>
    <path d="M210 342 C238 362, 274 362, 304 342" stroke="${character.accent}" stroke-width="8" fill="none" opacity="0.75"/>
    <circle cx="256" cy="162" r="28" fill="#d9f8ff"/>
  `;
}

function renderSvg(character) {
  const defs = `<linearGradient id="bodyGlow" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${character.accent}" stop-opacity="0.4"/><stop offset="1" stop-color="${character.accent}" stop-opacity="0"/></linearGradient>`;
  const figure = character.mood === "beast" ? beastRender(character) : character.mood === "cat" ? catRender(character) : humanRender(character);

  return svgShell(512, 1600, `
    <rect width="512" height="1600" fill="transparent"/>
    <path d="M68 92 L444 92 L406 1548 L106 1548 Z" fill="url(#bodyGlow)" opacity="0.16"/>
    <path d="M80 80 L432 80" stroke="${character.accent}" stroke-opacity="0.52" stroke-width="3"/>
    <path d="M94 1532 L418 1532" stroke="${character.accent}" stroke-opacity="0.32" stroke-width="3"/>
    ${figure}
    <rect x="110" y="220" width="292" height="1120" fill="${character.accent}" opacity="0.045" filter="url(#softGlow)"/>
  `, defs);
}

function humanRender(character) {
  const broad = character.mood === "broad";
  const longCoat = character.mood === "long" || character.id === "cloud" || character.id === "zack";
  const hair = character.id === "cloud"
    ? `<path d="M176 258 L224 106 L242 230 L298 94 L292 234 L372 154 L330 276 Z" fill="${character.hair}"/>`
    : `<path d="M178 174 C230 110, 334 122, 374 180 C390 240, 356 304, 300 322 L214 318 C166 292, 138 226, 178 174 Z" fill="${character.hair}"/>`;

  const weapon = character.weapon === "sword"
    ? `<rect x="354" y="300" width="38" height="760" rx="10" transform="rotate(18 354 300)" fill="#b6c8d8" opacity="0.64"/><rect x="350" y="300" width="14" height="760" rx="4" transform="rotate(18 350 300)" fill="#1b293b" opacity="0.7"/>`
    : character.weapon === "blade"
      ? `<rect x="380" y="220" width="18" height="1080" rx="8" transform="rotate(16 380 220)" fill="#dcefff" opacity="0.78"/>`
      : "";

  return `
    ${weapon}
    ${longCoat ? `<path d="M144 520 C164 820, 128 1110, 96 1480 L206 1480 L258 700 L320 1480 L426 1480 C392 1104, 356 820, 376 520 Z" fill="${character.outfit}" opacity="0.9"/>` : ""}
    <path d="M176 484 C194 384, 316 374, 342 484 L378 890 C320 940, 194 940, 134 890 Z" fill="${character.outfit}" opacity="0.96"/>
    <path d="M186 894 L226 1478 L160 1478 L124 934 Z" fill="#101928"/>
    <path d="M292 894 L354 1478 L420 1478 L386 934 Z" fill="#101928"/>
    <path d="M156 518 L88 896 L122 930 L200 558 Z" fill="${character.outfit}" opacity="0.86"/>
    <path d="M356 518 L424 896 L390 930 L312 558 Z" fill="${character.outfit}" opacity="0.86"/>
    <ellipse cx="256" cy="294" rx="${broad ? 72 : 58}" ry="${broad ? 82 : 78}" fill="${character.skin}"/>
    ${hair}
    <path d="M172 514 C214 560, 298 560, 342 514" stroke="${character.accent}" stroke-width="8" opacity="0.58" filter="url(#softGlow)"/>
    <path d="M178 926 C220 960, 300 960, 344 926" stroke="${character.accent}" stroke-width="4" opacity="0.28"/>
  `;
}

function beastRender(character) {
  return `
    <path d="M100 960 C132 650, 300 514, 442 690 C376 664, 314 690, 276 744 C344 750, 408 818, 426 934 C318 870, 206 936, 150 1238 C112 1160, 92 1052, 100 960 Z" fill="${character.skin}" opacity="0.9"/>
    <path d="M156 646 L196 428 L238 650 Z" fill="${character.skin}"/>
    <path d="M286 638 L424 484 L370 728 Z" fill="${character.skin}"/>
    <path d="M190 1218 L150 1480 L220 1480 L270 1170 Z" fill="#4b2114"/>
    <path d="M314 1188 L334 1480 L408 1480 L386 1128 Z" fill="#4b2114"/>
    <path d="M196 804 C292 760, 370 810, 430 902" stroke="${character.accent}" stroke-width="8" opacity="0.5" filter="url(#softGlow)"/>
  `;
}

function catRender(character) {
  return `
    <ellipse cx="256" cy="486" rx="94" ry="98" fill="${character.hair}"/>
    <path d="M174 438 L206 284 L250 414 Z" fill="${character.hair}"/>
    <path d="M338 438 L306 284 L262 414 Z" fill="${character.hair}"/>
    <path d="M170 590 C232 540, 314 540, 372 590 L410 1140 C342 1210, 174 1210, 106 1140 Z" fill="${character.outfit}" opacity="0.94"/>
    <path d="M150 1120 L124 1480 L210 1480 L238 1120 Z" fill="#111827"/>
    <path d="M302 1120 L330 1480 L416 1480 L386 1120 Z" fill="#111827"/>
    <path d="M140 1180 C56 1120, 78 936, 160 910" stroke="${character.accent}" stroke-width="26" fill="none" opacity="0.52"/>
    <circle cx="256" cy="326" r="34" fill="#d9f8ff"/>
  `;
}

function sectionSvg(section) {
  const defs = `<radialGradient id="sectionBg" cx="50%" cy="44%" r="72%"><stop stop-color="${section.accent}" stop-opacity="0.26"/><stop offset="0.55" stop-color="#0d315e" stop-opacity="0.58"/><stop offset="1" stop-color="#020816"/></radialGradient>`;
  const body = `
    <rect width="960" height="420" fill="#020816"/>
    <rect width="960" height="420" fill="url(#sectionBg)"/>
    <path d="M-80 346 C180 220, 390 516, 1040 70" stroke="${section.accent}" stroke-width="10" fill="none" opacity="0.24" filter="url(#softGlow)"/>
    <g opacity="0.16">${grid(960, 420, 64, section.accent)}</g>
    <g transform="translate(258 40)" opacity="0.86">${sectionIcon(section.icon, section.accent)}</g>
    <circle cx="480" cy="210" r="174" fill="${section.accent}" opacity="0.045" filter="url(#softGlow)"/>
    <path d="M0 360 L960 360" stroke="${section.accent}" stroke-opacity="0.36" stroke-width="3"/>
    <path d="M60 34 L890 34" stroke="#d6fbff" stroke-opacity="0.18" stroke-width="2"/>
    <rect width="960" height="420" filter="url(#fineNoise)" opacity="0.34"/>
  `;

  return svgShell(960, 420, body, defs);
}

function sectionIconSvg(section) {
  const defs = `<radialGradient id="iconBg" cx="50%" cy="42%" r="70%"><stop stop-color="${section.accent}" stop-opacity="0.42"/><stop offset="0.58" stop-color="#0b356f" stop-opacity="0.62"/><stop offset="1" stop-color="#020816"/></radialGradient>`;
  const body = `
    <rect width="512" height="512" fill="#020816"/>
    <rect width="512" height="512" fill="url(#iconBg)"/>
    <circle cx="256" cy="256" r="194" fill="none" stroke="${section.accent}" stroke-opacity="0.2" stroke-width="16"/>
    <circle cx="256" cy="256" r="226" fill="none" stroke="#d6fbff" stroke-opacity="0.12" stroke-width="2"/>
    <g opacity="0.14">${grid(512, 512, 64, section.accent)}</g>
    <g transform="translate(50 70) scale(0.96)" opacity="0.92">${sectionIcon(section.icon, section.accent)}</g>
    <path d="M56 442 H456" stroke="${section.accent}" stroke-opacity="0.48" stroke-width="4"/>
    <rect width="512" height="512" filter="url(#fineNoise)" opacity="0.32"/>
  `;

  return svgShell(512, 512, body, defs);
}

function sectionIcon(icon, accent) {
  const stroke = `stroke="${accent}" stroke-width="18" stroke-linecap="round" stroke-linejoin="round" fill="none" filter="url(#softGlow)"`;
  switch (icon) {
    case "clock":
      return `<circle cx="160" cy="150" r="92" ${stroke}/><path d="M160 92 L160 154 L214 190" ${stroke}/><circle cx="322" cy="164" r="30" fill="${accent}" opacity="0.6"/>`;
    case "party":
      return `<circle cx="118" cy="112" r="46" fill="${accent}" opacity="0.54"/><circle cx="226" cy="94" r="54" fill="${accent}" opacity="0.34"/><circle cx="328" cy="124" r="44" fill="${accent}" opacity="0.42"/><path d="M52 278 C96 210, 150 206, 190 278 M158 278 C212 194, 278 194, 334 278 M282 278 C322 218, 370 222, 410 278" ${stroke}/>`;
    case "orb":
      return `<circle cx="210" cy="164" r="116" fill="${accent}" opacity="0.32" filter="url(#softGlow)"/><circle cx="210" cy="164" r="72" fill="${accent}" opacity="0.62"/><path d="M96 164 C148 118, 260 110, 330 172" ${stroke}/>`;
    case "sword":
      return `<path d="M64 296 L338 22 L384 68 L110 342 Z" fill="${accent}" opacity="0.48" filter="url(#softGlow)"/><path d="M176 252 L260 336 M130 298 L214 382" ${stroke}/>`;
    case "crate":
      return `<path d="M78 104 L336 52 L408 116 L156 176 Z M156 176 L408 116 L396 300 L148 360 Z M78 104 L156 176 L148 360 L62 274 Z" ${stroke}/>`;
    case "chip":
      return `<rect x="108" y="78" width="240" height="210" rx="24" ${stroke}/><path d="M156 136 H300 M156 190 H300 M156 244 H246" ${stroke}/><path d="M84 126 H36 M84 184 H36 M84 242 H36 M372 126 H420 M372 184 H420 M372 242 H420" ${stroke}/>`;
    case "scanner":
      return `<path d="M82 206 C136 98, 306 88, 386 204 C316 284, 174 286, 82 206 Z" ${stroke}/><circle cx="238" cy="202" r="52" ${stroke}/><path d="M58 88 H150 M326 88 H418 M58 318 H150 M326 318 H418" ${stroke}/>`;
    case "trophy":
      return `<path d="M150 80 H310 V176 C310 246, 258 284, 230 284 C202 284, 150 246, 150 176 Z" ${stroke}/><path d="M150 116 H78 C78 204, 116 230, 158 228 M310 116 H382 C382 204, 344 230, 302 228 M230 284 V346 M164 346 H296" ${stroke}/>`;
    case "cards":
      return `<rect x="102" y="84" width="152" height="214" rx="16" transform="rotate(-10 102 84)" ${stroke}/><rect x="232" y="72" width="152" height="214" rx="16" transform="rotate(10 232 72)" ${stroke}/><circle cx="196" cy="178" r="28" fill="${accent}" opacity="0.5"/>`;
    case "flag":
      return `<path d="M120 330 V70 M120 82 C202 38, 266 116, 362 72 V226 C268 274, 202 196, 120 238" ${stroke}/>`;
    default:
      return `<path d="M216 52 L348 128 V282 L216 358 L84 282 V128 Z" ${stroke}/><path d="M216 102 V308 M110 144 L322 266 M322 144 L110 266" ${stroke}/>`;
  }
}

function humanSilhouette(character, x, y, width, height) {
  const c = {
    ...character,
    accent: character.accent,
    outfit: "#091021",
    hair: "#d8f5ff",
    skin: "#bdfcff",
  };

  return `<g transform="translate(${x} ${y}) scale(${width / 512} ${height / 1600})">${humanRender(c)}</g>`;
}

function grid(width, height, step, color) {
  const lines = [];
  for (let x = 0; x <= width; x += step) {
    lines.push(`<path d="M${x} 0 V${height}" stroke="${color}" stroke-opacity="0.32" stroke-width="1"/>`);
  }
  for (let y = 0; y <= height; y += step) {
    lines.push(`<path d="M0 ${y} H${width}" stroke="${color}" stroke-opacity="0.26" stroke-width="1"/>`);
  }
  return lines.join("");
}

function pseudo(seed, axis) {
  const x = Math.sin(seed * 127.1 + axis * 311.7) * 43758.5453;
  return x - Math.floor(x);
}
