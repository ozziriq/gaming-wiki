/* Path of Exile 2 — Single-Screen Price Checker & Field Wiki
 * Vanilla ES6+, zero external dependencies.
 */

(function () {
  "use strict";

  const STORAGE_CHECKS_KEY = "gaming_karnehall_poe2_checks_v1";
  const STORAGE_LEAGUE_KEY = "gaming_karnehall_poe2_league_v1";

  const DEMO_ITEMS = {
    divine: [
      "Item Class: Stackable Currency",
      "Rarity: Currency",
      "Divine Orb",
      "--------",
      "Stack Size: 3/20",
      "--------",
      "Randomises the values of the random modifiers on an item",
      "--------",
      "Right click this item then left click a magic, rare or unique item to apply it.",
      "Shift click to unstack."
    ].join("\n"),

    unique: [
      "Item Class: Belts",
      "Rarity: Unique",
      "Ingenuity",
      "Utility Belt",
      "--------",
      "Requirements:",
      "Level: 56",
      "--------",
      "Item Level: 81",
      "--------",
      "74% increased bonuses gained from Equipped Rings",
      "--------",
      "\"The cleverest minds find leverage where others see only weight.\"",
      "--------",
      "Corrupted"
    ].join("\n"),

    "rare-weapon": [
      "Item Class: Quarterstaves",
      "Rarity: Rare",
      "Bramble Spire",
      "Gothic Quarterstaff",
      "--------",
      "Quality: +20% (augmented)",
      "Physical Damage: 156-294 (augmented)",
      "Elemental Damage: 46-92 (augmented)",
      "Critical Hit Chance: 12.80% (augmented)",
      "Attacks per Second: 1.62 (augmented)",
      "--------",
      "Requirements:",
      "Level: 72, Dex: 89, Int: 89",
      "--------",
      "Sockets: S S",
      "--------",
      "Item Level: 82",
      "--------",
      "+40% increased Physical Damage (rune)",
      "--------",
      "{ Prefix Modifier \"Merciless\" (Tier: 1) — Damage, Physical }",
      "148% increased Physical Damage",
      "{ Prefix Modifier \"Flaring\" (Tier: 2) — Damage, Physical }",
      "Adds 26 to 52 Physical Damage",
      "{ Prefix Modifier \"Shocking\" (Tier: 2) — Damage, Lightning }",
      "Adds 46 to 92 Lightning Damage",
      "{ Suffix Modifier \"of Celebration\" (Tier: 1) — Attack, Speed }",
      "19% increased Attack Speed",
      "{ Suffix Modifier \"of Incision\" (Tier: 1) — Critical }",
      "+2.80% to Critical Hit Chance",
      "{ Suffix Modifier \"of the Lynx\" (Tier: 2) — Attribute }",
      "+32 to Dexterity"
    ].join("\n"),

    "rare-boots": [
      "Item Class: Boots",
      "Rarity: Rare",
      "Storm Stride",
      "Slink Boots",
      "--------",
      "Quality: +20% (augmented)",
      "Evasion Rating: 318 (augmented)",
      "--------",
      "Requirements:",
      "Level: 70, Dex: 112",
      "--------",
      "Sockets: S",
      "--------",
      "Item Level: 81",
      "--------",
      "30% increased Movement Speed",
      "+98 to maximum Life",
      "+41% to Fire Resistance",
      "+38% to Cold Resistance",
      "+29% to Chaos Resistance",
      "24% increased Rarity of Items found"
    ].join("\n")
  };

  const state = {
    activeTab: "checker",
    league: "Conquerors of Wraeclast",
    rollMultiplier: 0.8,
    pricesData: null,
    priceMap: new Map(),
    isLivePrices: false,
    statsData: null,
    compiledStats: [],
    compiledInfoHighlights: [],
    guidesData: null,
    activeRareSlot: "weapons",
    marketCategory: "all",
    marketSort: "price-desc",
    marketQuery: "",
    parsedItem: null,
    checks: {},
    toastTimer: null
  };

  const dom = {};

  /* ===========================
     SECURITY & UTILITY HELPERS
     =========================== */
  function esc(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeUrl(raw) {
    try {
      const parsed = new URL(String(raw ?? ""), window.location.href);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return parsed.href;
      }
    } catch (_) {
      /* invalid URL */
    }
    return "#";
  }

  function showToast(message) {
    if (!dom.toast) return;
    dom.toast.textContent = message;
    dom.toast.classList.add("show");
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      dom.toast.classList.remove("show");
    }, 2900);
  }

  function formatNumber(num, maxDecimals = 2) {
    if (!Number.isFinite(num)) return "0";
    if (num >= 1000) {
      return Math.round(num).toLocaleString("sv-SE");
    }
    if (num >= 10) {
      return Number(num.toFixed(Math.min(1, maxDecimals))).toLocaleString("sv-SE");
    }
    if (num >= 1) {
      return Number(num.toFixed(Math.min(2, maxDecimals))).toLocaleString("sv-SE");
    }
    return Number(num.toFixed(Math.min(3, maxDecimals))).toLocaleString("sv-SE");
  }

  function tierMeta(tier) {
    switch (tier) {
      case "high":
        return { label: "🔥 Högvärde", cls: "high" };
      case "mid":
        return { label: "💰 Värt att sälja", cls: "mid" };
      case "bulk":
        return { label: "📦 Bulk / Mellan", cls: "bulk" };
      default:
        return { label: "⚪ Lågpris", cls: "low" };
    }
  }

  async function copyText(text, okMessage) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        showToast(okMessage || "Kopierat!");
        return true;
      }
    } catch (_) {
      /* fallback below */
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      showToast(okMessage || "Kopierat!");
      return true;
    } catch (_) {
      showToast("Kunde inte kopiera automatiskt.");
      return false;
    } finally {
      document.body.removeChild(ta);
    }
  }

  /* ===========================
     DATA LOADING & INDEXING
     =========================== */
  function buildPriceIndex() {
    state.priceMap.clear();
    if (!state.pricesData || !Array.isArray(state.pricesData.items)) return;
    for (const item of state.pricesData.items) {
      if (!item || !item.name) continue;
      state.priceMap.set(item.name.trim().toLowerCase(), item);
    }
  }

  function compileStats() {
    state.compiledStats = [];
    state.compiledInfoHighlights = [];
    if (!state.statsData) return;

    if (Array.isArray(state.statsData.stats)) {
      for (const s of state.statsData.stats) {
        try {
          state.compiledStats.push({
            ...s,
            regex: new RegExp(s.pattern, "i")
          });
        } catch (_) {
          /* skip malformed pattern */
        }
      }
    }

    if (Array.isArray(state.statsData.infoHighlights)) {
      for (const h of state.statsData.infoHighlights) {
        try {
          state.compiledInfoHighlights.push({
            ...h,
            regex: new RegExp(h.pattern, "i")
          });
        } catch (_) {
          /* skip malformed pattern */
        }
      }
    }
  }

  async function loadAllData() {
    const [pricesRes, statsRes, guidesRes] = await Promise.all([
      fetch("../data/poe2-prices.json"),
      fetch("../data/poe2-stats.json"),
      fetch("../data/poe2-guides.json")
    ]);

    if (!pricesRes.ok || !statsRes.ok || !guidesRes.ok) {
      throw new Error("Kunde inte läsa datafiler.");
    }

    state.pricesData = await pricesRes.json();
    state.statsData = await statsRes.json();
    state.guidesData = await guidesRes.json();

    buildPriceIndex();
    compileStats();
  }

  /* ===========================
     LEAGUE & CONVERTER
     =========================== */
  function initLeagues() {
    if (!state.pricesData || !Array.isArray(state.pricesData.leagues)) return;
    let saved = null;
    try {
      saved = localStorage.getItem(STORAGE_LEAGUE_KEY);
    } catch (_) {
      saved = null;
    }
    const leagues = state.pricesData.leagues;

    dom.leagueSelect.innerHTML = leagues
      .map((l) => `<option value="${esc(l.id)}">${esc(l.label)}</option>`)
      .join("");

    const validSaved = leagues.find((l) => l.id === saved);
    const defaultLeague = leagues.find((l) => l.default) || leagues[0];
    state.league = validSaved ? validSaved.id : defaultLeague.id;
    dom.leagueSelect.value = state.league;
  }

  function updatePriceStatusUI() {
    if (!state.pricesData) return;
    if (state.isLivePrices) {
      dom.priceStatusPill.textContent = "Live poe2scout";
      dom.priceStatusPill.classList.add("is-live");
      dom.priceStatusPill.title = "Uppdaterad med live-data från api.poe2scout.com";
    } else {
      dom.priceStatusPill.textContent = `Priscache · ${state.pricesData.updated || "2026-12-03"}`;
      dom.priceStatusPill.classList.remove("is-live");
      dom.priceStatusPill.title = state.pricesData.sourceNote || "Inbyggda riktvärden";
    }

    const d2e = Number(state.pricesData.divineToExalted) || 140;
    const d2c = Number(state.pricesData.divineToChaos) || 42;
    dom.rateSummaryText.textContent = `1 Div = ${formatNumber(d2e, 1)} Ex · ${formatNumber(d2c, 1)} Chaos`;
    if (dom.marketSourceNote) {
      dom.marketSourceNote.textContent = state.isLivePrices
        ? `Live-kurser från poe2scout (1 Div ≈ ${formatNumber(d2e, 1)} Ex) — klicka Trade ↗ för dagspris i ${state.league}.`
        : state.pricesData.sourceNote || "Inbyggda riktvärden.";
    }
    updateConverter();
  }

  function updateConverter() {
    if (!state.pricesData || !dom.convResult) return;
    const amount = Math.max(0, parseFloat(dom.convAmount.value) || 0);
    const unit = dom.convUnit.value;
    const d2e = Number(state.pricesData.divineToExalted) || 140;
    const d2c = Number(state.pricesData.divineToChaos) || 42;
    const e2c = d2c / d2e;

    let div = 0;
    let ex = 0;
    let ch = 0;

    if (unit === "divine") {
      div = amount;
      ex = amount * d2e;
      ch = amount * d2c;
    } else if (unit === "exalted") {
      ex = amount;
      div = amount / d2e;
      ch = amount * e2c;
    } else {
      ch = amount;
      div = amount / d2c;
      ex = amount / e2c;
    }

    const pills = [];
    if (unit !== "divine") {
      pills.push(`<span class="conv-pill"><strong>${esc(formatNumber(div, 2))}</strong> Div</span>`);
    }
    if (unit !== "exalted") {
      pills.push(`<span class="conv-pill"><strong>${esc(formatNumber(ex, 1))}</strong> Ex</span>`);
    }
    if (unit !== "chaos") {
      pills.push(`<span class="conv-pill"><strong>${esc(formatNumber(ch, 1))}</strong> Chaos</span>`);
    }
    dom.convResult.innerHTML = pills.join("");
  }

  /* ===========================
     POE 2 ITEM PARSER
     =========================== */
  function stripAdvancedRollAnnotations(line) {
    // Converts Ctrl+Alt+C ranges like "98(90-104)" or "26(22-30)" into "98" / "26"
    return line
      .replace(/([+-]?\d+(?:\.\d+)?)\([^)]*\)/g, "$1")
      .replace(/\s*\((?:augmented|unmet)\)/gi, "")
      .trim();
  }

  function parseRangeSum(str) {
    const cleaned = str.replace(/\([^)]*\)/g, "");
    const re = /(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/g;
    let totalMin = 0;
    let totalMax = 0;
    let count = 0;
    let m;
    while ((m = re.exec(cleaned)) !== null) {
      totalMin += parseFloat(m[1]);
      totalMax += parseFloat(m[2]);
      count += 1;
    }
    return count > 0 ? { min: totalMin, max: totalMax } : null;
  }

  function isInstructionOrFlavourLine(line) {
    if (!line) return true;
    if (/^".*"$/.test(line) || line.startsWith("\"")) return true;
    if (/^(?:Right click|Shift click|Left click|Place into|Travel to|Combine|Sockets can be|Can be socketed|Note:|Requires |You cannot )/i.test(line)) {
      return true;
    }
    if (/^(?:Corrupted|Unidentified|Mirrored|Fractured Item|Desecrated|Sanctified)$/i.test(line)) {
      return true;
    }
    if (/^(?:Requirements:|Level:|Str:|Dex:|Int:|Quality:|Item Level:|Sockets:|Stack Size:|Physical Damage:|Elemental Damage:|Chaos Damage:|Critical Hit Chance:|Attacks per Second:|Armour:|Evasion Rating:|Energy Shield:|Block chance:|Spirit:|Weapon Range:|Reload Time:|Waystone Tier:|Monster Level:)/i.test(line)) {
      return true;
    }
    return false;
  }

  function computeMinValue(mod, multiplier) {
    if (mod.value === null || mod.value === undefined) return "";
    const val = Number(mod.value);
    if (!Number.isFinite(val)) return "";
    if (multiplier >= 0.999) return val;
    if (mod.category === "skills" && val <= 5) {
      return val;
    }
    if (val <= 3) {
      return Math.max(1, Math.floor(val * multiplier));
    }
    if (val < 10 && !Number.isInteger(val)) {
      return Number((val * multiplier).toFixed(1));
    }
    return Math.max(1, Math.floor(val * multiplier));
  }

  function parsePoe2Item(rawText) {
    const normalized = String(rawText || "").replace(/\r\n/g, "\n").trim();
    if (!normalized) return null;

    const blocks = normalized
      .split(/\n-{4,}\n/)
      .map((b) => b.split("\n").map((l) => l.trim()).filter(Boolean))
      .filter((b) => b.length > 0);

    if (blocks.length === 0) return null;

    const parsed = {
      raw: normalized,
      itemClass: "",
      rarity: "Normal",
      rarityKey: "normal",
      name: "",
      baseType: "",
      stackSize: 1,
      stackMax: null,
      quality: null,
      ilvl: null,
      sockets: 0,
      corrupted: false,
      unidentified: false,
      mirrored: false,
      fractured: false,
      desecrated: false,
      combat: {
        physRange: null,
        eleRange: null,
        chaosRange: null,
        aps: null,
        crit: null,
        pDPS: null,
        eDPS: null,
        cDPS: null,
        totalDPS: null,
        armour: null,
        evasion: null,
        energyShield: null,
        block: null,
        spirit: null
      },
      tradeCategory: "",
      mods: []
    };

    // 1. Parse header block (block 0)
    const headerLines = [];
    for (const line of blocks[0]) {
      if (/^Item Class:\s*/i.test(line)) {
        parsed.itemClass = line.replace(/^Item Class:\s*/i, "").trim();
      } else if (/^Rarity:\s*/i.test(line)) {
        parsed.rarity = line.replace(/^Rarity:\s*/i, "").trim();
      } else if (!/^\{.*\}$/.test(line)) {
        headerLines.push(line);
      }
    }

    const rLower = parsed.rarity.toLowerCase();
    const cLower = parsed.itemClass.toLowerCase();
    if (
      rLower === "currency" ||
      cLower.includes("currency") ||
      cLower.includes("rune") ||
      cLower.includes("soul core") ||
      cLower.includes("socketable") ||
      cLower.includes("omen") ||
      cLower.includes("catalyst") ||
      cLower.includes("fragment") ||
      cLower.includes("distilled") ||
      cLower.includes("pinnacle")
    ) {
      parsed.rarityKey = "currency";
    } else if (rLower === "unique") {
      parsed.rarityKey = "unique";
    } else if (rLower === "rare") {
      parsed.rarityKey = "rare";
    } else if (rLower === "magic") {
      parsed.rarityKey = "magic";
    } else if (rLower === "gem" || cLower.includes("gem")) {
      parsed.rarityKey = "gem";
    } else {
      parsed.rarityKey = "normal";
    }

    // Check flags across all blocks early (e.g., Unidentified affects header lines)
    for (let i = 1; i < blocks.length; i++) {
      for (const line of blocks[i]) {
        if (/^Unidentified$/i.test(line)) parsed.unidentified = true;
        if (/^Corrupted$/i.test(line)) parsed.corrupted = true;
        if (/^Mirrored$/i.test(line)) parsed.mirrored = true;
        if (/^Fractured Item$/i.test(line)) parsed.fractured = true;
        if (/^Desecrated$/i.test(line)) parsed.desecrated = true;
      }
    }

    if (headerLines.length >= 2 && (parsed.rarityKey === "rare" || parsed.rarityKey === "unique") && !parsed.unidentified) {
      parsed.name = headerLines[0];
      parsed.baseType = headerLines[1];
    } else if (headerLines.length >= 1) {
      parsed.name = headerLines[0];
      parsed.baseType = headerLines[0];
      // Support pasting just a bare item name (e.g. "Divine Orb" or "Astramentis")
      if (!parsed.itemClass && parsed.rarityKey === "normal") {
        const directMatch = state.priceMap.get(parsed.name.trim().toLowerCase());
        if (directMatch) {
          if (directMatch.category === "Uniques") {
            parsed.rarity = "Unique";
            parsed.rarityKey = "unique";
            if (directMatch.baseType) parsed.baseType = directMatch.baseType;
          } else {
            parsed.rarity = "Currency";
            parsed.rarityKey = "currency";
          }
          parsed.itemClass = directMatch.category;
        }
      }
    } else {
      return null;
    }

    // Map Item Class to Trade Category
    const classMap = (state.statsData && state.statsData.itemClassToCategory) || {};
    if (parsed.itemClass && classMap[parsed.itemClass]) {
      parsed.tradeCategory = classMap[parsed.itemClass];
    }

    // 2. Parse metadata, combat stats & modifiers across blocks 1..N
    let pendingTier = "";
    let pendingKind = "";

    for (let bIdx = 1; bIdx < blocks.length; bIdx++) {
      const block = blocks[bIdx];

      // Skip Requirements block entirely
      if (block[0] && /^Requirements:/i.test(block[0])) continue;

      // Skip quote/flavour blocks on Uniques (including multi-line quotes)
      if (block[0].startsWith("\"") && block[block.length - 1].endsWith("\"")) continue;

      for (const rawLine of block) {
        // Capture Ctrl+Alt+C advanced mod description metadata
        if (/^\{.*\}$/.test(rawLine)) {
          const tierMatch = rawLine.match(/Tier:\s*(\d+)/i);
          pendingTier = tierMatch ? `T${tierMatch[1]}` : "";
          if (/Implicit/i.test(rawLine)) pendingKind = "implicit";
          else if (/Enchant|Rune/i.test(rawLine)) pendingKind = "rune";
          else if (/Fractured/i.test(rawLine)) pendingKind = "fractured";
          else if (/Desecrated/i.test(rawLine)) pendingKind = "desecrated";
          else pendingKind = "explicit";
          continue;
        }

        // Stack size
        const stackMatch = rawLine.match(/^Stack Size:\s*([\d,\s]+)(?:\/([\d,\s]+))?/i);
        if (stackMatch) {
          parsed.stackSize = parseInt(stackMatch[1].replace(/[^\d]/g, ""), 10) || 1;
          parsed.stackMax = stackMatch[2] ? parseInt(stackMatch[2].replace(/[^\d]/g, ""), 10) : null;
          continue;
        }

        // Quality
        const qualMatch = rawLine.match(/^Quality:\s*\+?(\d+)%/i);
        if (qualMatch) {
          parsed.quality = parseInt(qualMatch[1], 10);
          continue;
        }

        // Item Level
        const ilvlMatch = rawLine.match(/^Item Level:\s*(\d+)/i);
        if (ilvlMatch) {
          parsed.ilvl = parseInt(ilvlMatch[1], 10);
          continue;
        }

        // Sockets
        const sockMatch = rawLine.match(/^Sockets:\s*(.+)$/i);
        if (sockMatch) {
          const tokens = sockMatch[1].trim().split(/[\s-]+/).filter(Boolean);
          parsed.sockets = tokens.length;
          continue;
        }

        // Weapon damage & speed
        if (/^Physical Damage:/i.test(rawLine)) {
          parsed.combat.physRange = parseRangeSum(rawLine.replace(/^Physical Damage:/i, ""));
          continue;
        }
        if (/^Elemental Damage:/i.test(rawLine)) {
          parsed.combat.eleRange = parseRangeSum(rawLine.replace(/^Elemental Damage:/i, ""));
          continue;
        }
        if (/^Chaos Damage:/i.test(rawLine)) {
          parsed.combat.chaosRange = parseRangeSum(rawLine.replace(/^Chaos Damage:/i, ""));
          continue;
        }
        const apsMatch = rawLine.match(/^Attacks per Second:\s*(\d+(?:\.\d+)?)/i);
        if (apsMatch) {
          parsed.combat.aps = parseFloat(apsMatch[1]);
          continue;
        }
        const critMatch = rawLine.match(/^Critical (?:Hit|Strike) Chance:\s*(\d+(?:\.\d+)?)%/i);
        if (critMatch) {
          parsed.combat.crit = parseFloat(critMatch[1]);
          continue;
        }

        // Armour & Defence stats
        const arMatch = rawLine.match(/^Armour:\s*(\d+)/i);
        if (arMatch) {
          parsed.combat.armour = parseInt(arMatch[1], 10);
          continue;
        }
        const evMatch = rawLine.match(/^Evasion Rating:\s*(\d+)/i);
        if (evMatch) {
          parsed.combat.evasion = parseInt(evMatch[1], 10);
          continue;
        }
        const esMatch = rawLine.match(/^Energy Shield:\s*(\d+)/i);
        if (esMatch) {
          parsed.combat.energyShield = parseInt(esMatch[1], 10);
          continue;
        }
        const blkMatch = rawLine.match(/^Block chance:\s*(\d+)%/i);
        if (blkMatch) {
          parsed.combat.block = parseInt(blkMatch[1], 10);
          continue;
        }
        const sprMatch = rawLine.match(/^Spirit:\s*(\d+)/i);
        if (sprMatch) {
          parsed.combat.spirit = parseInt(sprMatch[1], 10);
          continue;
        }

        if (isInstructionOrFlavourLine(rawLine)) {
          pendingTier = "";
          pendingKind = "";
          continue;
        }

        // For currency/stackable description lines, skip pure help descriptions
        if (parsed.rarityKey === "currency") {
          pendingTier = "";
          pendingKind = "";
          continue;
        }

        // Parse modifier tag
        let kind = pendingKind || "explicit";
        let modText = rawLine;
        const tagMatch = modText.match(/\s*\((implicit|rune|enchant|fractured|desecrated|crafted)\)\s*$/i);
        if (tagMatch) {
          const found = tagMatch[1].toLowerCase();
          kind = found === "enchant" ? "rune" : found;
          modText = modText.replace(tagMatch[0], "").trim();
        }
        if (kind === "fractured") parsed.fractured = true;
        if (kind === "desecrated") parsed.desecrated = true;

        const cleanForMatch = stripAdvancedRollAnnotations(modText);
        if (!cleanForMatch) continue;

        const modObj = {
          id: `mod_${parsed.mods.length}`,
          text: cleanForMatch,
          kind,
          tier: pendingTier,
          statId: null,
          statLabel: null,
          svName: null,
          category: null,
          weight: 0,
          goodMin: null,
          localWeaponStat: false,
          value: null,
          isMapped: false,
          infoHighlight: null,
          checked: false,
          customMin: ""
        };

        // Match against verified PoE 2 Trade stat IDs
        for (const statDef of state.compiledStats) {
          const m = cleanForMatch.match(statDef.regex);
          if (m) {
            const numeric = parseFloat(m[1]);
            modObj.statId = statDef.id;
            modObj.statLabel = statDef.label;
            modObj.svName = statDef.sv;
            modObj.category = statDef.category;
            modObj.weight = statDef.weight || 5;
            modObj.goodMin = statDef.goodMin || null;
            modObj.localWeaponStat = Boolean(statDef.localWeaponStat);
            modObj.value = Number.isFinite(numeric) ? numeric : null;
            // Only explicit / fractured / desecrated use explicit.stat_* reliably in Trade2
            modObj.isMapped = kind === "explicit" || kind === "fractured" || kind === "desecrated";
            break;
          }
        }

        // Check info highlights for unmapped high-value mods
        if (!modObj.isMapped) {
          for (const hi of state.compiledInfoHighlights) {
            const m = cleanForMatch.match(hi.regex);
            if (m) {
              const v = hi.isRange
                ? (parseFloat(m[1]) + parseFloat(m[2])) / 2
                : parseFloat(m[1]);
              if (Number.isFinite(v) && v >= (hi.goodMin || 0)) {
                modObj.infoHighlight = { label: hi.label, value: v };
              }
              break;
            }
          }
        }

        parsed.mods.push(modObj);
        pendingTier = "";
        pendingKind = "";
      }
    }

    // 3. Compute Weapon DPS
    const c = parsed.combat;
    if (c.aps && (c.physRange || c.eleRange || c.chaosRange)) {
      const pAvg = c.physRange ? (c.physRange.min + c.physRange.max) / 2 : 0;
      const eAvg = c.eleRange ? (c.eleRange.min + c.eleRange.max) / 2 : 0;
      const cAvg = c.chaosRange ? (c.chaosRange.min + c.chaosRange.max) / 2 : 0;
      c.pDPS = pAvg > 0 ? Number((pAvg * c.aps).toFixed(1)) : 0;
      c.eDPS = eAvg > 0 ? Number((eAvg * c.aps).toFixed(1)) : 0;
      c.cDPS = cAvg > 0 ? Number((cAvg * c.aps).toFixed(1)) : 0;
      c.totalDPS = Number(((pAvg + eAvg + cAvg) * c.aps).toFixed(1));
    }

    // 4. Auto-select top mapped mods (up to 4-5 key mods)
    const hasWeaponDps = Boolean(c.totalDPS && c.totalDPS > 0 && dom.optDpsDef && dom.optDpsDef.checked);
    const mappedCandidates = parsed.mods
      .filter((m) => m.isMapped && !(hasWeaponDps && m.localWeaponStat))
      .sort((a, b) => (b.weight || 0) - (a.weight || 0));

    const autoLimit = parsed.rarityKey === "unique" ? 2 : 5;
    mappedCandidates.slice(0, autoLimit).forEach((m) => {
      m.checked = true;
    });

    for (const m of parsed.mods) {
      if (m.isMapped) {
        m.customMin = computeMinValue(m, state.rollMultiplier);
      }
    }

    return parsed;
  }

  /* ===========================
     PRICE MATCH & RARE VERDICT
     =========================== */
  function findPriceEntry(parsed) {
    if (!parsed) return null;
    const keys = [parsed.name, parsed.baseType]
      .filter(Boolean)
      .map((k) => k.trim().toLowerCase());

    for (const key of keys) {
      if (state.priceMap.has(key)) {
        return state.priceMap.get(key);
      }
    }
    // Partial fallback for slightly decorated currency/fragment names
    if (parsed.rarityKey === "currency" || parsed.rarityKey === "unique") {
      for (const [k, item] of state.priceMap.entries()) {
        if (keys.some((cand) => cand === k || (cand.length > 5 && cand.includes(k)))) {
          return item;
        }
      }
    }
    return null;
  }

  function evaluateRareItem(parsed) {
    const signals = [];
    let score = 0;
    let eleResTotal = 0;
    let chaosRes = 0;
    let msVal = 0;
    let lifeVal = 0;
    let spiritVal = 0;

    for (const m of parsed.mods) {
      if (m.category === "res" && m.value) eleResTotal += m.value;
      if (m.category === "all_res" && m.value) eleResTotal += m.value * 3;
      if (m.category === "chaos_res" && m.value) chaosRes += m.value;
      if (m.category === "ms" && m.value) msVal = Math.max(msVal, m.value);
      if (m.category === "life" && m.value) lifeVal = Math.max(lifeVal, m.value);
      if (m.category === "spirit" && m.value) spiritVal = Math.max(spiritVal, m.value);

      if (m.category === "skills" && m.value >= 2) {
        score += 3;
        signals.push(`+${m.value} Spell Skills`);
      } else if (m.category === "rarity" && m.value >= 18) {
        score += 2;
        signals.push(`${m.value}% Rarity`);
      } else if (m.category === "as" && m.value >= 14) {
        score += 2;
        signals.push(`${m.value}% Attack Speed`);
      } else if (m.category === "cs" && m.value >= 15) {
        score += 2;
        signals.push(`${m.value}% Cast Speed`);
      } else if (m.category === "crit_dmg" && m.value >= 22) {
        score += 2;
        signals.push(`${m.value}% Crit Damage`);
      } else if (m.category === "all_attr" && m.value >= 12) {
        score += 2;
        signals.push(`+${m.value} All Attr`);
      } else if (m.category === "mana" && m.value >= 95) {
        score += 1;
        signals.push(`+${m.value} Mana`);
      } else if (m.infoHighlight) {
        score += m.infoHighlight.label === "+Level of Skills" ? 3 : 2;
        signals.push(m.infoHighlight.label);
      }
    }

    if (msVal >= 30) {
      score += 3;
      signals.unshift(`${msVal}% Movement Speed`);
    } else if (msVal >= 25) {
      score += 2;
      signals.unshift(`${msVal}% Movement Speed`);
    }

    if (lifeVal >= 85) {
      score += 2;
      signals.push(`+${lifeVal} Life`);
    } else if (lifeVal >= 65) {
      score += 1;
      signals.push(`+${lifeVal} Life`);
    }

    if (spiritVal >= 30 || (parsed.combat.spirit && parsed.combat.spirit >= 100)) {
      score += 3;
      signals.push(`+${spiritVal || parsed.combat.spirit} Spirit`);
    }

    if (eleResTotal >= 85) {
      score += 3;
      signals.push(`${Math.round(eleResTotal)}% Ele Res`);
    } else if (eleResTotal >= 55) {
      score += 2;
      signals.push(`${Math.round(eleResTotal)}% Ele Res`);
    }

    if (chaosRes >= 20) {
      score += 2;
      signals.push(`+${chaosRes}% Chaos Res`);
    }

    if (parsed.combat.totalDPS) {
      if (parsed.combat.totalDPS >= 480 || (parsed.combat.pDPS && parsed.combat.pDPS >= 380)) {
        score += 4;
        signals.unshift(`${parsed.combat.totalDPS} Tot DPS`);
      } else if (parsed.combat.totalDPS >= 320 || (parsed.combat.pDPS && parsed.combat.pDPS >= 260)) {
        score += 2;
        signals.unshift(`${parsed.combat.totalDPS} Tot DPS`);
      }
    }

    if (parsed.combat.energyShield && parsed.combat.energyShield >= 260) {
      score += 2;
      signals.push(`${parsed.combat.energyShield} ES`);
    }

    const isBoots = parsed.itemClass.toLowerCase() === "boots" || parsed.tradeCategory === "armour.boots";
    let extraNote = "Använd förifyllda 70–80 %-filter nedan och klicka Sök på PoE 2 Trade för exakt marknadspris.";

    if (isBoots && msVal < 20) {
      score = Math.max(0, score - 3);
      extraNote = "Obs: Skor under 20 % Movement Speed är svårsålda i endgame även med bra Resistances.";
    }

    const uniqueSignals = Array.from(new Set(signals)).slice(0, 6);

    if (score >= 6) {
      return {
        tier: "high",
        badge: "🔥 Starkt Rare — priskolla direkt!",
        note: extraNote,
        signals: uniqueSignals
      };
    }
    if (score >= 3) {
      return {
        tier: "mid",
        badge: "💰 Lovande stats — värd Trade-koll",
        note: extraNote,
        signals: uniqueSignals
      };
    }
    if (score >= 1) {
      return {
        tier: "bulk",
        badge: "📦 Mellanklass / bruksföremål",
        note: extraNote,
        signals: uniqueSignals
      };
    }
    return {
      tier: "low",
      badge: "⚪ Troligen lågpris / Disenchant",
      note: isBoots && msVal < 20 ? extraNote : "Inga tydliga endgame-toppmods hittades — kolla ändå om din build behöver kombon.",
      signals: uniqueSignals
    };
  }

  /* ===========================
     POE 2 TRADE URL BUILDER
     =========================== */
  function buildTradePayloadForItem(parsed) {
    const onlineOnly = dom.optOnline ? dom.optOnline.checked : true;
    const matchBase = dom.optMatchBase ? dom.optMatchBase.checked : false;
    const includeIlvl = dom.optIlvl ? dom.optIlvl.checked : false;
    const includeDpsDef = dom.optDpsDef ? dom.optDpsDef.checked : true;

    const query = {
      status: { option: onlineOnly ? "available" : "any" },
      stats: [{ type: "and", filters: [] }]
    };

    const filters = {};

    if (parsed.rarityKey === "currency") {
      query.type = parsed.baseType || parsed.name;
    } else if (parsed.rarityKey === "unique") {
      query.name = parsed.name;
      if (parsed.baseType && parsed.baseType !== parsed.name) {
        query.type = parsed.baseType;
      }
      filters.type_filters = { filters: { rarity: { option: "unique" } } };
    } else if (parsed.rarityKey === "gem") {
      query.type = parsed.baseType || parsed.name;
    } else {
      if (matchBase && parsed.baseType) {
        query.type = parsed.baseType;
      } else if (parsed.tradeCategory) {
        filters.type_filters = {
          filters: { category: { option: parsed.tradeCategory } }
        };
      } else if (parsed.baseType) {
        query.type = parsed.baseType;
      }
    }

    // Equipment DPS / Defence filters
    if (includeDpsDef && (parsed.rarityKey === "rare" || parsed.rarityKey === "magic")) {
      const eq = {};
      const c = parsed.combat;
      const mult = state.rollMultiplier;

      if (c.totalDPS && c.totalDPS > 0) {
        if (c.pDPS && c.pDPS >= c.totalDPS * 0.72) {
          eq.pdps = { min: Math.max(1, Math.floor(c.pDPS * mult)) };
        } else {
          eq.dps = { min: Math.max(1, Math.floor(c.totalDPS * mult)) };
        }
      } else {
        if (c.armour && c.armour >= 120) eq.ar = { min: Math.floor(c.armour * mult) };
        if (c.evasion && c.evasion >= 120) eq.ev = { min: Math.floor(c.evasion * mult) };
        if (c.energyShield && c.energyShield >= 60) eq.es = { min: Math.floor(c.energyShield * mult) };
      }

      if (Object.keys(eq).length > 0) {
        filters.equipment_filters = { filters: eq };
      }
    }

    // Misc filters (Item Level)
    if (includeIlvl && parsed.ilvl && parsed.rarityKey !== "currency") {
      filters.misc_filters = {
        filters: { ilvl: { min: parsed.ilvl } }
      };
    }

    // Stat filters from checked mapped mods
    const statFilters = [];
    for (const m of parsed.mods) {
      if (m.isMapped && m.checked && m.statId) {
        const filterObj = { id: m.statId };
        const minNum = parseFloat(m.customMin);
        if (Number.isFinite(minNum)) {
          filterObj.value = { min: minNum };
        }
        statFilters.push(filterObj);
      }
    }
    query.stats = [{ type: "and", filters: statFilters }];

    if (Object.keys(filters).length > 0) {
      query.filters = filters;
    }

    return {
      query,
      sort: { price: "asc" }
    };
  }

  function buildTradeUrlFromPayload(payload, leagueId) {
    const league = encodeURIComponent(leagueId || state.league || "Conquerors of Wraeclast");
    const qParam = encodeURIComponent(JSON.stringify(payload));
    return `https://www.pathofexile.com/trade2/search/poe2/${league}?q=${qParam}`;
  }

  function buildMarketItemTradeUrl(item) {
    const query = {
      status: { option: "available" },
      stats: [{ type: "and", filters: [] }]
    };
    if (item.tradeKind === "unique" || item.category === "Uniques") {
      query.name = item.name;
      if (item.baseType) query.type = item.baseType;
      query.filters = { type_filters: { filters: { rarity: { option: "unique" } } } };
    } else {
      query.type = item.name;
    }
    return buildTradeUrlFromPayload({ query, sort: { price: "asc" } }, state.league);
  }

  function buildPoe2ScoutUrl(parsed) {
    if (!parsed) return "https://poe2scout.com/";
    if (parsed.rarityKey === "unique") return "https://poe2scout.com/economy/unique";
    if (parsed.rarityKey === "currency") return "https://poe2scout.com/economy/currency";
    return "https://poe2scout.com/";
  }

  /* ===========================
     RENDERING TAB 1: RESULT CARD
     =========================== */
  function renderParsedItem() {
    const parsed = state.parsedItem;
    if (!parsed) {
      dom.emptyResultState.classList.remove("hidden");
      dom.parsedResultState.classList.add("hidden");
      return;
    }

    dom.emptyResultState.classList.add("hidden");
    dom.parsedResultState.classList.remove("hidden");

    // 1. Item Header
    dom.itemHeader.dataset.rarity = parsed.rarityKey;
    const pills = [];
    if (parsed.rarity) pills.push(`<span class="meta-pill">${esc(parsed.rarity)}</span>`);
    if (parsed.itemClass) pills.push(`<span class="meta-pill">${esc(parsed.itemClass)}</span>`);
    if (parsed.ilvl) pills.push(`<span class="meta-pill">iLvl ${esc(parsed.ilvl)}</span>`);
    if (parsed.quality) pills.push(`<span class="meta-pill">+${esc(parsed.quality)}% Qual</span>`);
    if (parsed.sockets > 0) pills.push(`<span class="meta-pill">${esc(parsed.sockets)} Sockets</span>`);
    if (parsed.stackSize > 1) {
      pills.push(`<span class="meta-pill">Stack ${esc(parsed.stackSize)}${parsed.stackMax ? "/" + esc(parsed.stackMax) : ""}</span>`);
    }
    if (parsed.fractured) pills.push(`<span class="meta-pill fractured">Fractured</span>`);
    if (parsed.desecrated) pills.push(`<span class="meta-pill desecrated">Desecrated</span>`);
    if (parsed.corrupted) pills.push(`<span class="meta-pill corrupted">Corrupted</span>`);
    if (parsed.unidentified) pills.push(`<span class="meta-pill corrupted">Unidentified</span>`);

    const subLine = parsed.baseType && parsed.baseType !== parsed.name
      ? `<div class="item-base-sub">${esc(parsed.baseType)}</div>`
      : "";

    dom.itemHeader.innerHTML = `
      <div class="item-title-block">
        <div class="item-name-main">${esc(parsed.name)}</div>
        ${subLine}
      </div>
      <div class="item-meta-pills">${pills.join("")}</div>
    `;

    // 2. Price Verdict Banner
    const priceMatch = findPriceEntry(parsed);
    const d2e = (state.pricesData && Number(state.pricesData.divineToExalted)) || 140;

    if (priceMatch) {
      const tm = tierMeta(priceMatch.tier);
      const exUnit = Number(priceMatch.exalted) || 0;
      const divUnit = Number(priceMatch.divine) || (exUnit / d2e);
      const stack = Math.max(1, parsed.stackSize || 1);

      let stackHtml = "";
      if (stack > 1) {
        const totalEx = exUnit * stack;
        const totalDiv = divUnit * stack;
        const displayTotal = totalDiv >= 1
          ? `${formatNumber(totalDiv, 2)} Div`
          : `${formatNumber(totalEx, 1)} Ex`;
        stackHtml = `
          <div class="price-figure stack-total">
            <strong>${esc(displayTotal)}</strong>
            <span>Totalt (${esc(stack)} st)</span>
          </div>
        `;
      }

      dom.priceVerdictBanner.className = `verdict-banner tier-${tm.cls}`;
      dom.priceVerdictBanner.innerHTML = `
        <div class="verdict-left">
          <div class="verdict-top-row">
            <span class="verdict-tier-badge ${tm.cls}">${esc(tm.label)}</span>
            <span class="meta-pill">${esc(state.isLivePrices ? "Live poe2scout" : "Riktvärde")}</span>
          </div>
          <div class="verdict-note">${esc(priceMatch.note || "Kontrollera exakt dagspris i ligan via Sök på PoE 2 Trade.")}</div>
        </div>
        <div class="verdict-prices">
          <div class="price-figure">
            <strong>${esc(formatNumber(exUnit, 1))} Ex</strong>
            <span>Per styck</span>
          </div>
          <div class="price-figure">
            <strong>${esc(formatNumber(divUnit, 2))} Div</strong>
            <span>Per styck</span>
          </div>
          ${stackHtml}
        </div>
      `;
    } else if (parsed.rarityKey === "rare" || parsed.rarityKey === "magic") {
      const verdict = evaluateRareItem(parsed);
      const sigHtml = verdict.signals.length
        ? `<div class="rare-signal-tags">${verdict.signals.map((s) => `<span class="signal-tag">★ ${esc(s)}</span>`).join("")}</div>`
        : "";
      dom.priceVerdictBanner.className = `verdict-banner tier-${verdict.tier}`;
      dom.priceVerdictBanner.innerHTML = `
        <div class="verdict-left">
          <div class="verdict-top-row">
            <span class="verdict-tier-badge ${verdict.tier}">${esc(verdict.badge)}</span>
            <span class="meta-pill">70–80 % Snabbbedömning</span>
          </div>
          <div class="verdict-note">${esc(verdict.note)}</div>
          ${sigHtml}
        </div>
      `;
    } else {
      dom.priceVerdictBanner.className = "verdict-banner tier-bulk";
      dom.priceVerdictBanner.innerHTML = `
        <div class="verdict-left">
          <div class="verdict-top-row">
            <span class="verdict-tier-badge bulk">🔍 Direkt Trade-sökning</span>
          </div>
          <div class="verdict-note">Föremålet saknar lokalt riktvärde i priscachen — klicka <strong>Sök på PoE 2 Trade →</strong> för live-listningar i ${esc(state.league)}.</div>
        </div>
      `;
    }

    // 3. Computed Combat / Equipment Stats Strip
    const c = parsed.combat;
    const includeDpsDef = dom.optDpsDef && dom.optDpsDef.checked;
    const combatPills = [];

    if (c.totalDPS && c.totalDPS > 0) {
      const usePdpsFilter = includeDpsDef && c.pDPS && c.pDPS >= c.totalDPS * 0.72;
      const useTotFilter = includeDpsDef && !usePdpsFilter;

      combatPills.push(
        `<div class="combat-stat primary-dps"><span class="cs-label">Tot DPS</span><span class="cs-val">${esc(formatNumber(c.totalDPS, 1))}</span>${useTotFilter ? `<span class="cs-trade">Trade ≥${esc(Math.floor(c.totalDPS * state.rollMultiplier))}</span>` : ""}</div>`
      );
      if (c.pDPS > 0) {
        combatPills.push(
          `<div class="combat-stat"><span class="cs-label">pDPS</span><span class="cs-val">${esc(formatNumber(c.pDPS, 1))}</span>${usePdpsFilter ? `<span class="cs-trade">Trade ≥${esc(Math.floor(c.pDPS * state.rollMultiplier))}</span>` : ""}</div>`
        );
      }
      if (c.eDPS > 0) {
        combatPills.push(`<div class="combat-stat"><span class="cs-label">eDPS</span><span class="cs-val">${esc(formatNumber(c.eDPS, 1))}</span></div>`);
      }
      if (c.cDPS > 0) {
        combatPills.push(`<div class="combat-stat"><span class="cs-label">cDPS</span><span class="cs-val">${esc(formatNumber(c.cDPS, 1))}</span></div>`);
      }
      if (c.aps) {
        combatPills.push(`<div class="combat-stat"><span class="cs-label">APS</span><span class="cs-val">${esc(c.aps.toFixed(2))}</span></div>`);
      }
      if (c.crit) {
        combatPills.push(`<div class="combat-stat"><span class="cs-label">Crit</span><span class="cs-val">${esc(c.crit.toFixed(2))}%</span></div>`);
      }
    } else {
      if (c.armour) {
        combatPills.push(`<div class="combat-stat"><span class="cs-label">Armour</span><span class="cs-val">${esc(c.armour)}</span>${includeDpsDef && c.armour >= 120 ? `<span class="cs-trade">Trade ✓</span>` : ""}</div>`);
      }
      if (c.evasion) {
        combatPills.push(`<div class="combat-stat"><span class="cs-label">Evasion</span><span class="cs-val">${esc(c.evasion)}</span>${includeDpsDef && c.evasion >= 120 ? `<span class="cs-trade">Trade ✓</span>` : ""}</div>`);
      }
      if (c.energyShield) {
        combatPills.push(`<div class="combat-stat"><span class="cs-label">Energy Shield</span><span class="cs-val">${esc(c.energyShield)}</span>${includeDpsDef && c.energyShield >= 60 ? `<span class="cs-trade">Trade ✓</span>` : ""}</div>`);
      }
      if (c.block) {
        combatPills.push(`<div class="combat-stat"><span class="cs-label">Block</span><span class="cs-val">${esc(c.block)}%</span></div>`);
      }
      if (c.spirit) {
        combatPills.push(`<div class="combat-stat"><span class="cs-label">Spirit</span><span class="cs-val">${esc(c.spirit)}</span></div>`);
      }
    }

    if (combatPills.length > 0) {
      dom.combatStatsStrip.classList.remove("hidden");
      dom.combatStatsStrip.innerHTML = combatPills.join("");
    } else {
      dom.combatStatsStrip.classList.add("hidden");
      dom.combatStatsStrip.innerHTML = "";
    }

    // 4. Render Mods List
    renderModsList();
    updateTradeLinks();
  }

  function renderModsList() {
    const parsed = state.parsedItem;
    if (!parsed) return;

    const checkedCount = parsed.mods.filter((m) => m.isMapped && m.checked).length;
    const mappedCount = parsed.mods.filter((m) => m.isMapped).length;
    dom.modsSummaryLabel.textContent = parsed.mods.length > 0
      ? `Modifiers (${checkedCount} av ${mappedCount} Trade-mappade valda · ${parsed.mods.length} totalt)`
      : "Inga stat-modifiers på detta föremål";

    if (parsed.mods.length === 0) {
      dom.modsList.innerHTML = `<div class="mods-empty-note">${
        parsed.rarityKey === "currency"
          ? "Valuta och stapelbara föremål söks direkt på namn — inga mod-filter behövs."
          : "Inga läsbara modifiers hittades. Klicka på Sök på PoE 2 Trade för att söka på namn/bastyp."
      }</div>`;
      return;
    }

    const kindBadgeLabel = {
      implicit: "Implicit",
      rune: "Rune",
      fractured: "Fractured",
      desecrated: "Desecrated"
    };

    dom.modsList.innerHTML = parsed.mods.map((m, idx) => {
      const rowCls = [
        "mod-row",
        m.checked && m.isMapped ? "is-checked" : "",
        !m.isMapped ? "is-unmapped" : ""
      ].filter(Boolean).join(" ");

      const kindTag = kindBadgeLabel[m.kind]
        ? `<span class="mod-tag ${esc(m.kind)}">${esc(kindBadgeLabel[m.kind])}</span>`
        : "";
      const tierTag = m.tier
        ? `<span class="mod-tag tier">${esc(m.tier)}</span>`
        : "";

      const minInputHtml = m.isMapped
        ? `<span class="mod-min-wrap">min <input type="number" class="mod-min-input" data-mod-idx="${idx}" step="any" value="${esc(m.customMin)}" aria-label="Minsta värde för ${esc(m.text)}"></span>`
        : "";

      const statusBadge = m.isMapped
        ? `<span class="mod-status-badge mapped" title="${esc(m.statId)}">Trade-filter ✓</span>`
        : `<span class="mod-status-badge info" title="Visas som info — läggs inte automatiskt till i Trade-filtret">Info</span>`;

      return `
        <div class="${rowCls}">
          <input type="checkbox" class="mod-cb" data-mod-idx="${idx}" ${m.checked && m.isMapped ? "checked" : ""} ${m.isMapped ? "" : "disabled"} aria-label="Inkludera ${esc(m.text)} i Trade-sökning">
          ${kindTag}${tierTag}
          <span class="mod-text">${esc(m.text)}</span>
          ${minInputHtml}
          ${statusBadge}
        </div>
      `;
    }).join("");
  }

  function updateTradeLinks() {
    const parsed = state.parsedItem;
    if (!parsed) return;
    const payload = buildTradePayloadForItem(parsed);
    const tradeUrl = buildTradeUrlFromPayload(payload, state.league);
    dom.btnOpenTrade.href = safeUrl(tradeUrl);
    dom.btnOpenTrade.dataset.tradeUrl = tradeUrl;
    dom.btnOpenScout.href = safeUrl(buildPoe2ScoutUrl(parsed));
    dom.btnOpenNinja.href = safeUrl("https://poe.ninja/poe2/builds");
  }

  function processRawInput(text, announceToast = false) {
    const trimmed = String(text || "").trim();
    if (!trimmed) {
      state.parsedItem = null;
      renderParsedItem();
      return;
    }

    const parsed = parsePoe2Item(trimmed);
    if (!parsed) {
      state.parsedItem = null;
      renderParsedItem();
      if (announceToast) {
        showToast("Kunde inte tolka texten — kopiera ett föremål i PoE 2 med Ctrl+C.");
      }
      return;
    }

    state.parsedItem = parsed;
    renderParsedItem();
    if (announceToast) {
      showToast(`✅ Inläst: ${parsed.name}`);
    }
  }

  /* ===========================
     TAB 2: VALUTA & MARKNAD
     =========================== */
  function renderMarketTable() {
    if (!state.pricesData || !Array.isArray(state.pricesData.items)) return;

    const q = state.marketQuery.trim().toLowerCase();
    const cat = state.marketCategory;

    let rows = state.pricesData.items.filter((item) => {
      if (cat !== "all" && item.category !== cat) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.baseType && item.baseType.toLowerCase().includes(q)) ||
        (item.category && item.category.toLowerCase().includes(q)) ||
        (item.note && item.note.toLowerCase().includes(q))
      );
    });

    rows = rows.slice().sort((a, b) => {
      if (state.marketSort === "price-asc") return (a.exalted || 0) - (b.exalted || 0);
      if (state.marketSort === "name-asc") return a.name.localeCompare(b.name, "sv");
      return (b.exalted || 0) - (a.exalted || 0);
    });

    const totalCount = state.pricesData.items.length;
    dom.marketCountBadge.textContent = `Visar ${rows.length} av ${totalCount} föremål`;

    if (rows.length === 0) {
      dom.marketTbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:24px; color:var(--text-dim);">Inga föremål matchade filtret.</td></tr>`;
      return;
    }

    const d2e = Number(state.pricesData.divineToExalted) || 140;

    dom.marketTbody.innerHTML = rows.map((item) => {
      const tm = tierMeta(item.tier);
      const ex = Number(item.exalted) || 0;
      const div = Number(item.divine) || (ex / d2e);
      const tradeUrl = safeUrl(buildMarketItemTradeUrl(item));
      const nameCls = item.category === "Uniques"
        ? "mkt-item-name cat-unique"
        : item.category === "Currency"
          ? "mkt-item-name cat-currency"
          : "mkt-item-name";

      return `
        <tr>
          <td>
            <span class="${nameCls}">${esc(item.name)}</span>
            ${item.baseType ? `<span class="mkt-item-base">${esc(item.baseType)}</span>` : ""}
          </td>
          <td><span class="meta-pill">${esc(item.category)}</span></td>
          <td><span class="verdict-tier-badge ${tm.cls}">${esc(tm.label)}</span></td>
          <td class="num-col"><strong>${esc(formatNumber(ex, 1))}</strong> Ex</td>
          <td class="num-col">${esc(formatNumber(div, 2))} Div</td>
          <td class="mkt-note">${esc(item.note || "")}</td>
          <td class="act-col">
            <div class="mkt-act-group">
              <button type="button" class="poe-mini-btn mkt-inspect-btn" data-item-name="${esc(item.name)}" title="Öppna i Priskoll">Priskoll</button>
              <a class="mkt-trade-link" href="${tradeUrl}" target="_blank" rel="noopener noreferrer">Trade ↗</a>
            </div>
          </td>
        </tr>
      `;
    }).join("");
  }

  async function fetchLivePoe2Scout() {
    if (!dom.btnFetchLive) return;
    const origLabel = dom.btnFetchLive.textContent;
    dom.btnFetchLive.disabled = true;
    dom.btnFetchLive.textContent = "⏳ Hämtar...";

    const selectedLeagueObj = (state.pricesData && state.pricesData.leagues || [])
      .find((l) => l.id === state.league);
    const scoutLeague = (selectedLeagueObj && selectedLeagueObj.poe2scout) || state.league;

    const endpoints = [
      `https://api.poe2scout.com/api/items/currency/currency?league=${encodeURIComponent(scoutLeague)}`,
      `https://api.poe2scout.com/items/currency/currency?league=${encodeURIComponent(scoutLeague)}`
    ];

    let updatedCount = 0;

    for (const url of endpoints) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      try {
        const res = await fetch(url, {
          signal: controller.signal,
          headers: { Accept: "application/json" }
        });
        clearTimeout(timer);
        if (!res.ok) continue;

        const payload = await res.json();
        const list = Array.isArray(payload)
          ? payload
          : Array.isArray(payload.items)
            ? payload.items
            : Array.isArray(payload.lines)
              ? payload.lines
              : [];

        if (list.length === 0) continue;

        // First look for Divine Orb rate in Exalted
        for (const entry of list) {
          const entryName = (entry.text || entry.name || "").trim().toLowerCase();
          const exVal = Number(entry.currentPrice ?? entry.exaltedValue ?? entry.price);
          if (entryName === "divine orb" && Number.isFinite(exVal) && exVal > 5) {
            state.pricesData.divineToExalted = Number(exVal.toFixed(1));
          }
        }

        const d2e = Number(state.pricesData.divineToExalted) || 140;
        for (const entry of list) {
          const entryName = (entry.text || entry.name || "").trim().toLowerCase();
          const exVal = Number(entry.currentPrice ?? entry.exaltedValue ?? entry.price);
          if (!entryName || !Number.isFinite(exVal) || exVal <= 0) continue;
          const existing = state.priceMap.get(entryName);
          if (existing) {
            existing.exalted = Number(exVal.toFixed(2));
            existing.divine = Number((exVal / d2e).toFixed(3));
            updatedCount += 1;
          }
        }

        if (updatedCount > 0) {
          const chaosEntry = state.priceMap.get("chaos orb");
          if (chaosEntry && chaosEntry.exalted > 0) {
            state.pricesData.divineToChaos = Number((d2e / chaosEntry.exalted).toFixed(1));
          }
          break;
        }
      } catch (_) {
        clearTimeout(timer);
      }
    }

    dom.btnFetchLive.disabled = false;
    dom.btnFetchLive.textContent = origLabel;

    if (updatedCount > 0) {
      state.isLivePrices = true;
      updatePriceStatusUI();
      renderMarketTable();
      if (state.parsedItem) renderParsedItem();
      showToast(`✅ Uppdaterade ${updatedCount} live-priser från poe2scout!`);
    } else {
      showToast("Live-priser ej nåbara (CORS/offline) — visar inbyggda riktvärden. Använd Trade ↗ för dagspris.");
    }
  }

  /* ===========================
     TAB 3: GUIDE, 1.0 & TOOLS
     =========================== */
  function loadChecks() {
    try {
      const raw = localStorage.getItem(STORAGE_CHECKS_KEY);
      state.checks = raw ? JSON.parse(raw) : {};
    } catch (_) {
      state.checks = {};
    }
  }

  function saveChecks() {
    try {
      localStorage.setItem(STORAGE_CHECKS_KEY, JSON.stringify(state.checks));
    } catch (_) {
      /* ignore storage quota */
    }
  }

  function renderRareGuide() {
    if (!state.guidesData || !Array.isArray(state.guidesData.rareSlots)) return;
    const slots = state.guidesData.rareSlots;

    dom.rareSlotTabs.innerHTML = slots.map((s) => `
      <button
        type="button"
        class="slot-pill ${s.id === state.activeRareSlot ? "active" : ""}"
        role="tab"
        aria-selected="${s.id === state.activeRareSlot ? "true" : "false"}"
        data-slot-id="${esc(s.id)}"
      >${esc(s.icon)} ${esc(s.label)}</button>
    `).join("");

    const active = slots.find((s) => s.id === state.activeRareSlot) || slots[0];
    if (!active) return;

    dom.rareSlotContent.innerHTML = `
      <div class="slot-card">
        <h3>${esc(active.icon)} ${esc(active.title)}</h3>
        <div class="slot-block">
          <span class="slot-block-label">✅ Leta efter (Must-haves)</span>
          <ul>${active.mustHave.map((item) => `<li>${esc(item)}</li>`).join("")}</ul>
        </div>
        <div class="slot-block jackpot">
          <span class="slot-block-label">💎 Jackpot-kombo (Divine+)</span>
          <p>${esc(active.jackpot)}</p>
        </div>
        <div class="slot-block skip">
          <span class="slot-block-label">🗑️ Sälj / Disenchant direkt när</span>
          <p>${esc(active.skip)}</p>
        </div>
      </div>
    `;
  }

  function renderPatch10AndChecklist() {
    if (!state.guidesData || !state.guidesData.patch10) return;
    const p = state.guidesData.patch10;

    if (dom.patchTitle) dom.patchTitle.textContent = `🔥 ${p.title}`;
    if (dom.patchDateBadge) dom.patchDateBadge.textContent = p.releaseLabel || "11 dec";

    dom.patchHighlights.innerHTML = (p.highlights || []).map((h) => `
      <li>
        <span class="patch-tag">${esc(h.tag)}</span>
        <span>${esc(h.text)}</span>
      </li>
    `).join("");

    const list = p.checklist || [];
    let doneCount = 0;

    dom.patchChecklist.innerHTML = list.map((item) => {
      const checked = Boolean(state.checks[item.id]);
      if (checked) doneCount += 1;
      return `
        <li class="check-item ${checked ? "is-done" : ""}">
          <label>
            <input type="checkbox" class="patch-check-cb" data-check-id="${esc(item.id)}" ${checked ? "checked" : ""}>
            <span>${esc(item.text)}</span>
          </label>
        </li>
      `;
    }).join("");

    const pct = list.length > 0 ? Math.round((doneCount / list.length) * 100) : 0;
    dom.checkProgressLabel.textContent = `${doneCount} / ${list.length}`;
    dom.checkProgressFill.style.width = `${pct}%`;
  }

  function renderToolsList() {
    if (!state.guidesData || !Array.isArray(state.guidesData.tools)) return;
    dom.toolsList.innerHTML = state.guidesData.tools.map((t) => {
      const kindCls = String(t.kind || "webb").toLowerCase();
      return `
        <a class="tool-card" href="${esc(safeUrl(t.url))}" target="_blank" rel="noopener noreferrer">
          <div class="tool-card-top">
            <span class="tool-card-name">${esc(t.name)} ↗</span>
            <span class="tool-kind-badge ${esc(kindCls)}">${esc(t.kind)}</span>
          </div>
          <p class="tool-card-desc">${esc(t.desc)}</p>
        </a>
      `;
    }).join("");
  }

  /* ===========================
     TAB NAVIGATION & EVENTS
     =========================== */
  function switchTab(tabId, updateHash = true) {
    const validTabs = ["checker", "market", "guide"];
    const target = validTabs.includes(tabId) ? tabId : "checker";
    state.activeTab = target;

    dom.tabButtons.forEach((btn) => {
      const isAct = btn.dataset.tab === target;
      btn.classList.toggle("active", isAct);
      btn.setAttribute("aria-selected", isAct ? "true" : "false");
    });

    dom.panels.checker.classList.toggle("hidden", target !== "checker");
    dom.panels.market.classList.toggle("hidden", target !== "market");
    dom.panels.guide.classList.toggle("hidden", target !== "guide");

    if (updateHash) {
      const hashMap = { checker: "#priskoll", market: "#marknad", guide: "#guide" };
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, "", hashMap[target]);
      }
    }
  }

  function syncTabFromHash() {
    const h = (window.location.hash || "").toLowerCase();
    if (h === "#marknad" || h === "#market") switchTab("market", false);
    else if (h === "#guide" || h === "#1.0") switchTab("guide", false);
    else switchTab("checker", false);
  }

  function bindEvents() {
    // Tab switching
    dom.tabButtons.forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab, true));
    });
    window.addEventListener("hashchange", syncTabFromHash);

    // League selector
    dom.leagueSelect.addEventListener("change", () => {
      state.league = dom.leagueSelect.value;
      try {
        localStorage.setItem(STORAGE_LEAGUE_KEY, state.league);
      } catch (_) { /* ignore */ }
      if (state.parsedItem) renderParsedItem();
      renderMarketTable();
      updatePriceStatusUI();
      showToast(`Liga ändrad till ${state.league}`);
    });

    // Copy page link
    dom.copyPageLinkBtn.addEventListener("click", () => {
      copyText(window.location.href, "🔗 Direktlänk kopierad!");
    });

    // Paste textarea input
    dom.itemPasteInput.addEventListener("input", () => {
      processRawInput(dom.itemPasteInput.value, false);
    });

    // Global Ctrl+V anywhere in Tab 1!
    window.addEventListener("paste", (event) => {
      if (state.activeTab !== "checker") return;
      const active = document.activeElement;
      if (active === dom.itemPasteInput) return; // handled natively + input event
      if (
        active &&
        (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.isContentEditable)
      ) {
        return;
      }
      const pasted = event.clipboardData ? event.clipboardData.getData("text") : "";
      if (!pasted || !pasted.trim()) return;
      event.preventDefault();
      dom.itemPasteInput.value = pasted;
      processRawInput(pasted, true);
    });

    // Clipboard read button
    dom.btnPasteClipboard.addEventListener("click", async () => {
      if (!navigator.clipboard || !navigator.clipboard.readText) {
        dom.itemPasteInput.focus();
        showToast("Tryck Ctrl+V direkt i rutan (webbläsaren begränsar urklippsknappen).");
        return;
      }
      try {
        const clip = await navigator.clipboard.readText();
        if (!clip || !clip.trim()) {
          showToast("Urklipp är tomt — kopiera ett föremål i PoE 2 med Ctrl+C först.");
          return;
        }
        dom.itemPasteInput.value = clip;
        processRawInput(clip, true);
      } catch (_) {
        dom.itemPasteInput.focus();
        showToast("Kunde inte läsa urklipp automatiskt — tryck Ctrl+V direkt på sidan!");
      }
    });

    // Clear button
    dom.btnClearInput.addEventListener("click", () => {
      dom.itemPasteInput.value = "";
      state.parsedItem = null;
      renderParsedItem();
      dom.itemPasteInput.focus();
    });

    // Demo chips
    document.querySelectorAll(".demo-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const key = chip.dataset.demo;
        if (!DEMO_ITEMS[key]) return;
        dom.itemPasteInput.value = DEMO_ITEMS[key];
        processRawInput(DEMO_ITEMS[key], true);
      });
    });

    // Min-roll percentage pills
    document.querySelectorAll(".roll-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        const mult = parseFloat(pill.dataset.roll);
        if (!Number.isFinite(mult)) return;
        state.rollMultiplier = mult;
        document.querySelectorAll(".roll-pill").forEach((p) => {
          p.classList.toggle("active", p === pill);
        });
        if (state.parsedItem) {
          for (const m of state.parsedItem.mods) {
            if (m.isMapped) {
              m.customMin = computeMinValue(m, state.rollMultiplier);
            }
          }
          renderParsedItem();
        }
      });
    });

    // Trade settings toggles
    [dom.optOnline, dom.optMatchBase, dom.optIlvl, dom.optDpsDef].forEach((cb) => {
      if (!cb) return;
      cb.addEventListener("change", () => {
        if (state.parsedItem) {
          renderParsedItem();
        }
      });
    });

    // Interactive Mod List (event delegation)
    dom.modsList.addEventListener("change", (e) => {
      if (!state.parsedItem) return;
      const target = e.target;
      const idx = parseInt(target.dataset.modIdx, 10);
      if (!Number.isInteger(idx) || !state.parsedItem.mods[idx]) return;

      if (target.classList.contains("mod-cb")) {
        state.parsedItem.mods[idx].checked = target.checked;
        const row = target.closest(".mod-row");
        if (row) row.classList.toggle("is-checked", target.checked);
        const checkedCount = state.parsedItem.mods.filter((m) => m.isMapped && m.checked).length;
        const mappedCount = state.parsedItem.mods.filter((m) => m.isMapped).length;
        dom.modsSummaryLabel.textContent = `Modifiers (${checkedCount} av ${mappedCount} Trade-mappade valda · ${state.parsedItem.mods.length} totalt)`;
        updateTradeLinks();
      }
    });

    dom.modsList.addEventListener("input", (e) => {
      if (!state.parsedItem) return;
      const target = e.target;
      if (!target.classList.contains("mod-min-input")) return;
      const idx = parseInt(target.dataset.modIdx, 10);
      if (!Number.isInteger(idx) || !state.parsedItem.mods[idx]) return;
      state.parsedItem.mods[idx].customMin = target.value;
      updateTradeLinks();
    });

    // Bulk mod check buttons
    dom.btnCheckAllMapped.addEventListener("click", () => {
      if (!state.parsedItem) return;
      state.parsedItem.mods.forEach((m) => {
        if (m.isMapped) m.checked = true;
      });
      renderModsList();
      updateTradeLinks();
    });

    dom.btnUncheckAllMods.addEventListener("click", () => {
      if (!state.parsedItem) return;
      state.parsedItem.mods.forEach((m) => {
        m.checked = false;
      });
      renderModsList();
      updateTradeLinks();
    });

    // Copy Trade URL button
    dom.btnCopyTradeUrl.addEventListener("click", () => {
      const url = dom.btnOpenTrade.dataset.tradeUrl || dom.btnOpenTrade.href;
      copyText(url, "🔗 PoE 2 Trade-länk kopierad!");
    });

    // Mini currency converter
    dom.convAmount.addEventListener("input", updateConverter);
    dom.convUnit.addEventListener("change", updateConverter);

    // Market tab controls
    dom.marketSearch.addEventListener("input", () => {
      state.marketQuery = dom.marketSearch.value;
      renderMarketTable();
    });

    document.querySelectorAll(".cat-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        state.marketCategory = pill.dataset.cat || "all";
        document.querySelectorAll(".cat-pill").forEach((p) => {
          p.classList.toggle("active", p === pill);
        });
        renderMarketTable();
      });
    });

    dom.marketSort.addEventListener("change", () => {
      state.marketSort = dom.marketSort.value;
      renderMarketTable();
    });

    dom.btnFetchLive.addEventListener("click", fetchLivePoe2Scout);

    // Market "Priskoll" quick inspect jump to Tab 1
    dom.marketTbody.addEventListener("click", (e) => {
      const btn = e.target.closest(".mkt-inspect-btn");
      if (!btn) return;
      const itemName = btn.dataset.itemName;
      const item = state.priceMap.get((itemName || "").toLowerCase());
      if (!item) return;

      const isUnique = item.category === "Uniques";
      const snippet = isUnique
        ? [
            `Item Class: ${item.baseType ? "Unique Item" : "Equipment"}`,
            "Rarity: Unique",
            item.name,
            item.baseType || item.name
          ].join("\n")
        : [
            `Item Class: ${item.category}`,
            "Rarity: Currency",
            item.name,
            "--------",
            "Stack Size: 1/20"
          ].join("\n");

      switchTab("checker", true);
      dom.itemPasteInput.value = snippet;
      processRawInput(snippet, true);
    });

    // Guide tab: rare slot tabs
    dom.rareSlotTabs.addEventListener("click", (e) => {
      const btn = e.target.closest(".slot-pill");
      if (!btn) return;
      state.activeRareSlot = btn.dataset.slotId;
      renderRareGuide();
    });

    // Guide tab: checklist toggles
    dom.patchChecklist.addEventListener("change", (e) => {
      const cb = e.target.closest(".patch-check-cb");
      if (!cb) return;
      const id = cb.dataset.checkId;
      state.checks[id] = cb.checked;
      saveChecks();
      renderPatch10AndChecklist();
    });

    dom.btnResetChecks.addEventListener("click", () => {
      state.checks = {};
      saveChecks();
      renderPatch10AndChecklist();
      showToast("Checklistan återställd.");
    });
  }

  /* ===========================
     BOOTSTRAP
     =========================== */
  function cacheDom() {
    dom.tabButtons = Array.from(document.querySelectorAll(".poe-tab"));
    dom.panels = {
      checker: document.getElementById("panel-checker"),
      market: document.getElementById("panel-market"),
      guide: document.getElementById("panel-guide")
    };
    dom.leagueSelect = document.getElementById("leagueSelect");
    dom.priceStatusPill = document.getElementById("priceStatusPill");
    dom.copyPageLinkBtn = document.getElementById("copyPageLinkBtn");
    dom.itemPasteInput = document.getElementById("itemPasteInput");
    dom.btnPasteClipboard = document.getElementById("btnPasteClipboard");
    dom.btnClearInput = document.getElementById("btnClearInput");
    dom.optOnline = document.getElementById("optOnline");
    dom.optMatchBase = document.getElementById("optMatchBase");
    dom.optIlvl = document.getElementById("optIlvl");
    dom.optDpsDef = document.getElementById("optDpsDef");
    dom.rateSummaryText = document.getElementById("rateSummaryText");
    dom.convAmount = document.getElementById("convAmount");
    dom.convUnit = document.getElementById("convUnit");
    dom.convResult = document.getElementById("convResult");
    dom.emptyResultState = document.getElementById("emptyResultState");
    dom.parsedResultState = document.getElementById("parsedResultState");
    dom.itemHeader = document.getElementById("itemHeader");
    dom.priceVerdictBanner = document.getElementById("priceVerdictBanner");
    dom.combatStatsStrip = document.getElementById("combatStatsStrip");
    dom.modsSummaryLabel = document.getElementById("modsSummaryLabel");
    dom.modsList = document.getElementById("modsList");
    dom.btnCheckAllMapped = document.getElementById("btnCheckAllMapped");
    dom.btnUncheckAllMods = document.getElementById("btnUncheckAllMods");
    dom.btnOpenTrade = document.getElementById("btnOpenTrade");
    dom.btnOpenScout = document.getElementById("btnOpenScout");
    dom.btnOpenNinja = document.getElementById("btnOpenNinja");
    dom.btnCopyTradeUrl = document.getElementById("btnCopyTradeUrl");
    dom.marketSearch = document.getElementById("marketSearch");
    dom.marketSort = document.getElementById("marketSort");
    dom.btnFetchLive = document.getElementById("btnFetchLive");
    dom.marketSourceNote = document.getElementById("marketSourceNote");
    dom.marketCountBadge = document.getElementById("marketCountBadge");
    dom.marketTbody = document.getElementById("marketTbody");
    dom.rareSlotTabs = document.getElementById("rareSlotTabs");
    dom.rareSlotContent = document.getElementById("rareSlotContent");
    dom.patchTitle = document.getElementById("patchTitle");
    dom.patchDateBadge = document.getElementById("patchDateBadge");
    dom.patchHighlights = document.getElementById("patchHighlights");
    dom.patchChecklist = document.getElementById("patchChecklist");
    dom.checkProgressLabel = document.getElementById("checkProgressLabel");
    dom.checkProgressFill = document.getElementById("checkProgressFill");
    dom.btnResetChecks = document.getElementById("btnResetChecks");
    dom.toolsList = document.getElementById("toolsList");
    dom.toast = document.getElementById("toast");
  }

  async function init() {
    cacheDom();
    loadChecks();
    bindEvents();
    syncTabFromHash();

    try {
      await loadAllData();
      initLeagues();
      updatePriceStatusUI();
      renderMarketTable();
      renderRareGuide();
      renderPatch10AndChecklist();
      renderToolsList();
    } catch (_) {
      showToast("Kunde inte ladda datafilerna — öppna sidan via en lokal eller publicerad webbserver.");
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
