const STORAGE_KEY = 'gaming_karnehall_valheim_checks_v1';
const FALLBACK_BASE = 'https://gaming.karnehall.com/valheim/';

const BIOME_ACCENTS = {
  'Meadows': '#4ade80',
  'Black Forest': '#2dd4bf',
  'Swamp': '#a3e635',
  'Mountains': '#7dd3fc',
  'Plains': '#fbbf24',
  'Mistlands': '#c084fc',
  'Ashlands': '#f87171',
  'Deep North': '#93c5fd',
  'Ocean': '#38bdf8'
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
  if (!raw) return '#';
  if (raw.startsWith('#') || raw.startsWith('/') || raw.startsWith('./') || raw.startsWith('../')) {
    return raw;
  }
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
  } catch {
    return '#';
  }
  return '#';
}

function getShareUrl(hash = '') {
  if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
    const cleanPath = window.location.pathname.replace(/index\.html$/, '');
    return `${window.location.origin}${cleanPath}${hash}`;
  }
  return `${FALLBACK_BASE}${hash}`;
}

function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

async function copyText(text, successMsg) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      throw new Error('Clipboard API unavailable');
    }
    showToast(successMsg);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast(successMsg);
    } catch {
      showToast('Kunde inte kopiera automatiskt — kopiera länken manuellt.');
    }
    document.body.removeChild(ta);
  }
}

function loadChecks() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveChecks(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignorera lagringsfel i privat läge
  }
}

function wireCopyButtons() {
  document.querySelectorAll('.copy-btn[data-hash]').forEach(btn => {
    btn.addEventListener('click', () => {
      const hash = btn.getAttribute('data-hash') || '';
      const url = getShareUrl(hash);
      copyText(url, `Kopierade länk: ${url}`);
    });
  });
}

/* 1. INTERAKTIV BIOME-GUIDE */
function renderBiomeDetail(biome) {
  const container = document.getElementById('biomeContent');
  if (!container) return;

  const accent = esc(biome.accent || '#38bdf8');
  const entryList = (biome.entryChecklist || [])
    .map(item => `<li>${esc(item)}</li>`)
    .join('');

  const craftGoodHtml = (biome.craftGood || [])
    .map(g => `
      <div class="vh-gear-item">
        <strong>⭐ ${esc(g.item)}</strong>
        <span>${esc(g.why)}</span>
      </div>
    `)
    .join('');

  const skipList = (biome.skipSafe || [])
    .map(s => `<li>${esc(s)}</li>`)
    .join('');

  const weakText = (biome.enemies?.weak || []).join(' · ');
  const resistText = (biome.enemies?.resist || []).join(' · ');
  const hpText = (biome.foodMead?.hp || []).join(' · ');
  const stamText = (biome.foodMead?.stamina || []).join(' · ');
  const eitrText = (biome.foodMead?.eitr || []).join(' · ');
  const meadText = (biome.foodMead?.meads || []).join(' · ');

  const boss = biome.boss || {};

  container.innerHTML = `
    <div class="vh-biome-banner" style="--biome-accent:${accent};">
      <div class="vh-biome-banner-top">
        <h3>${esc(biome.order)}. ${esc(biome.name)} <span class="vh-biome-sv">(${esc(biome.svName)})</span></h3>
        <span class="vh-biome-pill">${esc(biome.tierTag)}</span>
      </div>
      <p style="margin:0; color:var(--text); font-size:14px;">${esc(biome.summary)}</p>
    </div>

    <div class="vh-grid-2">
      <div class="vh-panel">
        <h4>🎯 Vad som krävs innan du går in</h4>
        <ul class="vh-list">${entryList}</ul>
      </div>

      <div class="vh-panel">
        <h4>⭐ Vad som är BRA att crafta (70–80 % sweet spot)</h4>
        ${craftGoodHtml}
        <div class="vh-skip-box">
          <h5>⏭️ Vad du tryggt kan hoppa över</h5>
          <ul class="vh-list">${skipList}</ul>
        </div>
      </div>
    </div>

    <div class="vh-grid-2">
      <div class="vh-panel">
        <h4>⚔️ Fiender &amp; Skadetyper</h4>
        <div class="vh-kv-row">
          <div class="vh-kv-block">
            <span class="vh-kv-label weak">Svaga mot (Gula siffror)</span>
            <div>${esc(weakText)}</div>
          </div>
          <div class="vh-kv-block">
            <span class="vh-kv-label resist">Resistenta / Immuna (Grå siffror)</span>
            <div>${esc(resistText)}</div>
          </div>
          <div class="vh-kv-block">
            <span class="vh-kv-label">Viktigaste hoten</span>
            <div>${esc(biome.enemies?.keyThreats || '')}</div>
          </div>
        </div>
      </div>

      <div class="vh-panel">
        <h4>🍲 Rekommenderad Mat &amp; Mjöd</h4>
        <div class="vh-kv-row">
          <div class="vh-kv-block">
            <span class="vh-kv-label hp">HP-mat</span>
            <div>${esc(hpText)}</div>
          </div>
          <div class="vh-kv-block">
            <span class="vh-kv-label stam">Stamina-mat</span>
            <div>${esc(stamText)}</div>
          </div>
          <div class="vh-kv-block">
            <span class="vh-kv-label eitr">Eitr / Magi</span>
            <div>${esc(eitrText)}</div>
          </div>
          <div class="vh-kv-block">
            <span class="vh-kv-label mead">Mjöd (Meads)</span>
            <div>${esc(meadText)}</div>
          </div>
        </div>
      </div>
    </div>

    <div class="vh-boss-card">
      <div class="vh-boss-head">
        <h4>💀 Boss: ${esc(boss.name)}</h4>
        <span class="badge red">BIOME ${esc(biome.order)} BOSS</span>
      </div>
      <div class="vh-boss-grid">
        <div class="vh-boss-cell">
          <strong>Kalla fram (Summon)</strong>
          <div>${esc(boss.summon)}</div>
        </div>
        <div class="vh-boss-cell">
          <strong>Bästa skadetyp &amp; Taktik</strong>
          <div>${esc(boss.weakness)}</div>
        </div>
        <div class="vh-boss-cell">
          <strong>Drops &amp; Upplåsning</strong>
          <div><strong>Droppar:</strong> ${esc(boss.drops)}</div>
          <div style="margin-top:4px; color:var(--text-dim);">${esc(boss.unlocks)}</div>
        </div>
        <div class="vh-boss-cell">
          <strong>Forsaken Power (1.0)</strong>
          <div>${esc(boss.forsakenPower)}</div>
        </div>
      </div>
    </div>
  `;
}

function initBiomes(data) {
  const biomes = data.biomes || [];
  const tabsEl = document.getElementById('biomeTabs');
  const statEl = document.getElementById('statBiomes');
  if (statEl) statEl.textContent = `${biomes.length} biomer & ${biomes.length} bossar`;
  if (!tabsEl || !biomes.length) return;

  tabsEl.innerHTML = biomes.map((b, idx) => `
    <button
      type="button"
      class="vh-biome-tab ${idx === 0 ? 'active' : ''}"
      style="--biome-accent:${esc(b.accent || '#38bdf8')};"
      data-biome-id="${esc(b.id)}"
      role="tab"
      aria-selected="${idx === 0 ? 'true' : 'false'}"
    >
      <span class="vh-biome-dot" aria-hidden="true"></span>
      <span><span class="vh-biome-num">${esc(b.order)}.</span> ${esc(b.name)}</span>
    </button>
  `).join('');

  const params = new URLSearchParams(window.location.search);
  const requestedId = (params.get('biome') || '').toLowerCase();
  const initialBiome = biomes.find(b => b.id === requestedId) || biomes[0];

  function selectBiome(id) {
    const target = biomes.find(b => b.id === id);
    if (!target) return;
    tabsEl.querySelectorAll('.vh-biome-tab').forEach(btn => {
      const isMatch = btn.getAttribute('data-biome-id') === target.id;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-selected', isMatch ? 'true' : 'false');
    });
    renderBiomeDetail(target);
  }

  selectBiome(initialBiome.id);

  tabsEl.querySelectorAll('.vh-biome-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      selectBiome(btn.getAttribute('data-biome-id'));
    });
  });
}

/* 2. SÖKBAR DROP-FUSKLAPP */
function initDrops(dropData) {
  const items = dropData.items || [];
  const biomes = dropData.biomes || [];
  const statDrops = document.getElementById('statDrops');
  if (statDrops) statDrops.textContent = `${items.length} sökbara material & drops`;

  const filterBar = document.getElementById('dropFilterBar');
  const tbody = document.getElementById('dropsBody');
  const searchInput = document.getElementById('dropSearch');
  const countEl = document.getElementById('dropCount');
  if (!filterBar || !tbody || !searchInput) return;

  let activeBiome = 'all';

  filterBar.innerHTML = [
    `<button type="button" class="filter-btn active" data-drop-biome="all">Alla (${items.length})</button>`,
    ...biomes.map(b => {
      const n = items.filter(i => i.biome === b).length;
      return `<button type="button" class="filter-btn" data-drop-biome="${esc(b)}">${esc(b)} (${n})</button>`;
    })
  ].join('');

  function renderRows() {
    const q = (searchInput.value || '').trim().toLowerCase();
    const filtered = items.filter(item => {
      const matchBiome = activeBiome === 'all' || item.biome === activeBiome;
      if (!matchBiome) return false;
      if (!q) return true;
      const hay = `${item.name} ${item.biome} ${item.source} ${item.uses} ${item.tip}`.toLowerCase();
      return hay.includes(q);
    });

    if (countEl) {
      countEl.textContent = `Visar ${filtered.length} av ${items.length}`;
    }

    if (!filtered.length) {
      tbody.innerHTML = `
        <tr class="vh-empty-row">
          <td colspan="5">Inga träffar för "${esc(searchInput.value)}". Testa ett annat material, fiende eller byt biome-filter till Alla.</td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = filtered.map(item => {
      const accent = BIOME_ACCENTS[item.biome] || '#38bdf8';
      return `
        <tr>
          <td><span class="item-name">${esc(item.name)}</span></td>
          <td><span class="vh-biome-badge" style="--biome-accent:${esc(accent)};">${esc(item.biome)}</span></td>
          <td>${esc(item.source)}</td>
          <td>${esc(item.uses)}</td>
          <td style="color:var(--text-dim);">${esc(item.tip)}</td>
        </tr>
      `;
    }).join('');
  }

  renderRows();

  searchInput.addEventListener('input', renderRows);
  filterBar.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      filterBar.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activeBiome = btn.getAttribute('data-drop-biome') || 'all';
      renderRows();
    });
  });

  document.addEventListener('keydown', e => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = (document.activeElement?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    e.preventDefault();
    searchInput.focus();
    searchInput.select();
    searchInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
}

/* 3. MAT, MJÖD & HANDLARE */
function initFoodAndTraders(data) {
  const foodBody = document.getElementById('foodTableBody');
  if (foodBody) {
    foodBody.innerHTML = (data.foodProgression || []).map(row => `
      <tr>
        <td><span class="vh-biome-badge" style="--biome-accent:${esc(row.accent || '#38bdf8')};">${esc(row.biome)}</span></td>
        <td>${esc(row.hp)}</td>
        <td>${esc(row.stamina)}</td>
        <td>${esc(row.eitr)}</td>
        <td><strong>${esc(row.combo)}</strong></td>
      </tr>
    `).join('');
  }

  const meadsGrid = document.getElementById('meadsGrid');
  if (meadsGrid) {
    meadsGrid.innerHTML = (data.meads || []).map(m => `
      <div class="quest-card">
        <div class="quest-card-top">
          <h3>${esc(m.name)}</h3>
          <span class="badge ${esc(m.badgeColor || 'cyan')}">${esc(m.tier)}</span>
        </div>
        <div class="quest-meta">
          <div><strong>Effekt:</strong> ${esc(m.effect)}</div>
        </div>
        <p style="margin:0; font-size:13.4px; color:var(--text-dim);">${esc(m.note)}</p>
      </div>
    `).join('');
  }

  const tradersGrid = document.getElementById('tradersGrid');
  if (tradersGrid) {
    tradersGrid.innerHTML = (data.traders || []).map(t => `
      <div class="vh-trader-card" style="--biome-accent:${esc(t.accent || '#38bdf8')};">
        <div class="vh-trader-head">
          <div>
            <h4>${esc(t.name)}</h4>
            <span class="sub">${esc(t.icon)}</span>
          </div>
          <span class="vh-biome-badge" style="--biome-accent:${esc(t.accent || '#38bdf8')};">${esc(t.biome)}</span>
        </div>
        ${(t.mustBuys || []).map(b => `
          <div class="vh-gear-item">
            <strong>${esc(b.item)}</strong>
            <span>${esc(b.why)}</span>
          </div>
        `).join('')}
      </div>
    `).join('');
  }
}

/* 4. STRID & SKADETYPER */
function initCombat(data) {
  const dmgGrid = document.getElementById('damageTypesGrid');
  if (dmgGrid) {
    dmgGrid.innerHTML = (data.damageTypes || []).map(d => `
      <div class="quest-card">
        <div class="quest-card-top">
          <h3>${esc(d.type)}</h3>
          <span class="badge ${esc(d.color || 'cyan')}">SKADETYP</span>
        </div>
        <div class="quest-meta">
          <div><strong>Skiner mot:</strong> ${esc(d.shines)}</div>
          <div><strong>Vapen:</strong> ${esc(d.examples)}</div>
        </div>
        <p style="margin:0; font-size:13.4px; color:var(--text-dim);">${esc(d.tip)}</p>
      </div>
    `).join('');
  }

  const mechGrid = document.getElementById('combatMechanicsGrid');
  if (mechGrid) {
    mechGrid.innerHTML = (data.combatMechanics || []).map(m => `
      <div class="quest-card">
        <div class="quest-card-top">
          <h3>${esc(m.title)}</h3>
          <span class="badge ${esc(m.badgeColor || 'cyan')}">${esc(m.badge)}</span>
        </div>
        <ul class="vh-mech-list">
          ${(m.points || []).map(p => {
            const toneClass = p.tone ? ` vh-tone-${esc(p.tone)}` : '';
            return `<li><strong class="${toneClass.trim()}">${esc(p.lead)}</strong> ${esc(p.text)}</li>`;
          }).join('')}
        </ul>
      </div>
    `).join('');
  }
}

/* 5. PRO-TIPS & CHECKLISTA */
function initTipsAndChecklist(data) {
  const tipsGrid = document.getElementById('proTipsGrid');
  if (tipsGrid) {
    tipsGrid.innerHTML = (data.proTips || []).map(tip => `
      <div class="vh-tip-card">
        <div class="quest-card-top">
          <h4>${esc(tip.title)}</h4>
          <span class="badge ${esc(tip.color || 'cyan')}">${esc(tip.tag)}</span>
        </div>
        <p>${esc(tip.text)}</p>
      </div>
    `).join('');
  }

  const items = data.checklist || [];
  const tbody = document.getElementById('checklistBody');
  const progressText = document.getElementById('checkProgressText');
  const progressFill = document.getElementById('checkProgressFill');
  if (!tbody) return;

  function updateProgressBar() {
    const saved = loadChecks();
    const total = items.length;
    const done = items.filter(i => Boolean(saved[i.id])).length;
    const pct = total ? Math.round((done / total) * 100) : 0;
    if (progressText) progressText.textContent = `Avklarat: ${done} / ${total} (${pct} %)`;
    if (progressFill) progressFill.style.width = `${pct}%`;
  }

  function renderChecklist() {
    const saved = loadChecks();
    tbody.innerHTML = items.map(item => {
      const checked = Boolean(saved[item.id]);
      return `
        <tr data-check-id="${esc(item.id)}" class="${checked ? 'is-done' : ''}">
          <td>
            <input
              type="checkbox"
              class="track-cb"
              aria-label="${esc(item.title)}"
              ${checked ? 'checked' : ''}
            />
          </td>
          <td><span class="badge cyan">${esc(item.stage)}</span></td>
          <td><span class="item-name">${esc(item.title)}</span></td>
          <td style="color:var(--text-dim);">${esc(item.detail)}</td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('tr[data-check-id]').forEach(row => {
      const id = row.getAttribute('data-check-id');
      const cb = row.querySelector('input.track-cb');
      if (!cb) return;
      cb.addEventListener('change', () => {
        const state = loadChecks();
        state[id] = cb.checked;
        saveChecks(state);
        row.classList.toggle('is-done', cb.checked);
        updateProgressBar();
      });
    });

    updateProgressBar();
  }

  renderChecklist();

  const resetBtn = document.getElementById('resetProgressBtn');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      saveChecks({});
      renderChecklist();
      showToast('Progress-checklistan återställdes.');
    });
  }
}

async function init() {
  wireCopyButtons();

  // Använd safeUrl på eventuella externa länkar i framtiden eller back-link
  document.querySelectorAll('a[href]').forEach(a => {
    const href = a.getAttribute('href');
    const clean = safeUrl(href);
    if (clean !== href) a.setAttribute('href', clean);
  });

  try {
    const [biomesRes, dropsRes] = await Promise.all([
      fetch('../data/valheim-biomes.json'),
      fetch('../data/valheim-drops.json')
    ]);

    if (!biomesRes.ok || !dropsRes.ok) {
      throw new Error('Kunde inte läsa JSON-datafilerna.');
    }

    const [biomesData, dropsData] = await Promise.all([
      biomesRes.json(),
      dropsRes.json()
    ]);

    const patchMeta = document.getElementById('patchMeta');
    if (patchMeta && biomesData.meta?.version) {
      patchMeta.textContent = biomesData.meta.version;
    }

    initBiomes(biomesData);
    initDrops(dropsData);
    initFoodAndTraders(biomesData);
    initCombat(biomesData);
    initTipsAndChecklist(biomesData);
  } catch (err) {
    const errEl = document.getElementById('loadError');
    if (errEl) {
      errEl.textContent = `Kunde inte ladda Valheim-data (${err.message}). Om du öppnar sidan lokalt, kör den via en lokal webbserver eller publicerad på gaming.karnehall.com.`;
      errEl.classList.remove('hidden');
    }
  }
}

init();
