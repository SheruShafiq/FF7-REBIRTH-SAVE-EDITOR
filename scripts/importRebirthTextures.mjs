import { promises as fs } from "node:fs";
import path from "node:path";

const root = process.cwd();
const sourceDir = path.join(root, "public", "Common");
const assetRoot = path.join(root, "public", "game-assets");
const manifestPath = path.join(root, "src", "domain", "rebirth", "importedVisualAssetManifest.ts");
const reportPath = path.join(assetRoot, "asset-import-report.json");
const assetMapPath = path.join(assetRoot, "ASSET_MAP.md");
const unmatchedRoot = path.join(assetRoot, "couldnt-match");
const dryRun = process.argv.includes("--dry-run");

const standardItemSources = {
  Adrenaline: "U_Com_Billboard_it_speed.png",
  Antidote: "U_Com_Billboard_it_poisona.png",
  "Armor-Piercing Grenade": "U_Com_Billboard_it_supergrenade.png",
  "Black Materia": "U_Com_Billboard_key_BlackMateria.png",
  Celeris: "U_Com_Billboard_it_speed.png",
  "Clear Materia": "U_Com_Billboard_key_ClearMateria.png",
  Cushion: "U_Com_Billboard_it_campitem_001.png",
  "Dry Ether": "U_Com_Billboard_it_ateldry.png",
  "Echo Mist": "U_Com_Billboard_it_echo.png",
  Elixir: "U_Com_Billboard_it_elixir.png",
  Ether: "U_Com_Billboard_it_atel.png",
  "Giga-Potion": "U_Com_Billboard_it_gpotion.png",
  "Gold Needle": "U_Com_Billboard_it_soft.png",
  Grenade: "U_Com_Billboard_it_grenade.png",
  "Hazardous Material": "U_Com_Billboard_it_toxic.png",
  "Hi-Ether": "U_Com_Billboard_it_hiatel.png",
  "Hi-Potion": "U_Com_Billboard_it_hpotion.png",
  "Item Chocowhistle": "U_Com_Billboard_key_ChocoboWhistle.png",
  "Item Transmuter": "U_Com_Billboard_key_ItemCraftSystem.png",
  "Maiden's Kiss": "U_Com_Billboard_it_maidenOfKiss.png",
  "Mega-Potion": "U_Com_Billboard_it_mpotion.png",
  "Mist Giga-Potion": "U_Com_Billboard_it_mistgpotion.png",
  "Mist Hi-Potion": "U_Com_Billboard_it_misthpotion.png",
  "Mist Mega-Potion": "U_Com_Billboard_it_mistmpotion.png",
  "Mist Potion": "U_Com_Billboard_it_mistpotion.png",
  "Mixed Hi-Potion": "U_Com_Billboard_it_mixhpotion.png",
  "Mixed Potion": "U_Com_Billboard_it_mixpotion.png",
  "Molotov Cocktail": "U_Com_Billboard_it_molotov.png",
  "Orb of Gravity": "U_Com_Billboard_it_gravity.png",
  "Phoenix Down": "U_Com_Billboard_it_phenxtal.png",
  "Phoenix Draft": "U_Com_Billboard_it_phenxtal.png",
  Potion: "U_Com_Billboard_it_potion.png",
  Remedy: "U_Com_Billboard_it_universal.png",
  Sedative: "U_Com_Billboard_it_sedative.png",
  "Shinra-8 Tournament Trophy": "U_Com_Billboard_key_CardGameTrophy.png",
  "Smelling Salts": "U_Com_Billboard_it_stimulant.png",
  Spiderweb: "U_Com_Billboard_it_slow.png",
  "Turbo Ether": "U_Com_Billboard_it_hatel.png",
  "White Materia": "U_Com_Billboard_key_WhiteMateria.png",
  "X-Potion": "U_Com_Billboard_it_xpotion.png",
};

const keyItemSources = {
  "Bird Trap": "U_Com_Billboard_key_qst18_BirdTrap.png",
  "Boiler Valve": "U_Com_Billboard_key_qst14_BoilerValve.png",
  "Cat Food": "U_Com_Billboard_key_qst34_CatFood.png",
  "Celestiograph": "U_Com_Billboard_key_qst29_StorageDevice.png",
  "Companion Card for Aerith": "U_Com_Billboard_key_CostaMeetUpCard_Aerith.png",
  "Companion Card for Cloud": "U_Com_Billboard_key_CostaMeetUpCard_Cloud.png",
  "Companion Card for Tifa": "U_Com_Billboard_key_CostaMeetUpCard_Tifa.png",
  "Gysahl Greens": "U_Com_Billboard_key_ChocoboFood.png",
  "Instant Camera": "U_Com_Billboard_key_qst27_Camera.png",
  "Mako Meter": "U_Com_Billboard_key_qst30_MakoMesureDevice.png",
  "Security Card": "U_Com_Billboard_key_qst35_SecurityCard.png",
  "UV-A Flashlight": "U_Com_Billboard_key_qst17_InvestigationLight.png",
  Vibrodetector: "U_Com_Billboard_key_qst32_VibrationSensor.png",
};

const outfitSourcesByLabel = {
  Alphreid: "U_Com_ChangeClothes_Cloud_05.png",
  "Court Jester": "U_Com_ChangeClothes_CaitSith_02.png",
  "Floral Delight": "U_Com_ChangeClothes_Aerirth_02.png",
  Hellhound: "U_Com_ChangeClothes_RedXIII_02.png",
  "Junon Naval Uniform": "U_Com_ChangeClothes_Barret_02.png",
  "Majestic Glamour": "U_Com_ChangeClothes_Tifa_02.png",
  "Midgar Infantry Uniform: Aerith": "U_Com_ChangeClothes_Aerirth_04.png",
  "Midgar Infantry Uniform: Cloud": "U_Com_ChangeClothes_Cloud_05.png",
  "Midgar Infantry Uniform: Tifa": "U_Com_ChangeClothes_Tifa_04.png",
  "Moogle Hat & Cape": "U_Com_ChangeClothes_Yuffie_02.png",
  "Ocean Chocobo": "U_Com_ChangeClothes_Cloud_02.png",
  "Pink Mermaid": "U_Com_ChangeClothes_Aerirth_03.png",
  "Shining Spirit": "U_Com_ChangeClothes_Tifa_03.png",
  "Summer Orange": "U_Com_ChangeClothes_Yuffie_03.png",
  "Wild Surf": "U_Com_ChangeClothes_Cloud_03.png",
  "Wutai Pop Star": "U_Com_ChangeClothes_Yuffie_04.png",
};

const outfitResourceSources = {
  aerithOutfits: {
    0: "U_Com_ChangeClothes_Aerirth_01.png",
    1: "U_Com_ChangeClothes_Aerirth_02.png",
    2: "U_Com_ChangeClothes_Aerirth_03.png",
    3: "U_Com_ChangeClothes_Aerirth_04.png",
    4: "U_Com_ChangeClothes_Aerirth_04.png",
  },
  barretOutfits: {
    0: "U_Com_ChangeClothes_Barret_01.png",
    1: "U_Com_ChangeClothes_Barret_02.png",
    2: "U_Com_ChangeClothes_Barret_01.png",
    3: "U_Com_ChangeClothes_Barret_01.png",
  },
  caitSithOutfits: {
    0: "U_Com_ChangeClothes_CaitSith_01.png",
    1: "U_Com_ChangeClothes_CaitSith_02.png",
  },
  cloudOutfits: {
    0: "U_Com_ChangeClothes_Cloud_01.png",
    1: "U_Com_ChangeClothes_Cloud_02.png",
    2: "U_Com_ChangeClothes_Cloud_03.png",
    3: "U_Com_ChangeClothes_Cloud_05.png",
    4: "U_Com_ChangeClothes_Cloud_05.png",
    5: "U_Com_ChangeClothes_Cloud_05.png",
    6: "U_Com_ChangeClothes_Cloud_05.png",
  },
  redXiiiOutfits: {
    0: "U_Com_ChangeClothes_RedXIII_01.png",
    1: "U_Com_ChangeClothes_RedXIII_02.png",
    2: "U_Com_ChangeClothes_RedXIII_01.png",
  },
  tifaOutfits: {
    0: "U_Com_ChangeClothes_Tifa_01.png",
    1: "U_Com_ChangeClothes_Tifa_02.png",
    2: "U_Com_ChangeClothes_Tifa_03.png",
    3: "U_Com_ChangeClothes_Tifa_04.png",
    4: "U_Com_ChangeClothes_Tifa_04.png",
    5: "U_Com_ChangeClothes_Tifa_01.png",
  },
  yuffieOutfits: {
    0: "U_Com_ChangeClothes_Yuffie_01.png",
    1: "U_Com_ChangeClothes_Yuffie_03.png",
    2: "U_Com_ChangeClothes_Yuffie_02.png",
    3: "U_Com_ChangeClothes_Yuffie_04.png",
  },
};

const characterPortraitSources = {
  aerith: "U_Com_Billboard_Chara003_T00.png",
  barret: "U_Com_Billboard_Chara001_T00.png",
  "cait-sith": "U_Com_Billboard_Chara006_T00.png",
  cloud: "U_Com_Billboard_Chara000_T00.png",
  "red-xiii": "U_Com_Billboard_Chara004_T00.png",
  sephiroth: "U_Com_Billboard_Chara008_T00.png",
  tifa: "U_Com_Billboard_Chara002_T00.png",
  yuffie: "U_Com_Billboard_Chara005_T00.png",
  zack: "U_Com_Billboard_Chara007_T00.png",
};

const characterRenderSources = {
  aerith: "U_Com_ChangeClothes_Aerirth_01.png",
  barret: "U_Com_ChangeClothes_Barret_01.png",
  "cait-sith": "U_Com_ChangeClothes_CaitSith_01.png",
  cloud: "U_Com_ChangeClothes_Cloud_01.png",
  "red-xiii": "U_Com_ChangeClothes_RedXIII_01.png",
  tifa: "U_Com_ChangeClothes_Tifa_01.png",
  yuffie: "U_Com_ChangeClothes_Yuffie_01.png",
};

const materiaColorSources = {
  0: "U_Com_Billboard_Materia_Green.png",
  1: "U_Com_Billboard_Materia_Blue.png",
  2: "U_Com_Billboard_Materia_Yellow.png",
  3: "U_Com_Billboard_Materia_Purple.png",
  4: "U_Com_Billboard_Materia_Red.png",
};

const summonCrystalSources = {
  Alexander: "U_Com_Billboard_it_crystal_Alexander1.png",
  "Bahamut Arisen": "U_Com_Billboard_it_crystal_NeoBahamut1.png",
  Kujata: "U_Com_Billboard_it_crystal_Kjata1.png",
  Odin: "U_Com_Billboard_it_crystal_Odin1.png",
  Phoenix: "U_Com_Billboard_it_crystal_Phoenix1.png",
  Titan: "U_Com_Billboard_it_crystal_Titan1.png",
};

const weaponPrefixes = [
  { count: 7, prefix: "W_TSW" },
  { count: 7, prefix: "W_GUN" },
  { count: 7, prefix: "W_GLV" },
  { count: 7, prefix: "W_ROD" },
  { count: 7, prefix: "W_CLR" },
  { count: 7, prefix: "W_SHR" },
  { count: 7, prefix: "W_MGP" },
  { count: 1, prefix: "W_SWD" },
  { count: 1, prefix: "W_SWD" },
];

const fallbackSources = {
  accessory: {
    source: "U_Com_Billboard_ItemCover_Accessory.png",
    target: "icons/accessories/accessory.png",
  },
  armor: {
    source: "U_Com_Billboard_ItemCover_Protector.png",
    target: "icons/armor/armor.png",
  },
  card: {
    source: "U_Com_Billboard_CardGame_CardBack.png",
    target: "queens-blood/ui/card-back.png",
  },
  chocoboGear: {
    source: "U_Com_ChocoboCustomize_Head_01.png",
    target: "icons/chocobo-gear/chocobo-gear.png",
  },
  folio: {
    source: "Folio bg.png",
    target: "icons/folios/folio.png",
  },
  item: {
    source: "U_Com_Billboard_ItemCover_Item.png",
    target: "icons/items/item.png",
  },
  keyItem: {
    source: "U_Com_Billboard_ItemCover_KeyItem.png",
    target: "icons/key-items/key-item.png",
  },
  materia: {
    source: "U_Com_Billboard_ItemCover_Materia.png",
    target: "icons/materia/materia.png",
  },
  material: {
    source: "U_Com_Billboard_it_material_other.png",
    target: "icons/materials/material.png",
  },
  outfit: {
    source: "U_Com_ChangeClothes_Cloud_01.png",
    target: "icons/outfits/outfit.png",
  },
  record: {
    source: "U_Com_Billboard_ItemCover_Record.png",
    target: "icons/items/record.png",
  },
  treasure: {
    source: "U_Com_Billboard_ItemCover_Record.png",
    target: "icons/treasure-trove/treasure.png",
  },
  weapon: {
    source: "U_Com_Billboard_ItemCover_Weapon.png",
    target: "icons/weapons/weapon.png",
  },
};

const sectionSources = {
  challenges: "U_Com_VR_Bg1.png",
  "enemy-intel": "U_Com_Billboard_ResearchTarget_Summon_11.png",
  events: "U_Com_Billboard_Quest01_Parent.png",
  "experimental-progress": "U_Com_Billboard_key_WorldReport.png",
  general: "U_Com_Billboard_ItemCover_Record.png",
  inventory: "U_Com_Billboard_ItemCover_Item.png",
  "item-transmuter": "U_Com_Billboard_key_ItemCraftSystem.png",
  materia: "U_Com_Billboard_ItemCover_Materia.png",
  "mini-games": "U_Com_Billboard_CardGame_Bg.png",
  party: "U_Com_Billboard_Chara000_T00.png",
  weapons: "U_Com_Billboard_ItemCover_Weapon.png",
};

const commonWords = new Set([
  "a",
  "an",
  "and",
  "for",
  "ii",
  "iii",
  "iv",
  "ix",
  "mk",
  "of",
  "the",
  "to",
  "v",
  "vi",
  "vii",
  "viii",
  "vol",
  "x",
  "xi",
  "xii",
  "xiii",
  "xiv",
  "xv",
  "xvi",
]);

async function main() {
  const resources = await readResources();
  const allSourceFiles = await readSourceFiles();
  const sourceSet = new Set(allSourceFiles);
  const pngFiles = allSourceFiles.filter((file) => file.toLowerCase().endsWith(".png"));
  const assignments = new Map();
  const targetAssignments = new Map();
  const missingSources = [];
  const manifest = emptyManifest();

  const assign = (source, target, category, reason) => {
    if (!sourceSet.has(source)) {
      missingSources.push({ category, reason, source, target });
      return false;
    }

    const existing = targetAssignments.get(target);
    if (existing && existing !== source) {
      return false;
    }

    targetAssignments.set(target, source);
    const record = assignments.get(source) || {
      category,
      reasons: new Set(),
      source,
      targets: new Set(),
    };
    record.targets.add(target);
    record.reasons.add(reason);
    assignments.set(source, record);
    return true;
  };

  wireFallbacks(assign, manifest);
  wireSections(assign, manifest);
  wireCharacters(assign, manifest);
  wireMateria(assign, manifest, resources.materiaList);
  wireWeapons(assign, manifest, resources.weaponList, pngFiles);
  wireArmorAndAccessories(assign, manifest, resources.itemList, pngFiles);
  wireItems(assign, manifest, resources.itemList, pngFiles, assignments);
  wireChocoboGear(assign, manifest, resources.itemList);
  wireCards(assign, manifest, resources.itemList, sourceSet);
  wireOutfitResources(assign, manifest);

  const matchedSources = new Set(assignments.keys());
  const unmatched = allSourceFiles
    .filter((file) => !matchedSources.has(file))
    .map((file) => ({
      category: unmatchedCategory(file),
      source: file,
      target: toAssetPath("couldnt-match", unmatchedCategory(file), file),
    }));

  const assignmentList = [...assignments.values()]
    .map((entry) => ({
      category: entry.category,
      reasons: [...entry.reasons].sort(),
      source: entry.source,
      targets: [...entry.targets].sort(),
    }))
    .sort((a, b) => a.source.localeCompare(b.source));

  const report = {
    dryRun,
    generatedAt: new Date().toISOString(),
    matchedSourceFiles: matchedSources.size,
    missingSources,
    sourceDirectory: path.relative(root, sourceDir),
    sourceFiles: allSourceFiles.length,
    sourcePngFiles: pngFiles.length,
    targetFiles: targetAssignments.size,
    unmatchedFiles: unmatched.length,
    categories: categoryCounts(assignmentList, unmatched),
    assignments: assignmentList,
    unmatched,
  };

  if (!dryRun) {
    await writeAssignedFiles(assignments);
    await moveUnmatchedFiles(unmatched);
    await writeManifest(manifest);
    await writeJson(reportPath, report);
    await writeAssetMap(report, manifest);
    await removeSourceDirIfEmpty();
  }

  printSummary(report);
}

async function readResources() {
  const resourcePath = path.join(root, "src", "domain", "rebirth", "resource.ts");
  const source = await fs.readFile(resourcePath, "utf8");

  return {
    itemList: extractArray(source, "itemList"),
    materiaList: extractArray(source, "materiaList"),
    weaponList: extractArray(source, "weaponList"),
  };
}

function extractArray(source, name) {
  const start = source.indexOf(`export const ${name} = [`);
  if (start < 0) {
    throw new Error(`Unable to find ${name} in resource.ts`);
  }

  const open = source.indexOf("[", start);
  let depth = 0;
  let quote = "";
  let escaped = false;

  for (let index = open; index < source.length; index += 1) {
    const character = source[index];

    if (quote) {
      if (escaped) {
        escaped = false;
      } else if (character === "\\") {
        escaped = true;
      } else if (character === quote) {
        quote = "";
      }
      continue;
    }

    if (character === "'" || character === '"' || character === "`") {
      quote = character;
      continue;
    }

    if (character === "[") {
      depth += 1;
    } else if (character === "]") {
      depth -= 1;
      if (depth === 0) {
        return Function(`return (${source.slice(open, index + 1)});`)();
      }
    }
  }

  throw new Error(`Unable to parse ${name} in resource.ts`);
}

async function readSourceFiles() {
  try {
    const entries = await fs.readdir(sourceDir, { withFileTypes: true });

    return entries.filter((entry) => entry.isFile()).map((entry) => entry.name).sort(naturalCompare);
  } catch (error) {
    if (error && error.code === "ENOENT") {
      throw new Error("public/Common was not found. Put the exported texture files there before running the importer.");
    }

    throw error;
  }
}

function emptyManifest() {
  return {
    characters: {},
    fallbacks: {},
    itemsByIndex: {},
    materiaByType: {},
    outfitResources: {},
    sections: {},
    summonMateriaByIndex: {},
    weaponsByIndex: {},
  };
}

function wireFallbacks(assign, manifest) {
  Object.entries(fallbackSources).forEach(([key, entry]) => {
    if (assign(entry.source, entry.target, "fallbacks", `${key} fallback`)) {
      manifest.fallbacks[key] = entry.target;
    }
  });
}

function wireSections(assign, manifest) {
  Object.entries(sectionSources).forEach(([section, source]) => {
    const art = toAssetPath("sections", `${section}.png`);
    const icon = toAssetPath("section-icons", `${section}.png`);

    if (assign(source, art, "sections", `${section} section art`)) {
      assign(source, icon, "sections", `${section} section icon`);
      manifest.sections[section] = { art, icon };
    }
  });
}

function wireCharacters(assign, manifest) {
  Object.entries(characterPortraitSources).forEach(([id, source]) => {
    const target = toAssetPath("characters", "portraits", `${id}.png`);

    if (assign(source, target, "characters", `${id} portrait`)) {
      manifest.characters[id] = { ...manifest.characters[id], portrait: target };
    }
  });

  Object.entries(characterRenderSources).forEach(([id, source]) => {
    const target = toAssetPath("characters", "renders", `${id}.png`);

    if (assign(source, target, "characters", `${id} render`)) {
      manifest.characters[id] = { ...manifest.characters[id], render: target };
    }
  });
}

function wireMateria(assign, manifest, materiaList) {
  Object.entries(materiaColorSources).forEach(([type, source]) => {
    const color = materiaColorName(Number(type));
    const target = toAssetPath("icons", "materia", `${color}.png`);

    if (assign(source, target, "materia", `${color} materia icon`)) {
      manifest.materiaByType[type] = target;
    }
  });

  materiaList.forEach((materia) => {
    const source = summonCrystalSources[materia.name];

    if (source) {
      const target = toAssetPath("icons", "summons", `${slug(materia.name)}.png`);

      if (assign(source, target, "summons", `${materia.name} summon crystal`)) {
        manifest.summonMateriaByIndex[String(materia.index)] = target;
      }
    }
  });
}

function wireWeapons(assign, manifest, weaponList, files) {
  let weaponOffset = 0;

  weaponPrefixes.forEach(({ count, prefix }) => {
    const sources = files
      .filter((file) => file.startsWith(`U_Com_Billboard_${prefix}_`) && file.endsWith(".png"))
      .sort(naturalCompare)
      .slice(0, count);

    for (let index = 0; index < count; index += 1) {
      const weapon = weaponList[weaponOffset + index];
      const source = sources[index] || sources[0];

      if (weapon && source) {
        const target = toAssetPath("icons", "weapons", `${slug(weapon.name)}-${hex(weapon.index)}.png`);

        if (assign(source, target, "weapons", `${weapon.name} weapon icon`)) {
          manifest.weaponsByIndex[String(weapon.index)] = target;
        }
      }
    }

    weaponOffset += count;
  });
}

function wireArmorAndAccessories(assign, manifest, itemList, files) {
  const armors = itemList.filter((item) => item.type === 0x4);
  const armorSources = files.filter((file) => file.startsWith("U_Com_Billboard_E_ARM_")).sort(naturalCompare);
  const accessories = itemList.filter((item) => item.type === 0x5);
  const accessorySources = files.filter((file) => file.startsWith("U_Com_Billboard_E_ACC")).sort(naturalCompare);

  armors.forEach((item, index) => {
    const source = armorSources[index];

    if (source) {
      const target = toAssetPath("icons", "armor", `${slug(item.name)}-${hex(item.index)}.png`);

      if (assign(source, target, "armor", `${item.name} armor icon`)) {
        manifest.itemsByIndex[String(item.index)] = target;
      }
    }
  });

  accessories.forEach((item, index) => {
    const source = accessorySources[index];

    if (source) {
      const target = toAssetPath("icons", "accessories", `${slug(item.name)}-${hex(item.index)}.png`);

      if (assign(source, target, "accessories", `${item.name} accessory icon`)) {
        manifest.itemsByIndex[String(item.index)] = target;
      }
    }
  });
}

function wireItems(assign, manifest, itemList, files, assignments) {
  const keyCandidates = files
    .filter((file) => /^U_Com_Billboard_(key_|it_key_)/u.test(file))
    .sort(naturalCompare);

  itemList.forEach((item) => {
    if (manifest.itemsByIndex[String(item.index)]) {
      return;
    }

    const configuredSource = standardItemSources[item.name] || keyItemSources[item.name] || outfitSourcesByLabel[item.name] || folioSource(item.name);

    if (configuredSource) {
      assignItemSource(assign, manifest, item, configuredSource, "direct item map");
      return;
    }

    if (item.type === 0x1) {
      const materialSource = materialSourceForIndex(item.index);

      if (materialSource) {
        assignItemSource(assign, manifest, item, materialSource, "material index map");
      }
      return;
    }

    if (item.type === 0xa) {
      manifest.itemsByIndex[String(item.index)] = fallbackSources.keyItem.target;
      return;
    }

    if (item.type === 0xe) {
      manifest.itemsByIndex[String(item.index)] = fallbackSources.treasure.target;
      return;
    }

    if (item.type === 0x2 || item.type === 0xb || item.type === 0x8) {
      const best = bestSourceForName(item.name, keyCandidates.filter((file) => !assignments.has(file)));

      if (best && best.score >= 0.72) {
        assignItemSource(assign, manifest, item, best.source, `fuzzy item map ${best.score.toFixed(2)}`);
      }
    }
  });
}

function assignItemSource(assign, manifest, item, source, reason) {
  const target = itemTarget(item);

  if (assign(source, target, itemCategory(item), `${item.name} ${reason}`)) {
    manifest.itemsByIndex[String(item.index)] = target;
  } else if (source in fallbackSources) {
    manifest.itemsByIndex[String(item.index)] = fallbackSources[source].target;
  }
}

function wireChocoboGear(assign, manifest, itemList) {
  const suffixes = ["01", "02", "03", "04", "05", "06", "07", "08", "10", "11", "12"];
  const pieces = ["Head", "Body", "Foot"];
  const chocoboGear = itemList.filter((item) => item.type === 0xc);

  chocoboGear.forEach((item, index) => {
    if (manifest.itemsByIndex[String(item.index)]) {
      return;
    }

    const source = `U_Com_ChocoboCustomize_${pieces[index % 3]}_${suffixes[Math.floor(index / 3)]}.png`;
    const target = toAssetPath("icons", "chocobo-gear", `${slug(item.name)}-${hex(item.index)}.png`);

    if (assign(source, target, "chocobo-gear", `${item.name} chocobo gear icon`)) {
      manifest.itemsByIndex[String(item.index)] = target;
    }
  });
}

function wireCards(assign, manifest, itemList, sourceSet) {
  let packIndex = 0;

  itemList
    .filter((item) => item.type === 0xd)
    .forEach((item) => {
      const cardMatch = item.name.match(/^Card\s+(\d+):/u);

      if (cardMatch) {
        const cardNumber = Number(cardMatch[1]);
        const source = firstExistingSource(sourceSet, [
          `U_Com_Billboard_CardGame_Card_${String(cardNumber).padStart(3, "0")}.png`,
          `U_Com_Billboard_CardGame_Card_${cardNumber}.png`,
          `U_Com_Billboard_CardGame_Card_${String(cardNumber).padStart(2, "0")}.png`,
        ]);

        if (source) {
          const target = toAssetPath("queens-blood", "cards", `card-${String(cardNumber).padStart(3, "0")}.png`);

          if (assign(source, target, "queens-blood", `${item.name} Queen's Blood card`)) {
            manifest.itemsByIndex[String(item.index)] = target;
          }
        }
        return;
      }

      if (item.name.startsWith("QB Booster Pack:")) {
        const source = `U_Com_Billboard_it_minigamecardPack_${String(packIndex).padStart(3, "0")}.png`;
        const target = toAssetPath("queens-blood", "packs", `pack-${String(packIndex).padStart(3, "0")}.png`);

        if (assign(source, target, "queens-blood", `${item.name} booster pack`)) {
          manifest.itemsByIndex[String(item.index)] = target;
        }

        packIndex += 1;
      }
    });
}

function wireOutfitResources(assign, manifest) {
  Object.entries(outfitResourceSources).forEach(([resource, entries]) => {
    manifest.outfitResources[resource] = {};

    Object.entries(entries).forEach(([index, source]) => {
      const target = toAssetPath("characters", "outfits", resource.replace(/Outfits$/u, ""), `${String(index).padStart(2, "0")}.png`);

      if (assign(source, target, "outfits", `${resource} option ${index}`)) {
        manifest.outfitResources[resource][index] = target;
      }
    });
  });
}

function folioSource(name) {
  if (name === "Cloud's Folio" || name.startsWith("The Art of Swordplay")) {
    return "U_Com_Billboard_key_SkillBook_Cloud.png";
  }
  if (name === "Barret's Folio" || name.startsWith("Sharpshooter's Companion")) {
    return "U_Com_Billboard_key_SkillBook_Barret.png";
  }
  if (name === "Tifa's Folio" || name.startsWith("Way of the Fist")) {
    return "U_Com_Billboard_key_SkillBook_Tifa.png";
  }
  if (name === "Aerith's Folio" || name.startsWith("Telluric Scriptures")) {
    return "U_Com_Billboard_key_SkillBook_Aerith.png";
  }
  if (name === "Red XIII's Folio" || name.startsWith("Tale of the Red Warrior")) {
    return "U_Com_Billboard_key_SkillBook_RedXIII.png";
  }
  if (name === "Yuffie's Folio" || name.startsWith("Secrets of the Ninja")) {
    return "U_Com_Billboard_key_SkillBook_Yuffie.png";
  }
  if (name === "Cait Sith's Folio" || name.startsWith("Fortunes Untold")) {
    return "U_Com_Billboard_key_SkillBook_CaitSith.png";
  }

  return undefined;
}

function materialSourceForIndex(index) {
  const ranges = [
    [0x12c, "material_grass", 5, 1],
    [0x141, "material_rock", 13, 1],
    [0x155, "material_wood", 11, 1],
    [0x169, "material_leather", 2, 1],
    [0x17d, "material_bone", 2, 1],
    [0x191, "material_other", 7, 1],
    [0x1a5, "material_jewelry", 3, 1],
    [0x1af, "material_enemy", 2, 1],
    [0x1eb, "material_senemy", 6, 1],
    [0x1f1, "material_senemy", 6, 101],
    [0x1f7, "material_unique", 8, 1],
  ];

  for (const [start, prefix, count, suffixStart] of ranges) {
    if (index >= start && index < start + count) {
      const suffix = String(suffixStart + index - start).padStart(3, "0");

      return `U_Com_Billboard_it_${prefix}_${suffix}.png`;
    }
  }

  return undefined;
}

function itemTarget(item) {
  const filename = `${slug(item.name)}-${hex(item.index)}.png`;

  switch (item.type) {
    case 0x0:
      return toAssetPath("icons", "items", `${slug(item.name)}.png`);
    case 0x1:
      return toAssetPath("icons", "materials", `${slug(item.name)}-${hex(item.index)}.png`);
    case 0x2:
      return toAssetPath("icons", "key-items", filename);
    case 0x8:
      return toAssetPath("icons", "tokens", filename);
    case 0x9:
      return toAssetPath("icons", "outfits", filename);
    case 0xa:
      return toAssetPath("icons", "transmuter-chips", filename);
    case 0xb:
      return toAssetPath("icons", "folios", filename);
    case 0xc:
      return toAssetPath("icons", "chocobo-gear", filename);
    case 0xd:
      return toAssetPath("queens-blood", "cards", filename);
    case 0xe:
      return toAssetPath("icons", "treasure-trove", filename);
    default:
      return toAssetPath("icons", "items", filename);
  }
}

function itemCategory(item) {
  switch (item.type) {
    case 0x0:
      return "items";
    case 0x1:
      return "materials";
    case 0x2:
      return "key-items";
    case 0x4:
      return "armor";
    case 0x5:
      return "accessories";
    case 0x8:
      return "tokens";
    case 0x9:
      return "outfits";
    case 0xa:
      return "transmuter-chips";
    case 0xb:
      return "folios";
    case 0xc:
      return "chocobo-gear";
    case 0xd:
      return "queens-blood";
    case 0xe:
      return "treasure-trove";
    default:
      return "items";
  }
}

function bestSourceForName(name, candidates) {
  const itemTokens = tokens(name).filter((token) => !commonWords.has(token));
  const itemNorm = normalized(name);

  if (!itemTokens.length) {
    return undefined;
  }

  return candidates
    .map((source) => {
      const sourceLabel = source
        .replace(/\.png$/iu, "")
        .replace(/^U_Com_Billboard_/u, "")
        .replace(/^it_key_/u, "")
        .replace(/^key_/u, "")
        .replace(/^qst\d+_/u, "");
      const sourceNorm = normalized(sourceLabel);
      const sourceTokens = tokens(sourceLabel).filter((token) => !commonWords.has(token));
      const overlap = itemTokens.filter((token) => sourceTokens.includes(token)).length;
      const tokenScore = overlap / itemTokens.length;
      const exactScore = itemNorm === sourceNorm ? 1 : 0;
      const containsScore = itemTokens.length > 1 && (sourceNorm.includes(itemNorm) || itemNorm.includes(sourceNorm)) ? 0.86 : 0;

      return {
        score: Math.max(exactScore, containsScore, tokenScore),
        source,
      };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.source.localeCompare(b.source))[0];
}

async function writeAssignedFiles(assignments) {
  for (const entry of assignments.values()) {
    const source = path.join(sourceDir, entry.source);
    const targets = [...entry.targets].sort();

    for (const target of targets) {
      const targetPath = path.join(assetRoot, target);

      await fs.mkdir(path.dirname(targetPath), { recursive: true });
      await fs.copyFile(source, targetPath);
    }

    await fs.rm(source, { force: true });
  }
}

async function moveUnmatchedFiles(unmatched) {
  for (const entry of unmatched) {
    const source = path.join(sourceDir, entry.source);
    const target = path.join(assetRoot, entry.target);

    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.rm(target, { force: true });
    await fs.rename(source, target);
  }
}

async function writeManifest(manifest) {
  const output = `/* This file is generated by scripts/importRebirthTextures.mjs. */\n\nexport interface ImportedVisualAssetManifest {\n  characters: Record<string, { portrait?: string; render?: string }>;\n  fallbacks: Record<string, string>;\n  itemsByIndex: Record<string, string>;\n  materiaByType: Record<string, string>;\n  outfitResources: Record<string, Record<string, string>>;\n  sections: Record<string, { art: string; icon: string }>;\n  summonMateriaByIndex: Record<string, string>;\n  weaponsByIndex: Record<string, string>;\n}\n\nexport const importedVisualAssetManifest: ImportedVisualAssetManifest = ${JSON.stringify(manifest, null, 2)};\n`;

  await fs.mkdir(path.dirname(manifestPath), { recursive: true });
  await fs.writeFile(manifestPath, output);
}

async function writeJson(filePath, value) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

async function writeAssetMap(report, manifest) {
  const matchedCategories = Object.entries(report.categories.matched)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([category, count]) => `- ${category}: ${count} source file(s)`)
    .join("\n");
  const unmatchedCategories = Object.entries(report.categories.unmatched)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([category, count]) => `- ${category}: ${count} file(s)`)
    .join("\n");
  const sampleAssignments = report.assignments
    .slice(0, 60)
    .map((entry) => `- \`${entry.source}\` -> ${entry.targets.map((target) => `\`${target}\``).join(", ")}`)
    .join("\n");

  const output = `# Game Asset Map\n\nGenerated by \`scripts/importRebirthTextures.mjs\` from \`${report.sourceDirectory}\`.\n\n## Import Summary\n\n- Source files: ${report.sourceFiles}\n- Source PNG files: ${report.sourcePngFiles}\n- Matched source files: ${report.matchedSourceFiles}\n- Curated target files: ${report.targetFiles}\n- Unmatched files moved to: \`public/game-assets/couldnt-match/\`\n- Unmatched file count: ${report.unmatchedFiles}\n- Full report: \`public/game-assets/asset-import-report.json\`\n\n## Matched Categories\n\n${matchedCategories || "- None"}\n\n## Unmatched Categories\n\n${unmatchedCategories || "- None"}\n\n## Manifest Roots\n\n- Characters: ${Object.keys(manifest.characters).length}\n- Items/resources: ${Object.keys(manifest.itemsByIndex).length}\n- Weapons: ${Object.keys(manifest.weaponsByIndex).length}\n- Materia types: ${Object.keys(manifest.materiaByType).length}\n- Summon crystals: ${Object.keys(manifest.summonMateriaByIndex).length}\n- Outfit resource groups: ${Object.keys(manifest.outfitResources).length}\n- Sections: ${Object.keys(manifest.sections).length}\n\n## Assignment Samples\n\n${sampleAssignments || "- None"}\n`;

  await fs.writeFile(assetMapPath, output);
}

async function removeSourceDirIfEmpty() {
  try {
    const remaining = await fs.readdir(sourceDir);

    if (!remaining.length) {
      await fs.rmdir(sourceDir);
    }
  } catch (error) {
    if (!error || error.code !== "ENOENT") {
      throw error;
    }
  }
}

function categoryCounts(assignments, unmatched) {
  return {
    matched: assignments.reduce((counts, entry) => {
      counts[entry.category] = (counts[entry.category] || 0) + 1;

      return counts;
    }, {}),
    unmatched: unmatched.reduce((counts, entry) => {
      counts[entry.category] = (counts[entry.category] || 0) + 1;

      return counts;
    }, {}),
  };
}

function printSummary(report) {
  console.log(`${dryRun ? "Dry run" : "Imported"} ${report.sourceFiles} source files.`);
  console.log(`Matched source files: ${report.matchedSourceFiles}`);
  console.log(`Curated target files: ${report.targetFiles}`);
  console.log(`Unmatched files: ${report.unmatchedFiles}`);
  console.log(`Missing configured sources: ${report.missingSources.length}`);
}

function firstExistingSource(sourceSet, candidates) {
  return candidates.find((candidate) => sourceSet.has(candidate));
}

function materiaColorName(type) {
  switch (type) {
    case 0:
      return "green";
    case 1:
      return "blue";
    case 2:
      return "yellow";
    case 3:
      return "purple";
    case 4:
      return "red";
    default:
      return "materia";
  }
}

function unmatchedCategory(file) {
  if (!file.toLowerCase().endsWith(".png")) {
    return "non-texture";
  }
  if (/Font|^U_Com_[A-Z]{2}_/u.test(file)) {
    return "fonts";
  }
  if (/Manual|Controller|Warning/u.test(file)) {
    return "manual-ui";
  }
  if (/Chapter/u.test(file)) {
    return "chapter-billboards";
  }
  if (/Quest/u.test(file)) {
    return "quest-billboards";
  }
  if (/WorldMap|WorldReport|AreaReport|FastTravel/u.test(file)) {
    return "world-map";
  }
  if (/CardGame|cardPack|Card_/u.test(file)) {
    return "queens-blood-extra";
  }
  if (/Chocobo/u.test(file)) {
    return "chocobo-extra";
  }
  if (/Chara|ChangeClothes/u.test(file)) {
    return "character-extra";
  }
  if (/ResearchTarget|VR/u.test(file)) {
    return "combat-simulator-extra";
  }
  if (/JukeBox|Gambit|Condor|3DBattler|Pirate/u.test(file)) {
    return "mini-games-extra";
  }

  return "unclassified";
}

function slug(value) {
  return normalized(value)
    .replace(/alpha/u, "a")
    .replace(/beta/u, "b")
    .replace(/gamma/u, "g")
    .replace(/delta/u, "d")
    .replace(/epsilon/u, "e")
    .replace(/[^a-z0-9]+/gu, "-")
    .replace(/^-+|-+$/gu, "")
    .replace(/-{2,}/gu, "-") || "asset";
}

function normalized(value) {
  return String(value)
    .normalize("NFKD")
    .replace(/[αΑ]/gu, "alpha")
    .replace(/[βΒ]/gu, "beta")
    .replace(/[γΓ]/gu, "gamma")
    .replace(/[δΔ]/gu, "delta")
    .replace(/[εΕ]/gu, "epsilon")
    .replace(/&/gu, " and ")
    .replace(/<=>/gu, " swap ")
    .replace(/['’]/gu, "")
    .replace(/[^a-zA-Z0-9]+/gu, " ")
    .trim()
    .toLowerCase();
}

function tokens(value) {
  return normalized(
    String(value)
      .replace(/([a-z])([A-Z])/gu, "$1 $2")
      .replace(/(\d+)/gu, " $1 "),
  )
    .split(/\s+/u)
    .filter(Boolean);
}

function naturalCompare(a, b) {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

function hex(value) {
  return Number(value).toString(16);
}

function toAssetPath(...segments) {
  return segments.join("/").replace(/\\/gu, "/");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
