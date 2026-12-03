const FALLBACK_WOT_URL = 'https://gaming.karnehall.com/wot/';
const STORAGE_KEY = 'gaming_karnehall_wot_checks_v1';

const ROLE_META = {
  heavy: { label: 'Heavy', badge: 'red', stroke: '#f87171', fill: 'rgba(248, 113, 113, 0.30)' },
  medium: { label: 'Medium', badge: 'cyan', stroke: '#38bdf8', fill: 'rgba(56, 189, 248, 0.30)' },
  td: { label: 'TD', badge: 'purple', stroke: '#c084fc', fill: 'rgba(192, 132, 252, 0.30)' },
  light: { label: 'Light', badge: 'green', stroke: '#34d399', fill: 'rgba(52, 211, 153, 0.30)' },
  danger: { label: 'Varning / Undvik', badge: 'amber', stroke: '#f59e0b', fill: 'rgba(245, 158, 11, 0.32)' },
};

const SPAWN_LABELS = {
  both: 'Båda spawns',
  north: 'Norr',
  south: 'Söder',
};

const state = {
  mode: 'battle',
  maps: [],
  guides: null,
  mapId: null,
  spawn: 'both',
  tankClass: 'all',
  mapSearch: '',
  selectedZoneIdx: null,
  techFilter: 'all',
  techSearch: '',
  checks: {},
};

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeUrl(url) {
  const raw = String(url ?? '').trim();
  if (/^https?:\/\//i.test(raw)) return raw;
  return '#';
}

function getShareUrl(hash = '') {
  const normalizedHash = hash ? (hash.startsWith('#') ? hash : `#${hash}`) : '';
  if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
    const cleanPath = window.location.pathname.replace(/index\.html$/, '');
    return `${window.location.origin}${cleanPath}${normalizedHash}`;
  }
  return `${FALLBACK_WOT_URL}${normalizedHash}`;
}

function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(window.__wotToastTimer);
  window.__wotToastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

async function copyShareLink(hash = '') {
  const url = getShareUrl(hash);
  try {
    await navigator.clipboard.writeText(url);
    showToast(`Kopierade ${url} — bara att klistra in i Discord!`);
  } catch {
    prompt('Kopiera länken till Discord:', url);
  }
}

function loadChecks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveChecks() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.checks));
  } catch {
    // Ignorerar tyst om localStorage är blockerat
  }
}

function normalizeRole(role) {
  const r = String(role ?? '').trim().toLowerCase();
  if (r === 'heavy' || r === 'ht') return 'heavy';
  if (r === 'medium' || r === 'mt') return 'medium';
  if (r === 'td') return 'td';
  if (r === 'light' || r === 'lt') return 'light';
  if (r === 'danger' || r === 'avoid' || r === 'warning' || r === 'amber') return 'danger';
  return 'medium';
}

function normalizeSpawn(spawn) {
  const s = String(spawn ?? '').trim().toLowerCase();
  if (s === 'north' || s === 'norr') return 'north';
  if (s === 'south' || s === 'söder' || s === 'soder') return 'south';
  return 'both';
}

function getSelectedMap() {
  if (!state.maps.length) return null;
  return state.maps.find(m => m.id === state.mapId) || state.maps[0];
}

function getFilteredMaps() {
  const q = state.mapSearch.trim().toLowerCase();
  if (!q) return state.maps;
  const starts = [];
  const contains = [];
  for (const m of state.maps) {
    const name = String(m.name || '').toLowerCase();
    const hay = `${name} ${m.type || ''} ${m.summary || ''}`.toLowerCase();
    if (name.startsWith(q)) {
      starts.push(m);
    } else if (hay.includes(q)) {
      contains.push(m);
    }
  }
  return [...starts, ...contains];
}

function isZoneMatch(zone) {
  const zRole = normalizeRole(zone.role);
  const zSpawn = normalizeSpawn(zone.spawn);
  const roleOk = state.tankClass === 'all' || zRole === state.tankClass;
  const spawnOk = state.spawn === 'both' || zSpawn === 'both' || zSpawn === state.spawn;
  return roleOk && spawnOk;
}

function setMode(mode, options = {}) {
  const { scrollToId = null } = options;
  state.mode = mode === 'garage' ? 'garage' : 'battle';

  const battleEl = document.getElementById('mode-battle');
  const garageEl = document.getElementById('mode-garage');
  const btnBattle = document.getElementById('modeBtnBattle');
  const btnGarage = document.getElementById('modeBtnGarage');

  if (battleEl) battleEl.classList.toggle('hidden', state.mode !== 'battle');
  if (garageEl) garageEl.classList.toggle('hidden', state.mode !== 'garage');

  if (btnBattle) {
    const active = state.mode === 'battle';
    btnBattle.classList.toggle('active', active);
    btnBattle.setAttribute('aria-selected', String(active));
  }
  if (btnGarage) {
    const active = state.mode === 'garage';
    btnGarage.classList.toggle('active', active);
    btnGarage.setAttribute('aria-selected', String(active));
  }

  if (scrollToId) {
    requestAnimationFrame(() => {
      const target = document.getElementById(scrollToId);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  }
}

function renderMapPills() {
  const container = document.getElementById('mapPills');
  if (!container) return;

  const filtered = getFilteredMaps();
  if (!filtered.length) {
    container.innerHTML = `<div class="wot-map-empty">Ingen karta matchar "${esc(state.mapSearch)}". Rensa sökfältet för att se alla kartor.</div>`;
    return;
  }

  const hasQuery = state.mapSearch.trim().length > 0;
  container.innerHTML = filtered.map((m, idx) => {
    const isActive = m.id === state.mapId;
    const isTop = hasQuery && idx === 0;
    return `
      <button
        type="button"
        class="wot-map-pill${isActive ? ' active' : ''}${isTop ? ' is-match-top' : ''}"
        data-map-id="${esc(m.id)}"
      >
        <span>${esc(m.name)}</span>
        <span class="badge ${esc(m.typeColor || 'cyan')}">${esc(m.type || 'Karta')}</span>
      </button>
    `;
  }).join('');
}

function renderMapBanner(map) {
  const banner = document.getElementById('mapBanner');
  if (!banner) return;

  if (!map) {
    banner.innerHTML = '<p class="wot-map-summary">Inga kartor inlästa.</p>';
    return;
  }

  const spawns = map.spawns || {};
  banner.innerHTML = `
    <div class="wot-map-banner-top">
      <div class="wot-map-title-group">
        <h3>${esc(map.name)}</h3>
        <span class="badge ${esc(map.typeColor || 'cyan')}">${esc(map.type || '')}</span>
      </div>
      <span class="sub">Visar: <strong>${esc(SPAWN_LABELS[state.spawn] || 'Båda spawns')}</strong> · <strong>${esc(state.tankClass === 'all' ? 'Alla klasser' : (ROLE_META[state.tankClass]?.label || state.tankClass))}</strong></span>
    </div>
    <p class="wot-map-summary">${esc(map.summary || '')}</p>
    ${(spawns.north || spawns.south) ? `
      <div class="wot-spawn-notes">
        ${spawns.north ? `<div class="wot-spawn-note"><strong>⬆️ Norr-spawn:</strong> ${esc(spawns.north)}</div>` : ''}
        ${spawns.south ? `<div class="wot-spawn-note"><strong>⬇️ Söder-spawn:</strong> ${esc(spawns.south)}</div>` : ''}
      </div>
    ` : ''}
  `;
}

function renderZoneReadout(map) {
  const box = document.getElementById('zoneReadout');
  if (!box) return;

  const zones = Array.isArray(map?.zones) ? map.zones : [];
  if (!zones.length) {
    box.innerHTML = `<p style="color:var(--text-dim);">Inga markerade zoner för denna karta ännu.</p>`;
    return;
  }

  let idx = state.selectedZoneIdx;
  let isAuto = false;

  if (idx === null || idx < 0 || idx >= zones.length) {
    const firstMatch = zones.findIndex(z => isZoneMatch(z));
    idx = firstMatch >= 0 ? firstMatch : 0;
    isAuto = true;
  }

  const z = zones[idx];
  const role = normalizeRole(z.role);
  const meta = ROLE_META[role] || ROLE_META.medium;
  const spawnKey = normalizeSpawn(z.spawn);
  const spawnText = SPAWN_LABELS[spawnKey] || 'Båda spawns';

  box.innerHTML = `
    <div class="wot-zone-readout-head">
      <span class="wot-zone-readout-title">
        ${z.grid ? `<code>${esc(z.grid)}</code> ` : ''}${esc(z.label || 'Zon')}
      </span>
      <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
        <span class="badge ${esc(meta.badge)}">${esc(meta.label)}</span>
        <span class="badge cyan">${esc(spawnText)}</span>
      </div>
    </div>
    <p>${esc(z.note || '')}</p>
    ${isAuto ? `<div class="sub" style="margin-top:5px;">Tips: Klicka på valfri cirkel i kartan (eller en ruta som t.ex. <code>${esc(z.grid || 'E5')}</code>) för att inspektera just den positionen.</div>` : ''}
  `;
}

function renderMinimap(map) {
  const svg = document.getElementById('minimapSvg');
  if (!svg) return;

  const parts = [];

  // 10x10 tactical grid lines (columns 1..0, rows A..K)
  for (let i = 1; i < 10; i++) {
    const pos = i * 10;
    const isCenter = i === 5;
    const stroke = isCenter ? 'rgba(56, 189, 248, 0.30)' : 'rgba(51, 84, 133, 0.42)';
    const width = isCenter ? '0.45' : '0.28';
    const dash = isCenter ? 'stroke-dasharray="1.8 1.4"' : '';
    parts.push(`<line x1="${pos}" y1="0" x2="${pos}" y2="100" stroke="${stroke}" stroke-width="${width}" ${dash} />`);
    parts.push(`<line x1="0" y1="${pos}" x2="100" y2="${pos}" stroke="${stroke}" stroke-width="${width}" ${dash} />`);
  }

  // Subtle North/South orientation watermarks
  parts.push(`<text x="50" y="3.6" font-size="2.9" font-weight="700" fill="rgba(146,167,196,0.45)" text-anchor="middle">NORR</text>`);
  parts.push(`<text x="50" y="98.0" font-size="2.9" font-weight="700" fill="rgba(146,167,196,0.45)" text-anchor="middle">SÖDER</text>`);

  const zones = Array.isArray(map?.zones) ? map.zones : [];
  const indexed = zones.map((z, idx) => ({
    z,
    idx,
    matched: isZoneMatch(z),
    selected: state.selectedZoneIdx === idx,
  }));

  // Draw dimmed first, then highlighted, then selected on top
  indexed.sort((a, b) => {
    if (a.selected !== b.selected) return a.selected ? 1 : -1;
    if (a.matched !== b.matched) return a.matched ? 1 : -1;
    return a.idx - b.idx;
  });

  for (const item of indexed) {
    const { z, idx, matched, selected } = item;
    const role = normalizeRole(z.role);
    const meta = ROLE_META[role] || ROLE_META.medium;
    const cx = Math.max(4, Math.min(96, Number(z.x) || 50));
    const cy = Math.max(4, Math.min(96, Number(z.y) || 50));
    const r = Math.max(4.5, Math.min(18, Number(z.r) || 7.5));
    const fontSize = Math.max(3.1, Math.min(4.6, r * 0.52));
    const gridText = z.grid ? String(z.grid) : (z.label ? String(z.label).slice(0, 4) : '•');
    const ariaText = `${z.grid || ''} ${z.label || ''} (${meta.label})`.trim();

    parts.push(`
      <g
        class="wot-zone-group${matched ? '' : ' is-dimmed'}${selected ? ' is-selected' : ''}"
        data-zone-idx="${idx}"
        tabindex="0"
        role="button"
        aria-label="${esc(ariaText)}"
      >
        <title>${esc(ariaText)}: ${esc(z.note || '')}</title>
        ${selected ? `<circle cx="${cx}" cy="${cy}" r="${(r + 1.8).toFixed(1)}" fill="none" stroke="#ffffff" stroke-width="0.65" stroke-dasharray="1.8 1.2" />` : ''}
        <circle
          class="wot-zone-circle"
          cx="${cx}"
          cy="${cy}"
          r="${r}"
          fill="${meta.fill}"
          fill-opacity="${matched ? '0.85' : '0.45'}"
          stroke="${meta.stroke}"
          stroke-width="${selected ? '1.2' : '0.8'}"
        />
        <text class="wot-zone-label" x="${cx}" y="${cy}" font-size="${fontSize.toFixed(2)}">${esc(gridText)}</text>
      </g>
    `);
  }

  svg.innerHTML = parts.join('');
}

function renderClassBriefings(map) {
  const container = document.getElementById('mapClassCards');
  if (!container) return;

  if (!map || !map.classes) {
    container.innerHTML = `<div class="card">Ingen klassinformation tillgänglig för denna karta.</div>`;
    return;
  }

  const order = ['heavy', 'medium', 'td', 'light'];
  const visibleClasses = state.tankClass === 'all'
    ? order.filter(cls => map.classes[cls])
    : (map.classes[state.tankClass] ? [state.tankClass] : []);

  if (!visibleClasses.length) {
    container.innerHTML = `<div class="card">Ingen specifik briefing hittades för vald klass.</div>`;
    return;
  }

  const zones = Array.isArray(map.zones) ? map.zones : [];

  container.innerHTML = visibleClasses.map(clsKey => {
    const info = map.classes[clsKey] || {};
    const meta = ROLE_META[clsKey] || ROLE_META.medium;

    const matchingZones = zones
      .map((z, idx) => ({ z, idx }))
      .filter(({ z }) => {
        if (normalizeRole(z.role) !== clsKey) return false;
        const zs = normalizeSpawn(z.spawn);
        return state.spawn === 'both' || zs === 'both' || zs === state.spawn;
      });

    const showNorth = state.spawn === 'both' || state.spawn === 'north';
    const showSouth = state.spawn === 'both' || state.spawn === 'south';

    const northLabel = map.spawns?.north || 'Norr-spawn';
    const southLabel = map.spawns?.south || 'Söder-spawn';

    return `
      <article class="wot-class-card role-${esc(clsKey)}">
        <div class="wot-class-card-head">
          <div class="wot-class-card-title">
            <span class="role-dot ${esc(clsKey)}"></span>
            <span>${esc(meta.label)} — Första 30 sek</span>
          </div>
          ${matchingZones.length ? `
            <div class="wot-grid-tags">
              ${matchingZones.map(({ z, idx }) => `
                <button type="button" class="wot-grid-chip" data-focus-zone="${idx}" title="Markera ${esc(z.grid || '')} på kartan">
                  ${esc(z.grid || z.label || 'Zon')}
                </button>
              `).join('')}
            </div>
          ` : ''}
        </div>

        <div class="wot-class-spawns">
          ${showNorth && info.north ? `
            <div class="wot-spawn-box${state.spawn === 'north' ? ' is-highlighted' : ''}">
              <span class="wot-spawn-box-label">⬆️ ${esc(northLabel)}</span>
              <span>${esc(info.north)}</span>
            </div>
          ` : ''}
          ${showSouth && info.south ? `
            <div class="wot-spawn-box${state.spawn === 'south' ? ' is-highlighted' : ''}">
              <span class="wot-spawn-box-label">⬇️ ${esc(southLabel)}</span>
              <span>${esc(info.south)}</span>
            </div>
          ` : ''}
        </div>

        <div class="wot-tip-row">
          <div class="wot-tip-box do">
            <strong>✅ Gör detta</strong>
            <span>${esc(info.tip || '—')}</span>
          </div>
          <div class="wot-tip-box avoid">
            <strong>⚠️ Undvik!</strong>
            <span>${esc(info.avoid || '—')}</span>
          </div>
        </div>
      </article>
    `;
  }).join('');
}

function renderActiveMap() {
  const map = getSelectedMap();
  renderMapPills();
  renderMapBanner(map);
  renderMinimap(map);
  renderZoneReadout(map);
  renderClassBriefings(map);
}

function renderCombatRules() {
  const grid = document.getElementById('combatRulesGrid');
  if (!grid) return;

  const rules = state.guides?.combatCheatSheet || [];
  if (!rules.length) {
    grid.innerHTML = `<div class="card">Inga stridsgrunder laddade.</div>`;
    return;
  }

  grid.innerHTML = rules.map(r => `
    <article class="wot-rule-card">
      <div class="wot-rule-card-head">
        <h3>${esc(r.title)}</h3>
        ${r.tag ? `<span class="badge ${esc(r.tagColor || 'cyan')}">${esc(r.tag)}</span>` : ''}
      </div>
      <p>${esc(r.rule)}</p>
    </article>
  `).join('');
}

function formatStrategyItem(item) {
  if (typeof item === 'string') return esc(item);
  if (item && typeof item === 'object') {
    const title = item.title || item.label || '';
    const desc = item.desc || item.text || item.rule || '';
    if (title && desc) return `<strong>${esc(title)}:</strong> ${esc(desc)}`;
    return esc(title || desc || '');
  }
  return '';
}

function renderHolidayOps() {
  const ho = state.guides?.holidayOps;
  if (!ho) return;

  const banner = document.getElementById('holidayBanner');
  if (banner) {
    banner.innerHTML = `
      <div class="wot-holiday-meta">
        ${ho.dates ? `<span class="badge amber">📅 ${esc(ho.dates)}</span>` : ''}
        ${ho.ambassador ? `<span class="badge green">🎬 Ambassadör: ${esc(ho.ambassador)}</span>` : ''}
      </div>
      <h3>${esc(ho.title || 'Holiday Ops 2027')}</h3>
      <p>${esc(ho.summary || '')}</p>
    `;
  }

  const dayOne = document.getElementById('holidayDayOne');
  if (dayOne) {
    dayOne.innerHTML = `<strong>⚡ Dag-1 tips:</strong> ${esc(ho.dayOneTip || '')}`;
  }

  renderHolidayChecklist();

  const stratBox = document.getElementById('holidayStrategy');
  if (stratBox) {
    const items = Array.isArray(ho.casualStrategy) ? ho.casualStrategy : [];
    stratBox.innerHTML = `
      <h3>🎯 70–80 % Casual-strategi (Maxa värde utan grind)</h3>
      ${items.length ? `
        <ul class="clean-list">
          ${items.map(it => `<li>${formatStrategyItem(it)}</li>`).join('')}
        </ul>
      ` : '<p class="sub">Ingen strategi angiven.</p>'}
    `;
  }
}

function renderHolidayChecklist() {
  const listEl = document.getElementById('holidayChecklist');
  const textEl = document.getElementById('holidayProgressText');
  const fillEl = document.getElementById('holidayProgressFill');
  const items = state.guides?.holidayOps?.checklist || [];

  const total = items.length;
  const doneCount = items.filter(it => Boolean(state.checks[it.id])).length;
  const pct = total ? Math.round((doneCount / total) * 100) : 0;

  if (textEl) textEl.textContent = `Avbockade: ${doneCount} / ${total} (${pct}%)`;
  if (fillEl) fillEl.style.width = `${pct}%`;

  if (!listEl) return;
  if (!items.length) {
    listEl.innerHTML = `<p class="sub">Checklistan är tom.</p>`;
    return;
  }

  listEl.innerHTML = items.map(item => {
    const checked = Boolean(state.checks[item.id]);
    return `
      <label class="wot-checklist-item${checked ? ' is-done' : ''}">
        <input
          type="checkbox"
          class="track-cb"
          data-check-id="${esc(item.id)}"
          ${checked ? 'checked' : ''}
        />
        <div class="wot-check-body">
          <div class="wot-check-head">
            <span class="wot-check-title">${esc(item.title)}</span>
            ${item.priority ? `<span class="badge ${esc(item.prioColor || 'cyan')}">${esc(item.priority)}</span>` : ''}
          </div>
          ${item.desc ? `<p class="wot-check-desc">${esc(item.desc)}</p>` : ''}
        </div>
      </label>
    `;
  }).join('');
}

function renderTechTrees() {
  const grid = document.getElementById('techTreesGrid');
  if (!grid) return;

  const list = state.guides?.techTrees || [];
  const q = state.techSearch.trim().toLowerCase();

  const filtered = list.filter(item => {
    if (state.techFilter === 'free' && !item.freeBranchPick) return false;
    if (state.techFilter === 'swedish' && !item.swedish) return false;
    if (['heavy', 'medium', 'td', 'light'].includes(state.techFilter)) {
      if (String(item.tankClass || '').toLowerCase() !== state.techFilter) return false;
    }

    if (!q) return true;
    const hl = Array.isArray(item.highlights) ? item.highlights.join(' ') : (item.highlights || '');
    const hay = `${item.name} ${item.nation} ${item.classLabel} ${item.tankClass} ${hl} ${item.playstyle} ${item.whyGood} ${item.watchOut}`.toLowerCase();
    return hay.includes(q);
  });

  if (!filtered.length) {
    grid.innerHTML = `<div class="card" style="grid-column:1/-1; text-align:center; color:var(--text-dim);">Inga vagnsgrenar matchar ditt filter eller din sökning.</div>`;
    return;
  }

  grid.innerHTML = filtered.map(item => {
    const highlights = Array.isArray(item.highlights)
      ? item.highlights.join(' → ')
      : (item.highlights || '');

    return `
      <article class="wot-tech-card${item.freeBranchPick ? ' is-free-pick' : ''}">
        <div class="wot-tech-head">
          <div>
            <h3>${esc(item.flag || '🚜')} ${esc(item.name)}</h3>
            <div class="wot-tech-nation">${esc(item.nation)} · ${esc(item.classLabel || item.tankClass || '')}</div>
          </div>
          ${item.difficulty ? `<span class="badge ${esc(item.diffColor || 'cyan')}">${esc(item.difficulty)}</span>` : ''}
        </div>

        <div class="wot-tech-badges">
          ${item.freeBranchPick ? `<span class="badge amber">⭐ Bäst för Gratis-grenen</span>` : ''}
          ${item.swedish ? `<span class="badge cyan">🇸🇪 Sverige</span>` : ''}
        </div>

        <div class="wot-tech-box">
          ${highlights ? `<div><strong>Höjdpunkter:</strong> ${esc(highlights)}</div>` : ''}
          ${item.playstyle ? `<div><strong>Spelstil:</strong> ${esc(item.playstyle)}</div>` : ''}
          ${item.whyGood ? `<div><strong>Varför bra:</strong> ${esc(item.whyGood)}</div>` : ''}
        </div>

        ${item.watchOut ? `<div class="wot-watchout"><strong>⚠️ Se upp för:</strong> ${esc(item.watchOut)}</div>` : ''}
      </article>
    `;
  }).join('');
}

function formatSlot(slot) {
  if (typeof slot === 'string') return esc(slot);
  if (slot && typeof slot === 'object') {
    const name = slot.item || slot.name || slot.slot || '';
    const why = slot.why || slot.desc || '';
    return why ? `<strong>${esc(name)}:</strong> ${esc(why)}` : esc(name);
  }
  return '';
}

function renderEquipment() {
  const grid = document.getElementById('equipmentGrid');
  if (grid) {
    const sets = state.guides?.equipmentSets || [];
    if (!sets.length) {
      grid.innerHTML = `<div class="card">Ingen utrustningsdata laddad.</div>`;
    } else {
      grid.innerHTML = sets.map(eq => {
        const slots = Array.isArray(eq.slots) ? eq.slots : [];
        const perksText = Array.isArray(eq.crewPerks) ? eq.crewPerks.join(', ') : (eq.crewPerks || '');
        return `
          <article class="wot-equip-card">
            <div class="wot-equip-head">
              <h3>${esc(eq.role)}</h3>
              ${eq.badge ? `<span class="badge ${esc(eq.badgeColor || 'cyan')}">${esc(eq.badge)}</span>` : ''}
            </div>

            ${slots.length ? `
              <ol class="wot-slot-list">
                ${slots.map(s => `<li>${formatSlot(s)}</li>`).join('')}
              </ol>
            ` : ''}

            ${perksText ? `
              <div class="wot-perks-box">
                <strong>Besättningsperks:</strong> ${esc(perksText)}
              </div>
            ` : ''}

            ${eq.note ? `<p class="sub" style="margin:0;">${esc(eq.note)}</p>` : ''}
          </article>
        `;
      }).join('');
    }
  }

  const toolsEl = document.getElementById('externalTools');
  if (toolsEl) {
    const tools = state.guides?.externalTools || [];
    toolsEl.innerHTML = tools.map(t => `
      <a href="${esc(safeUrl(t.url))}" target="_blank" rel="noopener noreferrer">${esc(t.name)} ↗</a>
    `).join('');
  }
}

function applyHashRoute(rawHash) {
  const hash = (rawHash || window.location.hash || '').trim();
  if (!hash) return;

  const lower = hash.toLowerCase();
  if (lower.startsWith('#map-')) {
    const targetId = lower.slice(5);
    if (targetId === 'guide') {
      setMode('battle', { scrollToId: 'map-guide' });
      return;
    }
    const found = state.maps.find(m => String(m.id || '').toLowerCase() === targetId);
    if (found) {
      state.mapId = found.id;
      state.selectedZoneIdx = null;
      renderActiveMap();
    }
    setMode('battle', { scrollToId: 'map-guide' });
    return;
  }

  if (lower === '#combat-basics') {
    setMode('battle', { scrollToId: 'combat-basics' });
    return;
  }

  if (lower === '#holiday-ops' || lower === '#tech-trees' || lower === '#equipment') {
    setMode('garage', { scrollToId: lower.slice(1) });
  }
}

function bindEvents() {
  // Top mode switcher buttons
  document.querySelectorAll('.wot-mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      setMode(btn.dataset.mode);
    });
  });

  // Hero Holiday Ops quick jump button
  const jumpHolidayBtn = document.getElementById('jumpHolidayBtn');
  if (jumpHolidayBtn) {
    jumpHolidayBtn.addEventListener('click', () => {
      setMode('garage', { scrollToId: 'holiday-ops' });
    });
  }

  // Sidebar navigation links
  document.querySelectorAll('.nav-links a[data-nav-mode]').forEach(link => {
    link.addEventListener('click', e => {
      e.preventDefault();
      const targetMode = link.dataset.navMode;
      const hash = link.getAttribute('href') || '';
      const targetId = hash.startsWith('#') ? hash.slice(1) : null;
      if (hash) history.replaceState(null, '', hash);
      setMode(targetMode, { scrollToId: targetId });
    });
  });

  // Copy link buttons
  document.querySelectorAll('.copy-btn[data-hash]').forEach(btn => {
    btn.addEventListener('click', () => {
      copyShareLink(btn.dataset.hash || '');
    });
  });

  const copyMapLinkBtn = document.getElementById('copyMapLinkBtn');
  if (copyMapLinkBtn) {
    copyMapLinkBtn.addEventListener('click', () => {
      const map = getSelectedMap();
      copyShareLink(map ? `#map-${map.id}` : '#map-guide');
    });
  }

  // Map live search + auto-select top match
  const mapSearchEl = document.getElementById('mapSearch');
  if (mapSearchEl) {
    mapSearchEl.addEventListener('input', () => {
      state.mapSearch = mapSearchEl.value || '';
      const matches = getFilteredMaps();
      if (state.mapSearch.trim() && matches.length > 0 && state.mapId !== matches[0].id) {
        state.mapId = matches[0].id;
        state.selectedZoneIdx = null;
        renderActiveMap();
      } else {
        renderMapPills();
      }
    });

    mapSearchEl.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        const matches = getFilteredMaps();
        if (matches.length > 0) {
          state.mapId = matches[0].id;
          state.selectedZoneIdx = null;
          renderActiveMap();
          mapSearchEl.blur();
          const banner = document.getElementById('mapBanner');
          if (banner) banner.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      } else if (e.key === 'Escape') {
        if (mapSearchEl.value) {
          mapSearchEl.value = '';
          state.mapSearch = '';
          renderMapPills();
        } else {
          mapSearchEl.blur();
        }
      }
    });
  }

  // Global "/" shortcut to focus map search immediately during 30s countdown
  document.addEventListener('keydown', e => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = (document.activeElement?.tagName || '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    e.preventDefault();
    if (state.mode !== 'battle') {
      setMode('battle');
    }
    const input = document.getElementById('mapSearch');
    if (input) {
      input.focus();
      input.select();
    }
  });

  // Map pill click
  const mapPillsEl = document.getElementById('mapPills');
  if (mapPillsEl) {
    mapPillsEl.addEventListener('click', e => {
      const btn = e.target.closest('.wot-map-pill');
      if (!btn) return;
      state.mapId = btn.dataset.mapId;
      state.selectedZoneIdx = null;
      renderActiveMap();
    });
  }

  // Spawn toggle
  document.querySelectorAll('[data-spawn]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.spawn = btn.dataset.spawn || 'both';
      state.selectedZoneIdx = null;
      document.querySelectorAll('[data-spawn]').forEach(b => {
        b.classList.toggle('active', b === btn);
      });
      renderActiveMap();
    });
  });

  // Tank class selector
  document.querySelectorAll('[data-class]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.tankClass = btn.dataset.class || 'all';
      state.selectedZoneIdx = null;
      document.querySelectorAll('[data-class]').forEach(b => {
        b.classList.toggle('active', b === btn);
      });
      renderActiveMap();
    });
  });

  // SVG minimap zone click & keyboard selection
  const minimapSvg = document.getElementById('minimapSvg');
  if (minimapSvg) {
    const handleZoneSelect = target => {
      const group = target.closest('.wot-zone-group');
      if (!group) return;
      const idx = Number(group.dataset.zoneIdx);
      if (Number.isNaN(idx)) return;
      state.selectedZoneIdx = idx;
      const map = getSelectedMap();
      renderMinimap(map);
      renderZoneReadout(map);
    };

    minimapSvg.addEventListener('click', e => handleZoneSelect(e.target));
    minimapSvg.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleZoneSelect(e.target);
      }
    });
  }

  // Clicking a grid chip inside right-hand briefing cards highlights that zone on minimap
  const classCardsEl = document.getElementById('mapClassCards');
  if (classCardsEl) {
    classCardsEl.addEventListener('click', e => {
      const chip = e.target.closest('[data-focus-zone]');
      if (!chip) return;
      const idx = Number(chip.dataset.focusZone);
      if (Number.isNaN(idx)) return;
      state.selectedZoneIdx = idx;
      const map = getSelectedMap();
      renderMinimap(map);
      renderZoneReadout(map);
    });
  }

  // Holiday Ops checklist checkboxes
  const checklistEl = document.getElementById('holidayChecklist');
  if (checklistEl) {
    checklistEl.addEventListener('change', e => {
      const cb = e.target.closest('input[data-check-id]');
      if (!cb) return;
      const id = cb.dataset.checkId;
      state.checks[id] = cb.checked;
      saveChecks();
      renderHolidayChecklist();
    });
  }

  // Reset Holiday Ops checklist button
  const resetBtn = document.getElementById('resetHolidayBtn');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      state.checks = {};
      saveChecks();
      renderHolidayChecklist();
      showToast('Holiday Ops-checklistan har återställts.');
    });
  }

  // Tech tree filters & search
  const techFiltersEl = document.getElementById('techFilters');
  if (techFiltersEl) {
    techFiltersEl.addEventListener('click', e => {
      const btn = e.target.closest('[data-tech-filter]');
      if (!btn) return;
      state.techFilter = btn.dataset.techFilter || 'all';
      techFiltersEl.querySelectorAll('.filter-btn').forEach(b => {
        b.classList.toggle('active', b === btn);
      });
      renderTechTrees();
    });
  }

  const techSearchEl = document.getElementById('techSearch');
  if (techSearchEl) {
    techSearchEl.addEventListener('input', () => {
      state.techSearch = techSearchEl.value || '';
      renderTechTrees();
    });
  }

  // Hash navigation support
  window.addEventListener('hashchange', () => {
    applyHashRoute(window.location.hash);
  });
}

async function boot() {
  state.checks = loadChecks();
  bindEvents();

  try {
    const [mapsRes, guidesRes] = await Promise.all([
      fetch('../data/wot-maps.json'),
      fetch('../data/wot-guides.json'),
    ]);

    if (!mapsRes.ok) throw new Error('data/wot-maps.json');
    if (!guidesRes.ok) throw new Error('data/wot-guides.json');

    const [mapsJson, guidesJson] = await Promise.all([
      mapsRes.json(),
      guidesRes.json(),
    ]);

    const rawMaps = Array.isArray(mapsJson.maps) ? mapsJson.maps : [];
    state.maps = [...rawMaps].sort((a, b) =>
      String(a.name || '').localeCompare(String(b.name || ''), 'sv')
    );
    state.guides = guidesJson;
    state.mapId = state.maps[0]?.id || null;

    const metaEl = document.getElementById('wotMeta');
    const updated = guidesJson.updated || mapsJson.updated;
    if (metaEl && updated) {
      metaEl.textContent = `Holiday Ops 2027 · Uppdaterad ${updated}`;
    }

    renderActiveMap();
    renderCombatRules();
    renderHolidayOps();
    renderTechTrees();
    renderEquipment();

    applyHashRoute(window.location.hash);
  } catch (err) {
    const box = document.getElementById('loadError');
    if (box) {
      box.classList.remove('hidden');
      box.innerHTML = `
        <strong>Kunde inte läsa WoT-data (${esc(err.message)}).</strong><br />
        Om du öppnade <code>index.html</code> direkt via dubbelklick (<code>file://</code>) blockerar webbläsaren JSON-laddning av säkerhetsskäl.
        Öppna sidan via <strong>https://gaming.karnehall.com/wot/</strong> eller en lokal webbserver.
      `;
    }
  }
}

boot();
