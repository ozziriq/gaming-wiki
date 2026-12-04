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

const GRID_COLS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
const GRID_ROWS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'J', 'K'];

function coordsToGrid(x, y) {
  const col = Math.max(0, Math.min(9, Math.floor(Number(x) / 10)));
  const row = Math.max(0, Math.min(9, Math.floor(Number(y) / 10)));
  return `${GRID_ROWS[row]}${GRID_COLS[col]}`;
}

function hasValidAim(zone) {
  if (!zone) return false;
  const ax = zone.aimX;
  const ay = zone.aimY;
  if (ax === null || ax === undefined || ax === '') return false;
  if (ay === null || ay === undefined || ay === '') return false;
  return Number.isFinite(Number(ax)) && Number.isFinite(Number(ay));
}

function isZoneMatch(zone) {
  const zRole = normalizeRole(zone.role);
  const zSpawn = normalizeSpawn(zone.spawn);
  const spawnOk = state.spawn === 'both' || zSpawn === 'both' || zSpawn === state.spawn;
  if (!spawnOk) return false;
  if (state.tankClass === 'all') return true;
  if (zRole === 'danger') return true;
  return zRole === state.tankClass;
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

function getAimLabel(role) {
  if (role === 'td') return 'Skottkon (±11°) mot';
  if (role === 'light') return 'Spottingkon (±18°) mot';
  return 'Siktar / pushar mot';
}

function renderZoneReadout(map) {
  const box = document.getElementById('zoneReadout');
  if (!box) return;

  const zones = Array.isArray(map?.zones) ? map.zones : [];
  if (!zones.length) {
    box.innerHTML = `<p style="color:var(--text-dim);">Inga markerade positioner för denna karta ännu.</p>`;
    return;
  }

  let idx = state.selectedZoneIdx;
  let isAuto = false;

  if (idx === null || idx < 0 || idx >= zones.length) {
    let firstMatch = -1;
    if (state.tankClass !== 'all') {
      firstMatch = zones.findIndex(z => isZoneMatch(z) && normalizeRole(z.role) === state.tankClass);
    }
    if (firstMatch < 0) {
      firstMatch = zones.findIndex(z => isZoneMatch(z));
    }
    idx = firstMatch >= 0 ? firstMatch : 0;
    isAuto = true;
  }

  const z = zones[idx];
  const role = normalizeRole(z.role);
  const meta = ROLE_META[role] || ROLE_META.medium;
  const spawnKey = normalizeSpawn(z.spawn);
  const spawnText = SPAWN_LABELS[spawnKey] || 'Båda spawns';
  const showAim = role !== 'danger' && hasValidAim(z);
  const targetGrid = showAim ? coordsToGrid(z.aimX, z.aimY) : '';

  box.innerHTML = `
    <div class="wot-zone-readout-head">
      <span class="wot-zone-readout-title">
        ${z.grid ? `<code>${esc(z.grid)}</code> ` : ''}${esc(z.label || 'Position')}
      </span>
      <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
        <span class="badge ${esc(meta.badge)}">${esc(meta.label)}</span>
        <span class="badge cyan">${esc(spawnText)}</span>
      </div>
    </div>
    <p>${esc(z.note || '')}</p>
    ${showAim ? `<div class="wot-zone-aim-meta">➔ ${esc(getAimLabel(role))} <code>${esc(targetGrid)}</code></div>` : ''}
    ${isAuto ? `<div class="sub" style="margin-top:5px;">Exakt position — klicka på valfri ikon i kartan (eller en ruta nedan) för att se exakt hörn/buske och skottriktning.</div>` : ''}
  `;
}

function getPolygonCenter(pointsStr) {
  const nums = String(pointsStr || '').match(/-?\d+(?:\.\d+)?/g);
  if (!nums || nums.length < 2) return null;
  let sx = 0;
  let sy = 0;
  let count = 0;
  for (let i = 0; i + 1 < nums.length; i += 2) {
    sx += Number(nums[i]);
    sy += Number(nums[i + 1]);
    count += 1;
  }
  return count ? { x: sx / count, y: sy / count } : null;
}

function renderTerrainAndBases(map) {
  const terrain = map?.terrain;
  const bases = map?.bases;
  const out = [];
  const labels = [];

  if (terrain && typeof terrain === 'object') {
    out.push('<g class="wot-terrain-layer" pointer-events="none">');

    const water = Array.isArray(terrain.water) ? terrain.water : [];
    for (const item of water) {
      if (!item?.points) continue;
      out.push(`<polygon points="${esc(item.points)}" fill="rgba(14, 78, 138, 0.55)" stroke="rgba(56, 189, 248, 0.45)" stroke-width="0.55" />`);
      if (item.label) {
        const c = getPolygonCenter(item.points);
        if (c) labels.push({ x: c.x, y: c.y, text: item.label });
      }
    }

    const hills = Array.isArray(terrain.hills) ? terrain.hills : [];
    for (const item of hills) {
      if (!item?.points) continue;
      out.push(`<polygon points="${esc(item.points)}" fill="rgba(120, 144, 178, 0.22)" stroke="rgba(148, 179, 214, 0.45)" stroke-width="0.55" stroke-dasharray="2.2 1.2" />`);
      if (item.label) {
        const c = getPolygonCenter(item.points);
        if (c) labels.push({ x: c.x, y: c.y, text: item.label });
      }
    }

    const forests = Array.isArray(terrain.forests) ? terrain.forests : [];
    for (const item of forests) {
      if (!item?.points) continue;
      out.push(`<polygon points="${esc(item.points)}" fill="rgba(22, 101, 68, 0.32)" stroke="rgba(52, 211, 153, 0.35)" stroke-width="0.45" />`);
      if (item.label) {
        const c = getPolygonCenter(item.points);
        if (c) labels.push({ x: c.x, y: c.y, text: item.label });
      }
    }

    const roads = Array.isArray(terrain.roads) ? terrain.roads : [];
    for (const item of roads) {
      if (!item?.d) continue;
      if (item.kind === 'rail') {
        out.push(`<path d="${esc(item.d)}" stroke="rgba(245, 158, 11, 0.42)" stroke-width="0.9" stroke-dasharray="2.2 1.4" fill="none" stroke-linecap="round" stroke-linejoin="round" />`);
      } else {
        out.push(`<path d="${esc(item.d)}" stroke="rgba(203, 213, 225, 0.30)" stroke-width="0.9" fill="none" stroke-linecap="round" stroke-linejoin="round" />`);
      }
    }

    const city = Array.isArray(terrain.city) ? terrain.city : [];
    for (const item of city) {
      const x = Number(item?.x);
      const y = Number(item?.y);
      const w = Number(item?.w);
      const h = Number(item?.h);
      if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) continue;
      out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="0.8" fill="rgba(148, 163, 184, 0.28)" stroke="rgba(203, 213, 225, 0.5)" stroke-width="0.5" />`);
      if (item.label) {
        labels.push({ x: x + w / 2, y: y + h / 2, text: item.label });
      }
    }

    for (const lbl of labels) {
      out.push(`<text class="wot-terrain-label" x="${lbl.x.toFixed(1)}" y="${lbl.y.toFixed(1)}" font-size="2.7" fill="rgba(226, 232, 240, 0.55)">${esc(lbl.text)}</text>`);
    }

    out.push('</g>');
  }

  if (bases && typeof bases === 'object') {
    const baseDefs = [
      { key: 'north', data: bases.north, color: '#34d399', fill: 'rgba(52, 211, 153, 0.24)', defaultLabel: 'I' },
      { key: 'south', data: bases.south, color: '#fb7185', fill: 'rgba(251, 113, 133, 0.24)', defaultLabel: 'II' },
    ];
    out.push('<g class="wot-bases-layer" pointer-events="none">');
    for (const def of baseDefs) {
      if (!def.data) continue;
      const bx = Number(def.data.x);
      const by = Number(def.data.y);
      if (!Number.isFinite(bx) || !Number.isFinite(by)) continue;
      const isSelected = state.spawn === def.key;
      const isDimmed = state.spawn !== 'both' && state.spawn !== def.key;
      const s = isSelected ? 4.4 : 3.6;
      const label = def.data.label || def.defaultLabel;
      const pts = `${bx},${(by - s).toFixed(1)} ${(bx + s).toFixed(1)},${by} ${bx},${(by + s).toFixed(1)} ${(bx - s).toFixed(1)},${by}`;
      const outerS = s + 1.8;
      const outerPts = `${bx},${(by - outerS).toFixed(1)} ${(bx + outerS).toFixed(1)},${by} ${bx},${(by + outerS).toFixed(1)} ${(bx - outerS).toFixed(1)},${by}`;
      out.push(`
        <g class="wot-base-marker${isSelected ? ' is-active' : ''}${isDimmed ? ' is-dimmed' : ''}">
          ${isSelected ? `<polygon points="${outerPts}" fill="none" stroke="${def.color}" stroke-width="0.65" stroke-dasharray="1.4 1.0" />` : ''}
          <polygon points="${pts}" fill="${def.fill}" stroke="${def.color}" stroke-width="${isSelected ? '1.0' : '0.75'}" />
          <text class="wot-base-label" x="${bx}" y="${by}" fill="#ffffff" font-size="${isSelected ? '3.4' : '3.0'}">${esc(label)}</text>
        </g>
      `);
    }
    out.push('</g>');
  }

  return out.join('');
}

function renderMinimapDefs(idPrefix = '') {
  const arrowDefs = [
    { id: `${idPrefix}arrow-heavy`, color: '#f87171' },
    { id: `${idPrefix}arrow-medium`, color: '#38bdf8' },
    { id: `${idPrefix}arrow-td`, color: '#c084fc' },
    { id: `${idPrefix}arrow-light`, color: '#34d399' },
  ];
  return `
    <defs>
      ${arrowDefs.map(a => `
        <marker
          id="${a.id}"
          markerWidth="4.4"
          markerHeight="4.4"
          refX="3.3"
          refY="2.2"
          orient="auto"
          markerUnits="userSpaceOnUse"
        >
          <path d="M 0.3,0.4 L 4.0,2.2 L 0.3,4.0 L 1.25,2.2 Z" fill="${a.color}" stroke="#070b12" stroke-width="0.28" stroke-linejoin="round" />
        </marker>
      `).join('')}
    </defs>
  `;
}

function buildConeSectorGeometry(cx, cy, tx, ty, halfDeg) {
  const dx = tx - cx;
  const dy = ty - cy;
  const dist = Math.hypot(dx, dy);
  const theta = Math.atan2(dy, dx);
  const halfRad = (halfDeg * Math.PI) / 180;
  const a1 = theta - halfRad;
  const a2 = theta + halfRad;
  const x1 = cx + dist * Math.cos(a1);
  const y1 = cy + dist * Math.sin(a1);
  const x2 = cx + dist * Math.cos(a2);
  const y2 = cy + dist * Math.sin(a2);
  const r = dist.toFixed(2);
  const sectorPath = `M ${cx.toFixed(2)},${cy.toFixed(2)} L ${x1.toFixed(2)},${y1.toFixed(2)} A ${r},${r} 0 0 1 ${x2.toFixed(2)},${y2.toFixed(2)} Z`;
  const raysPath = `M ${x1.toFixed(2)},${y1.toFixed(2)} L ${cx.toFixed(2)},${cy.toFixed(2)} L ${x2.toFixed(2)},${y2.toFixed(2)}`;
  const arcPath = `M ${x1.toFixed(2)},${y1.toFixed(2)} A ${r},${r} 0 0 1 ${x2.toFixed(2)},${y2.toFixed(2)}`;
  return { dist, dx, dy, sectorPath, raysPath, arcPath };
}

function renderDirectionalVector(cx, cy, z, role, meta, selected, idPrefix = '') {
  if (role === 'danger' || !hasValidAim(z)) return '';
  const tx = Math.max(1.5, Math.min(98.5, Number(z.aimX)));
  const ty = Math.max(1.5, Math.min(98.5, Number(z.aimY)));
  const dx = tx - cx;
  const dy = ty - cy;
  const dist = Math.hypot(dx, dy);
  if (dist < 2.2) return '';

  const startOffset = dist > 5.2 ? 3.2 : 0;
  const sx = cx + (dx / dist) * startOffset;
  const sy = cy + (dy / dist) * startOffset;

  if (role === 'td') {
    const cone = buildConeSectorGeometry(cx, cy, tx, ty, 11);
    const fillOpacity = selected ? '0.26' : '0.16';
    const rayOpacity = selected ? '0.88' : '0.58';
    return `
      <g class="wot-vector-item${selected ? ' is-selected' : ''}">
        <path d="${cone.sectorPath}" fill="rgba(192, 132, 252, ${fillOpacity})" stroke="none" />
        <path d="${cone.raysPath}" fill="none" stroke="rgba(192, 132, 252, ${rayOpacity})" stroke-width="${selected ? '0.52' : '0.40'}" stroke-dasharray="1.6 1.1" stroke-linecap="round" />
        <path d="${cone.arcPath}" fill="none" stroke="rgba(192, 132, 252, ${selected ? '0.70' : '0.40'})" stroke-width="0.38" stroke-dasharray="1.3 1.1" />
        <line x1="${sx.toFixed(2)}" y1="${sy.toFixed(2)}" x2="${tx.toFixed(2)}" y2="${ty.toFixed(2)}" stroke="rgba(7, 11, 18, 0.72)" stroke-width="${selected ? '1.35' : '1.05'}" stroke-linecap="round" />
        <line x1="${sx.toFixed(2)}" y1="${sy.toFixed(2)}" x2="${tx.toFixed(2)}" y2="${ty.toFixed(2)}" stroke="#c084fc" stroke-width="${selected ? '0.85' : '0.62'}" stroke-linecap="round" marker-end="url(#${idPrefix}arrow-td)" />
      </g>
    `;
  }

  if (role === 'light') {
    const cone = buildConeSectorGeometry(cx, cy, tx, ty, 18);
    const fillOpacity = selected ? '0.25' : '0.15';
    const rayOpacity = selected ? '0.88' : '0.58';
    return `
      <g class="wot-vector-item${selected ? ' is-selected' : ''}">
        <path d="${cone.sectorPath}" fill="rgba(52, 211, 153, ${fillOpacity})" stroke="none" />
        <path d="${cone.raysPath}" fill="none" stroke="rgba(52, 211, 153, ${rayOpacity})" stroke-width="${selected ? '0.50' : '0.38'}" stroke-dasharray="1.4 1.1" stroke-linecap="round" />
        <path d="${cone.arcPath}" fill="none" stroke="rgba(52, 211, 153, ${selected ? '0.78' : '0.46'})" stroke-width="0.45" stroke-dasharray="1.8 1.2" />
        <line x1="${sx.toFixed(2)}" y1="${sy.toFixed(2)}" x2="${tx.toFixed(2)}" y2="${ty.toFixed(2)}" stroke="#34d399" stroke-width="${selected ? '0.78' : '0.55'}" stroke-dasharray="1.8 1.1" stroke-linecap="round" marker-end="url(#${idPrefix}arrow-light)" />
      </g>
    `;
  }

  const markerId = `${idPrefix}${role === 'heavy' ? 'arrow-heavy' : 'arrow-medium'}`;
  return `
    <g class="wot-vector-item${selected ? ' is-selected' : ''}">
      <line x1="${sx.toFixed(2)}" y1="${sy.toFixed(2)}" x2="${tx.toFixed(2)}" y2="${ty.toFixed(2)}" stroke="rgba(7, 11, 18, 0.78)" stroke-width="${selected ? '1.65' : '1.30'}" stroke-linecap="round" />
      <line x1="${sx.toFixed(2)}" y1="${sy.toFixed(2)}" x2="${tx.toFixed(2)}" y2="${ty.toFixed(2)}" stroke="${meta.stroke}" stroke-width="${selected ? '0.98' : '0.74'}" stroke-linecap="round" marker-end="url(#${markerId})" />
    </g>
  `;
}

function renderPinIcon(cx, cy, role, meta, selected) {
  let glyph = '';
  if (role === 'danger') {
    glyph = `
      <polygon
        points="-1.35,-3.25 1.35,-3.25 3.25,-1.35 3.25,1.35 1.35,3.25 -1.35,3.25 -3.25,1.35 -3.25,-1.35"
        fill="#14090d"
        stroke="#f59e0b"
        stroke-width="${selected ? '0.78' : '0.58'}"
        stroke-linejoin="round"
      />
      <path d="M -1.45,-1.45 L 1.45,1.45 M 1.45,-1.45 L -1.45,1.45" stroke="#f87171" stroke-width="0.96" stroke-linecap="round" />
      <path d="M -1.45,-1.45 L 1.45,1.45 M 1.45,-1.45 L -1.45,1.45" stroke="#fbbf24" stroke-width="0.30" stroke-linecap="round" />
    `;
  } else {
    const halo = `<circle cx="0" cy="0" r="3.4" fill="#070b12" stroke="${meta.stroke}" stroke-width="${selected ? '0.78' : '0.50'}" />`;
    if (role === 'heavy') {
      glyph = `
        ${halo}
        <polygon points="0,-2.35 2.25,-0.55 1.75,1.95 0,2.45 -1.75,1.95 -2.25,-0.55" fill="#f87171" stroke="#ffffff" stroke-width="0.32" stroke-linejoin="round" />
        <line x1="-1.1" y1="-0.42" x2="1.1" y2="-0.42" stroke="#ffffff" stroke-width="0.50" stroke-linecap="round" />
        <line x1="-1.1" y1="0.58" x2="1.1" y2="0.58" stroke="#ffffff" stroke-width="0.50" stroke-linecap="round" />
      `;
    } else if (role === 'medium') {
      glyph = `
        ${halo}
        <polygon points="0,-2.4 2.4,0 0,2.4 -2.4,0" fill="#38bdf8" stroke="#ffffff" stroke-width="0.32" stroke-linejoin="round" />
        <line x1="-1.05" y1="1.05" x2="1.05" y2="-1.05" stroke="#ffffff" stroke-width="0.55" stroke-linecap="round" />
      `;
    } else if (role === 'td') {
      glyph = `
        ${halo}
        <polygon points="-2.2,-1.6 2.2,-1.6 0,2.35" fill="#c084fc" stroke="#ffffff" stroke-width="0.40" stroke-linejoin="round" />
      `;
    } else {
      glyph = `
        ${halo}
        <polygon points="0,-2.35 2.35,0 0,2.35 -2.35,0" fill="#34d399" stroke="#ffffff" stroke-width="0.40" stroke-linejoin="round" />
      `;
    }
  }

  return `
    <g transform="translate(${cx.toFixed(2)}, ${cy.toFixed(2)})">
      ${selected ? `<circle class="wot-pin-reticle" cx="0" cy="0" r="4.85" fill="none" stroke="#ffffff" stroke-width="0.60" stroke-dasharray="1.5 1.0" />` : ''}
      <g class="wot-pin-inner">
        ${glyph}
      </g>
    </g>
  `;
}

function renderGridPill(cx, cy, gridText, meta, zSpawn, selected) {
  const showSpawnDot = state.spawn === 'both' && (zSpawn === 'north' || zSpawn === 'south');
  const dotExtra = showSpawnDot ? 1.8 : 0;
  const pillW = Math.min(18, Math.max(5.6, gridText.length * 1.48 + 2.2 + dotExtra));
  const pillH = 3.6;
  const preferredY = cy < 87 ? cy + 5.7 : cy - 5.7;
  const pcx = Math.max(pillW / 2 + 0.7, Math.min(100 - pillW / 2 - 0.7, cx));
  const pcy = Math.max(pillH / 2 + 0.7, Math.min(100 - pillH / 2 - 0.7, preferredY));
  const px = pcx - pillW / 2;
  const py = pcy - pillH / 2;
  const textX = showSpawnDot ? pcx + 0.85 : pcx;
  const spawnDotColor = zSpawn === 'north' ? '#34d399' : '#fb7185';

  return `
    <g>
      <rect
        class="wot-pin-grid-pill"
        x="${px.toFixed(2)}"
        y="${py.toFixed(2)}"
        width="${pillW.toFixed(2)}"
        height="${pillH.toFixed(2)}"
        rx="1.2"
        fill="rgba(7, 11, 18, 0.92)"
        stroke="${selected ? '#ffffff' : meta.stroke}"
        stroke-width="${selected ? '0.52' : '0.36'}"
      />
      ${showSpawnDot ? `<circle cx="${(px + 1.45).toFixed(2)}" cy="${pcy.toFixed(2)}" r="0.72" fill="${spawnDotColor}" />` : ''}
      <text class="wot-pin-grid-text" x="${textX.toFixed(2)}" y="${pcy.toFixed(2)}" font-size="2.35">${esc(gridText)}</text>
    </g>
  `;
}

function buildMinimapSvgContent(map, idPrefix = '') {
  const parts = [];
  parts.push(renderMinimapDefs(idPrefix));

  // Fallback tactical terrain (visas automatiskt om lokal PNG-minimap saknas)
  parts.push(renderTerrainAndBases(map));

  // Riktig in-game WoT-minimap (wot/maps/<id>.png) om filen finns på plats
  if (map?.id) {
    parts.push(`
      <g class="wot-minimap-photo-layer" pointer-events="none">
        <image
          href="maps/${esc(map.id)}.png"
          x="0"
          y="0"
          width="100"
          height="100"
          preserveAspectRatio="xMidYMid slice"
        />
        <rect x="0" y="0" width="100" height="100" fill="rgba(7, 11, 18, 0.20)" />
      </g>
    `);
  }

  // 10x10 tactical grid lines (columns 1..0, rows A..K)
  for (let i = 1; i < 10; i++) {
    const pos = i * 10;
    const isCenter = i === 5;
    const stroke = isCenter ? 'rgba(56, 189, 248, 0.42)' : 'rgba(226, 232, 240, 0.24)';
    const width = isCenter ? '0.45' : '0.28';
    const dash = isCenter ? 'stroke-dasharray="1.8 1.4"' : '';
    parts.push(`<line x1="${pos}" y1="0" x2="${pos}" y2="100" stroke="${stroke}" stroke-width="${width}" ${dash} />`);
    parts.push(`<line x1="0" y1="${pos}" x2="100" y2="${pos}" stroke="${stroke}" stroke-width="${width}" ${dash} />`);
  }

  // Rita basmarkörer ovanpå kartbilden så de alltid syns skarpt
  if (map?.bases && typeof map.bases === 'object') {
    parts.push(renderTerrainAndBases({ bases: map.bases }));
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

  // Directional firing cones / spotting cones / tactical push arrows underneath pins
  const vectorParts = [];
  for (const item of indexed) {
    const { z, matched, selected } = item;
    if (!matched && !selected) continue;
    const role = normalizeRole(z.role);
    const meta = ROLE_META[role] || ROLE_META.medium;
    const cx = Math.max(3.6, Math.min(96.4, Number.isFinite(Number(z.x)) ? Number(z.x) : 50));
    const cy = Math.max(3.6, Math.min(96.4, Number.isFinite(Number(z.y)) ? Number(z.y) : 50));
    const vecSvg = renderDirectionalVector(cx, cy, z, role, meta, selected, idPrefix);
    if (vecSvg) vectorParts.push(vecSvg);
  }
  if (vectorParts.length) {
    parts.push(`<g class="wot-vector-layer" pointer-events="none">${vectorParts.join('')}</g>`);
  }

  // Exact tactical position pins + grid pills
  for (const item of indexed) {
    const { z, idx, matched, selected } = item;
    const role = normalizeRole(z.role);
    const meta = ROLE_META[role] || ROLE_META.medium;
    const zSpawn = normalizeSpawn(z.spawn);
    const cx = Math.max(3.6, Math.min(96.4, Number.isFinite(Number(z.x)) ? Number(z.x) : 50));
    const cy = Math.max(3.6, Math.min(96.4, Number.isFinite(Number(z.y)) ? Number(z.y) : 50));
    const gridText = z.grid ? String(z.grid) : (z.label ? String(z.label).slice(0, 4) : '•');
    const ariaText = `${z.grid || ''} ${z.label || ''} (${meta.label})`.trim();

    parts.push(`
      <g
        class="wot-zone-group spawn-${esc(zSpawn)}${matched ? '' : ' is-dimmed'}${selected ? ' is-selected' : ''}"
        data-zone-idx="${idx}"
        tabindex="0"
        role="button"
        aria-label="${esc(ariaText)}"
      >
        <title>${esc(ariaText)}: ${esc(z.note || '')}</title>
        ${renderPinIcon(cx, cy, role, meta, selected)}
        ${renderGridPill(cx, cy, gridText, meta, zSpawn, selected)}
      </g>
    `);
  }

  return parts.join('');
}

function renderMapModal(map) {
  const modal = document.getElementById('mapModal');
  if (!modal || modal.classList.contains('hidden')) return;

  const titleEl = document.getElementById('modalMapTitle');
  const badgeEl = document.getElementById('modalMapBadge');
  const modalSvg = document.getElementById('modalMinimapSvg');
  const modalReadout = document.getElementById('modalZoneReadout');
  const modalList = document.getElementById('modalPinList');

  if (titleEl) titleEl.textContent = map?.name || 'Karta';
  if (badgeEl) {
    badgeEl.textContent = map?.type || '';
    badgeEl.className = `badge ${esc(map?.typeColor || 'cyan')}`;
  }
  if (modalSvg) {
    modalSvg.innerHTML = buildMinimapSvgContent(map, 'm-');
  }

  const mainReadout = document.getElementById('zoneReadout');
  if (modalReadout && mainReadout) {
    modalReadout.innerHTML = mainReadout.innerHTML;
  }

  if (modalList) {
    const zones = Array.isArray(map?.zones) ? map.zones : [];
    const visible = zones
      .map((z, idx) => ({ z, idx }))
      .filter(({ z }) => isZoneMatch(z));

    modalList.innerHTML = visible.map(({ z, idx }) => {
      const role = normalizeRole(z.role);
      const meta = ROLE_META[role] || ROLE_META.medium;
      const isSelected = state.selectedZoneIdx === idx;
      return `
        <button type="button" class="wot-modal-pin-btn${isSelected ? ' is-selected' : ''}" data-modal-zone="${idx}">
          <span><code>${esc(z.grid || '•')}</code> <strong>${esc(z.label || 'Position')}</strong></span>
          <span class="badge ${esc(meta.badge)}">${esc(meta.label)}</span>
        </button>
      `;
    }).join('');
  }
}

function renderMinimap(map) {
  const svg = document.getElementById('minimapSvg');
  if (svg) {
    svg.innerHTML = buildMinimapSvgContent(map, '');
  }
  renderMapModal(map);
}

function syncSelectedGridChips() {
  document.querySelectorAll('#mapClassCards [data-focus-zone]').forEach(chip => {
    const idx = Number(chip.dataset.focusZone);
    chip.classList.toggle('is-selected', state.selectedZoneIdx === idx);
  });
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
                <button type="button" class="wot-grid-chip${state.selectedZoneIdx === idx ? ' is-selected' : ''}" data-focus-zone="${idx}" title="Markera ${esc(z.grid || '')} på kartan">
                  ${esc(z.grid || z.label || 'Position')}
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
  renderZoneReadout(map);
  renderMinimap(map);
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

const NATION_SVG_MAP = {
  ussr: `
    <rect width="28" height="18" fill="#b91c1c" />
    <polygon points="6.4,2.1 6.9,3.6 8.5,3.6 7.2,4.5 7.7,6.0 6.4,5.1 5.1,6.0 5.6,4.5 4.3,3.6 5.9,3.6" fill="#facc15" />
    <path d="M5.0,11.1 A2.4,2.4 0 1,0 8.3,7.7 L7.7,8.3 A1.6,1.6 0 1,1 5.5,10.6 Z" fill="#facc15" />
    <path d="M4.2,8.5 L5.2,7.5 L8.1,10.4 L7.4,11.1 Z" fill="#facc15" />
    <path d="M3.7,9.0 L4.7,8.0 L5.4,8.7 L4.4,9.7 Z" fill="#facc15" />
  `,
  germany: `
    <rect width="28" height="18" fill="#b91c1c" />
    <rect x="8.8" y="0" width="4.8" height="18" fill="#0f172a" />
    <rect x="0" y="6.6" width="28" height="4.8" fill="#0f172a" />
    <rect x="9.4" y="0" width="3.6" height="18" fill="#f8fafc" />
    <rect x="0" y="7.2" width="28" height="3.6" fill="#f8fafc" />
    <rect x="10.2" y="0" width="2.0" height="18" fill="#0f172a" />
    <rect x="0" y="8.0" width="28" height="2.0" fill="#0f172a" />
    <circle cx="11.2" cy="9" r="5.1" fill="#0f172a" />
    <circle cx="11.2" cy="9" r="4.5" fill="#f8fafc" />
    <circle cx="11.2" cy="9" r="3.9" fill="none" stroke="#0f172a" stroke-width="0.4" />
    <path d="M9.6,5.8 L12.8,5.8 Q12.05,7.2 12.05,8.15 Q13.0,8.15 14.4,7.4 L14.4,10.6 Q13.0,9.85 12.05,9.85 Q12.05,10.8 12.8,12.2 L9.6,12.2 Q10.35,10.8 10.35,9.85 Q9.4,9.85 8.0,10.6 L8.0,7.4 Q9.4,8.15 10.35,8.15 Q10.35,7.2 9.6,5.8 Z" fill="#0f172a" />
    <path d="M10.0,6.25 L12.4,6.25 Q11.8,7.5 11.8,8.4 Q12.7,8.4 13.95,7.8 L13.95,10.2 Q12.7,9.6 11.8,9.6 Q11.8,10.5 12.4,11.75 L10.0,11.75 Q10.6,10.5 10.6,9.6 Q9.7,9.6 8.45,10.2 L8.45,7.8 Q9.7,8.4 10.6,8.4 Q10.6,7.5 10.0,6.25 Z" fill="none" stroke="#f8fafc" stroke-width="0.35" />
  `,
  poland: `
    <rect width="28" height="9" fill="#f8fafc" />
    <rect y="9" width="28" height="9" fill="#dc2626" />
  `,
  sweden: `
    <rect width="28" height="18" fill="#006aa7" />
    <rect x="8" width="3.6" height="18" fill="#fecc00" />
    <rect y="7.2" width="28" height="3.6" fill="#fecc00" />
  `,
  usa: `
    <rect width="28" height="18" fill="#b91c1c" />
    <rect y="2.6" width="28" height="1.35" fill="#f8fafc" />
    <rect y="5.3" width="28" height="1.35" fill="#f8fafc" />
    <rect y="8.0" width="28" height="1.35" fill="#f8fafc" />
    <rect y="10.7" width="28" height="1.35" fill="#f8fafc" />
    <rect y="13.4" width="28" height="1.35" fill="#f8fafc" />
    <rect y="16.1" width="28" height="1.35" fill="#f8fafc" />
    <rect width="12.6" height="9.6" fill="#1e3a8a" />
    <g fill="#f8fafc">
      <circle cx="2.5" cy="2.1" r="0.6" /><circle cx="5.2" cy="2.1" r="0.6" /><circle cx="7.9" cy="2.1" r="0.6" /><circle cx="10.5" cy="2.1" r="0.6" />
      <circle cx="3.8" cy="4.0" r="0.6" /><circle cx="6.5" cy="4.0" r="0.6" /><circle cx="9.2" cy="4.0" r="0.6" />
      <circle cx="2.5" cy="5.9" r="0.6" /><circle cx="5.2" cy="5.9" r="0.6" /><circle cx="7.9" cy="5.9" r="0.6" /><circle cx="10.5" cy="5.9" r="0.6" />
      <circle cx="3.8" cy="7.8" r="0.6" /><circle cx="6.5" cy="7.8" r="0.6" /><circle cx="9.2" cy="7.8" r="0.6" />
    </g>
  `,
  uk: `
    <rect width="28" height="18" fill="#012169" />
    <path d="M0,0 L28,18 M28,0 L0,18" stroke="#f8fafc" stroke-width="3.2" />
    <path d="M0,0 L28,18 M28,0 L0,18" stroke="#c8102e" stroke-width="1.5" />
    <path d="M14,0 V18 M0,9 H28" stroke="#f8fafc" stroke-width="4.6" />
    <path d="M14,0 V18 M0,9 H28" stroke="#c8102e" stroke-width="2.6" />
  `,
  france: `
    <rect width="9.35" height="18" fill="#0055a4" />
    <rect x="9.35" width="9.35" height="18" fill="#f8fafc" />
    <rect x="18.7" width="9.3" height="18" fill="#ef4135" />
  `,
  czech: `
    <rect width="28" height="9" fill="#f8fafc" />
    <rect y="9" width="28" height="9" fill="#d7141a" />
    <polygon points="0,0 13,9 0,18" fill="#11457e" />
  `,
  italy: `
    <rect width="9.35" height="18" fill="#009246" />
    <rect x="9.35" width="9.35" height="18" fill="#f8fafc" />
    <rect x="18.7" width="9.3" height="18" fill="#ce2b37" />
  `,
  japan: `
    <rect width="28" height="18" fill="#f8fafc" />
    <circle cx="14" cy="9" r="4.8" fill="#bc002d" />
  `,
  china: `
    <rect width="28" height="18" fill="#de2910" />
    <polygon points="5.4,2.4 6.1,4.5 8.3,4.5 6.5,5.8 7.2,7.9 5.4,6.6 3.6,7.9 4.3,5.8 2.5,4.5 4.7,4.5" fill="#ffde00" />
    <g fill="#ffde00">
      <circle cx="10.2" cy="2.5" r="0.85" />
      <circle cx="11.6" cy="4.4" r="0.85" />
      <circle cx="11.4" cy="6.8" r="0.85" />
      <circle cx="9.8" cy="8.5" r="0.85" />
    </g>
  `,
};

function resolveNationCode(item) {
  if (item?.nationCode) return String(item.nationCode).trim().toLowerCase();
  const n = String(item?.nation || '').trim().toLowerCase();
  if (n.includes('sovjet') || n.includes('ussr')) return 'ussr';
  if (n.includes('tysk') || n.includes('german')) return 'germany';
  if (n.includes('polen') || n.includes('poland')) return 'poland';
  if (n.includes('sverige') || n.includes('swed')) return 'sweden';
  if (n.includes('usa')) return 'usa';
  if (n.includes('storbrit') || n.includes('uk') || n.includes('brit')) return 'uk';
  if (n.includes('frank') || n.includes('franc')) return 'france';
  if (n.includes('tjeck') || n.includes('czech')) return 'czech';
  if (n.includes('ital')) return 'italy';
  if (n.includes('japan')) return 'japan';
  if (n.includes('kina') || n.includes('china')) return 'china';
  return '';
}

function renderNationFlag(nationCode) {
  const code = String(nationCode || '').trim().toLowerCase();
  const inner = NATION_SVG_MAP[code] || `
    <rect width="28" height="18" fill="#1e293b" />
    <path d="M9,12 L14,6 L19,12" fill="none" stroke="#94a3b8" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
  `;
  return `<svg class="wot-flag" viewBox="0 0 28 18" aria-hidden="true">${inner}</svg>`;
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
    const hay = `${item.name} ${item.nation} ${item.classLabel} ${item.tankClass} ${hl} ${item.playstyle} ${item.whyGood} ${item.equipHint || ''} ${item.watchOut}`.toLowerCase();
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
    const nationFlag = renderNationFlag(resolveNationCode(item));

    return `
      <article class="wot-tech-card${item.freeBranchPick ? ' is-free-pick' : ''}">
        <div class="wot-tech-head">
          <div>
            <h3>${nationFlag} ${esc(item.name)}</h3>
            <div class="wot-tech-nation">${esc(item.nation)} · ${esc(item.classLabel || item.tankClass || '')}</div>
          </div>
          ${item.difficulty ? `<span class="badge ${esc(item.diffColor || 'cyan')}">${esc(item.difficulty)}</span>` : ''}
        </div>

        <div class="wot-tech-badges">
          ${item.freeBranchPick ? `<span class="badge amber">⭐ Bäst för Gratis-grenen</span>` : ''}
          ${item.swedish ? `<span class="badge cyan">${renderNationFlag('sweden')} Sverige</span>` : ''}
        </div>

        <div class="wot-tech-box">
          ${highlights ? `<div><strong>Höjdpunkter:</strong> ${esc(highlights)}</div>` : ''}
          ${item.playstyle ? `<div><strong>Spelstil:</strong> ${esc(item.playstyle)}</div>` : ''}
          ${item.whyGood ? `<div><strong>Varför bra:</strong> ${esc(item.whyGood)}</div>` : ''}
          ${item.equipHint ? `<div><strong>70–80 % Utrustning:</strong> ${esc(item.equipHint)}</div>` : ''}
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

  // Spawn toggle (synced across main page & fullscreen modal)
  document.querySelectorAll('[data-spawn]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.spawn = btn.dataset.spawn || 'both';
      state.selectedZoneIdx = null;
      document.querySelectorAll('[data-spawn]').forEach(b => {
        b.classList.toggle('active', b.dataset.spawn === state.spawn);
      });
      renderActiveMap();
    });
  });

  // Tank class selector (synced across main page & fullscreen modal)
  document.querySelectorAll('[data-class]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.tankClass = btn.dataset.class || 'all';
      state.selectedZoneIdx = null;
      document.querySelectorAll('[data-class]').forEach(b => {
        b.classList.toggle('active', b.dataset.class === state.tankClass);
      });
      renderActiveMap();
    });
  });

  const mapModal = document.getElementById('mapModal');
  function openMapModal() {
    if (!mapModal) return;
    mapModal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    const map = getSelectedMap();
    renderZoneReadout(map);
    renderMapModal(map);
  }
  function closeMapModal() {
    if (!mapModal || mapModal.classList.contains('hidden')) return;
    mapModal.classList.add('hidden');
    document.body.style.overflow = '';
  }

  const expandMapBtn = document.getElementById('expandMapBtn');
  if (expandMapBtn) expandMapBtn.addEventListener('click', openMapModal);

  const closeMapModalBtn = document.getElementById('closeMapModalBtn');
  if (closeMapModalBtn) closeMapModalBtn.addEventListener('click', closeMapModal);

  if (mapModal) {
    mapModal.addEventListener('click', e => {
      if (e.target === mapModal) closeMapModal();
    });
  }

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      closeMapModal();
      return;
    }
    if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const tag = (document.activeElement?.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (state.mode === 'battle') {
        e.preventDefault();
        if (mapModal && !mapModal.classList.contains('hidden')) {
          closeMapModal();
        } else {
          openMapModal();
        }
      }
    }
  });

  function selectZoneIndex(idx, scrollIfHidden = false) {
    if (Number.isNaN(idx)) return;
    state.selectedZoneIdx = idx;
    const map = getSelectedMap();
    renderZoneReadout(map);
    renderMinimap(map);
    syncSelectedGridChips();
    if (scrollIfHidden && minimapSvg) {
      const rect = minimapSvg.getBoundingClientRect();
      if (rect.top < 0 || rect.bottom > window.innerHeight) {
        minimapSvg.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }

  // SVG minimap zone click (pin = select, empty map background = maximize!)
  const minimapSvg = document.getElementById('minimapSvg');
  if (minimapSvg) {
    const handleZoneSelect = target => {
      const group = target.closest('.wot-zone-group');
      if (!group) return false;
      selectZoneIndex(Number(group.dataset.zoneIdx), false);
      return true;
    };

    minimapSvg.addEventListener('click', e => {
      if (!handleZoneSelect(e.target)) {
        openMapModal();
      }
    });
    minimapSvg.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleZoneSelect(e.target);
      }
    });
  }

  // Modal minimap & pin list clicks
  const modalMinimapSvg = document.getElementById('modalMinimapSvg');
  if (modalMinimapSvg) {
    modalMinimapSvg.addEventListener('click', e => {
      const group = e.target.closest('.wot-zone-group');
      if (!group) return;
      selectZoneIndex(Number(group.dataset.zoneIdx), false);
    });
  }

  const modalPinList = document.getElementById('modalPinList');
  if (modalPinList) {
    modalPinList.addEventListener('click', e => {
      const btn = e.target.closest('[data-modal-zone]');
      if (!btn) return;
      selectZoneIndex(Number(btn.dataset.modalZone), false);
    });
  }

  // Clicking a grid chip inside right-hand briefing cards highlights that zone on minimap
  const classCardsEl = document.getElementById('mapClassCards');
  if (classCardsEl) {
    classCardsEl.addEventListener('click', e => {
      const chip = e.target.closest('[data-focus-zone]');
      if (!chip) return;
      selectZoneIndex(Number(chip.dataset.focusZone), true);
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
