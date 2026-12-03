const STORAGE_KEY = 'gaming_karnehall_sc_checks_v1';
const FALLBACK_BASE = 'https://gaming.karnehall.com/star-citizen/';

function getShareUrl(hash = '') {
  if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
    const cleanPath = window.location.pathname.replace(/index\.html$/, '');
    return `${window.location.origin}${cleanPath}${hash}`;
  }
  return `${FALLBACK_BASE}${hash}`;
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function loadChecks() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveChecks(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {}
}

function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

function wireCheckboxes(root = document) {
  const saved = loadChecks();
  root.querySelectorAll('tr[data-check-id]').forEach(row => {
    const id = row.getAttribute('data-check-id');
    const cb = row.querySelector('input.track-cb');
    if (!cb) return;
    cb.checked = Boolean(saved[id]);
    row.classList.toggle('is-done', cb.checked);
    cb.addEventListener('change', () => {
      const state = loadChecks();
      state[id] = cb.checked;
      saveChecks(state);
      row.classList.toggle('is-done', cb.checked);
    });
  });
}

function renderShipDetail(ship) {
  const container = document.getElementById('shipContent');
  const weaponsHtml = ship.weaponOptions && ship.weaponOptions.length
    ? `<div class="weapon-grid">
        ${ship.weaponOptions.map(w => `
          <div class="weapon-card ${w.recommended ? 'recommended' : ''}">
            <span class="badge ${w.recommended ? 'cyan' : 'amber'}">${esc(w.label)}</span>
            <h4>${esc(w.title)}</h4>
            <ul>
              <li><strong>Vapenset:</strong> <code>${esc(w.loadout)}</code></li>
              <li><strong>Hastighet &amp; RPM:</strong> <code>${esc(w.velocity)}</code> · <strong>${esc(w.rpm)}</strong></li>
              <li>${esc(w.notes)}</li>
            </ul>
          </div>
        `).join('')}
      </div>`
    : '';

  const rowsHtml = (ship.components || []).map(c => `
    <tr data-check-id="${esc(c.id)}">
      <td><input type="checkbox" class="track-cb" /></td>
      <td><span class="item-name">${esc(c.slot)}</span><span class="sub">${esc(c.size)}</span></td>
      <td>${esc(c.shop)}</td>
      <td><strong>${esc(c.bis)}</strong></td>
      <td>${esc(c.note)}</td>
    </tr>
  `).join('');

  container.innerHTML = `
    <div class="card">
      <div class="quest-card-top" style="margin-bottom:8px;">
        <h3>${esc(ship.name)} — <span style="color:var(--text-dim); font-weight:400;">${esc(ship.role)}</span></h3>
        <span class="badge cyan">${esc(ship.badge)}</span>
      </div>
      <p>${esc(ship.summary)}</p>
      <div class="quest-meta">
        <div><strong>Hardpoints:</strong> ${esc(ship.hardpoints)}</div>
        <div><strong>Komponentplatser:</strong> ${esc(ship.slots)}</div>
      </div>
      ${ship.cockpitTip ? `<div class="callout green" style="margin-bottom:0;"><strong>Tips i fält:</strong> ${esc(ship.cockpitTip)}</div>` : ''}
    </div>
    ${weaponsHtml}
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th style="width:42px;">Klar</th>
            <th>Plats</th>
            <th>Steg 1: Köp i butik</th>
            <th>Steg 2: Slutmål (Loot / BiS)</th>
            <th>Anteckning</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;
  wireCheckboxes(container);
}

function initShips(data) {
  const ships = data.ships || [];
  document.getElementById('statShips').textContent = `${ships.length} skepp i databasen`;
  const tabsEl = document.getElementById('shipTabs');
  tabsEl.innerHTML = ships.map((s, idx) => `
    <button type="button" class="ship-tab ${idx === 0 ? 'active' : ''}" data-ship-id="${esc(s.id)}">${esc(s.name)}</button>
  `).join('');

  if (ships.length) renderShipDetail(ships[0]);

  tabsEl.querySelectorAll('.ship-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      tabsEl.querySelectorAll('.ship-tab').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const ship = ships.find(s => s.id === btn.getAttribute('data-ship-id'));
      if (ship) renderShipDetail(ship);
    });
  });
}

function initSalvage(data) {
  const items = data.items || [];
  const lootOnlyCount = items.filter(i => i.lootOnly).length;
  document.getElementById('statSalvage').textContent = `${items.length} st (${lootOnlyCount} loot-only)`;

  const tbody = document.getElementById('salvageBody');
  tbody.innerHTML = items.map(item => {
    const tags = [
      item.category,
      item.size.toLowerCase(),
      item.lootOnly ? 'lootonly' : 'shop',
      item.fitsCorsair ? 'corsair' : ''
    ].join(' ');

    const badges = [
      item.fitsCorsair ? '<span class="badge green">CORSAIR</span>' : '',
      item.lootOnly ? '<span class="badge amber">LOOT-ONLY</span>' : '<span class="badge cyan">BUTIK / GRATIS</span>',
      item.priority === 'S' ? '<span class="badge purple">S-TIER</span>' : ''
    ].filter(Boolean).join(' ');

    return `
      <tr data-tags="${esc(tags)}">
        <td><span class="item-name">${esc(item.name)}</span></td>
        <td>${esc(item.type)} · <code>${esc(item.size)}</code></td>
        <td>${esc(item.grade)}</td>
        <td>${badges}</td>
        <td>${esc(item.why)}</td>
      </tr>
    `;
  }).join('');

  const searchInput = document.getElementById('salvageSearch');
  const filterBtns = document.querySelectorAll('.filter-btn');
  const rows = tbody.querySelectorAll('tr');
  let activeFilter = 'all';

  function applyFilter() {
    const q = (searchInput.value || '').trim().toLowerCase();
    rows.forEach(row => {
      const tags = (row.getAttribute('data-tags') || '').toLowerCase();
      const text = row.innerText.toLowerCase();
      const tagList = tags.split(/[\s/]+/);
      const matchTag = activeFilter === 'all' || tagList.includes(activeFilter);
      const matchText = !q || text.includes(q);
      row.classList.toggle('hidden', !(matchTag && matchText));
    });
  }

  searchInput.addEventListener('input', applyFilter);
  filterBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      filterBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activeFilter = btn.getAttribute('data-filter');
      applyFilter();
    });
  });
}

function initBlueprints(data) {
  const ev = data.featuredEvent;
  const vanduulEl = document.getElementById('vanduulContent');
  if (ev) {
    const stepsHtml = (ev.howToStart || []).map(s => `<li>${esc(s)}</li>`).join('');
    const rowsHtml = (ev.tiers || []).map(t => `
      <tr data-check-id="${esc(t.id)}">
        <td><input type="checkbox" class="track-cb" /></td>
        <td>${esc(t.rank)}</td>
        <td><span class="item-name">${esc(t.mission)}</span><span class="sub">Flik: ${esc(t.tab)}</span></td>
        <td>${esc(t.payout)}</td>
        <td><strong>${esc(t.reward)}</strong></td>
        <td><span class="badge ${esc(t.diffColor || 'cyan')}">${esc(t.difficulty)}</span></td>
      </tr>
    `).join('');

    vanduulEl.innerHTML = `
      <div class="callout amber">
        <strong>${esc(ev.status)}</strong> — ${esc(ev.where)}<br />
        <strong>Flik i mobiGlas:</strong> ${esc(ev.tabs)}<br />
        <strong>Uppdragsgivare:</strong> <code>${esc(ev.giver)}</code>
      </div>
      <div class="card">
        <h3>Steg-för-steg för att komma igång i Nyx</h3>
        <ol class="steps">${stepsHtml}</ol>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th style="width:42px;">Klar</th>
              <th>InterSec-rank</th>
              <th>Uppdrag</th>
              <th>Betalning</th>
              <th>Blueprint / Belöning</th>
              <th>Svårighet</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;
    wireCheckboxes(vanduulEl);
  }

  const factionsGrid = document.getElementById('factionsGrid');
  factionsGrid.innerHTML = (data.factions || []).map(f => `
    <div class="quest-card">
      <div class="quest-card-top">
        <h3>${esc(f.name)}</h3>
        <span class="badge ${esc(f.tagColor || 'cyan')}">${esc(f.tag)}</span>
      </div>
      <div class="quest-meta">
        <div><strong>Var:</strong> ${esc(f.where)}</div>
        <div><strong>Flik:</strong> <code>${esc(f.tabs)}</code></div>
        <div><strong>Uppdrag:</strong> ${esc(f.missions)}</div>
      </div>
      <p style="font-size:13.5px; margin:0;"><strong>Blueprints / Resultat:</strong> ${esc(f.rewards)}</p>
      ${f.warning ? `<p style="font-size:12.5px; color:var(--amber); margin:0;">⚠️ ${esc(f.warning)}</p>` : ''}
    </div>
  `).join('');

  initBlueprintTracker(data.blueprintItems || []);
}

function initBlueprintTracker(items) {
  const tbody = document.getElementById('bpTrackerBody');
  const searchEl = document.getElementById('bpSearch');
  const sortEl = document.getElementById('bpSort');
  const statusBtns = document.querySelectorAll('.bp-filter-btn');
  const factionBtns = document.querySelectorAll('.bp-faction-btn');
  const progressText = document.getElementById('bpProgressText');
  const progressFill = document.getElementById('bpProgressFill');
  if (!tbody) return;

  let statusFilter = 'all';
  let factionFilter = 'all';

  function updateProgress(saved) {
    const total = items.length;
    const done = items.filter(i => Boolean(saved[i.id])).length;
    const pct = total ? Math.round((done / total) * 100) : 0;
    progressText.textContent = `Upplåsta: ${done} / ${total} (${pct} %)`;
    progressFill.style.width = `${pct}%`;
  }

  function render() {
    const saved = loadChecks();
    updateProgress(saved);

    const q = (searchEl.value || '').trim().toLowerCase();
    const sortBy = sortEl.value;

    const filtered = items.filter(item => {
      const isDone = Boolean(saved[item.id]);
      if (statusFilter === 'done' && !isDone) return false;
      if (statusFilter === 'todo' && isDone) return false;
      if (factionFilter !== 'all' && item.faction !== factionFilter) return false;
      if (q) {
        const hay = `${item.name} ${item.category} ${item.worthTag || ''} ${item.faction} ${item.system} ${item.source} ${item.note}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      const aDone = Boolean(saved[a.id]) ? 1 : 0;
      const bDone = Boolean(saved[b.id]) ? 1 : 0;
      if (sortBy === 'unlocked-last') {
        if (aDone !== bDone) return aDone - bDone;
        return a.faction.localeCompare(b.faction, 'sv');
      }
      if (sortBy === 'unlocked-first') {
        if (aDone !== bDone) return bDone - aDone;
        return a.name.localeCompare(b.name, 'sv');
      }
      if (sortBy === 'faction') {
        const cmp = a.faction.localeCompare(b.faction, 'sv');
        return cmp !== 0 ? cmp : a.name.localeCompare(b.name, 'sv');
      }
      return a.name.localeCompare(b.name, 'sv');
    });

    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--text-dim); padding:18px;">Inga blueprints matchar ditt filter just nu.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered.map(item => {
      const checked = Boolean(saved[item.id]);
      const worthBadge = item.worthTag
        ? `<div style="margin-top:5px;"><span class="badge ${esc(item.worthColor || 'cyan')}">${esc(item.worthTag)}</span></div>`
        : '';
      return `
        <tr data-bp-id="${esc(item.id)}" class="${checked ? 'is-done' : ''}">
          <td><input type="checkbox" class="track-cb" ${checked ? 'checked' : ''} /></td>
          <td><span class="item-name">${esc(item.name)}</span><span class="sub">${esc(item.note)}</span></td>
          <td><span class="badge cyan">${esc(item.category)}</span>${worthBadge}</td>
          <td><strong>${esc(item.faction)}</strong><span class="sub">${esc(item.system)}</span></td>
          <td>${esc(item.source)}</td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('tr[data-bp-id]').forEach(row => {
      const id = row.getAttribute('data-bp-id');
      const cb = row.querySelector('input.track-cb');
      if (!cb) return;
      cb.addEventListener('change', () => {
        const state = loadChecks();
        state[id] = cb.checked;
        saveChecks(state);
        render();
      });
    });
  }

  searchEl.addEventListener('input', render);
  sortEl.addEventListener('change', render);
  statusBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      statusBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      statusFilter = btn.getAttribute('data-bp-status');
      render();
    });
  });
  factionBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      factionBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      factionFilter = btn.getAttribute('data-bp-faction');
      render();
    });
  });

  window.__rerenderBpTracker = render;
  render();
}

function initGuides(data) {
  document.getElementById('softDeathGrid').innerHTML = `
    <div class="card">
      <h3>1. Så funkar loot i 4.10.3 (Glöm Soft Death)</h3>
      <ul class="clean-list">${(data.softDeathSteps || []).map(s => `<li>${esc(s)}</li>`).join('')}</ul>
    </div>
    <div class="card">
      <h3>2. Plundra övergivna skepp, vrak &amp; FPS i fält</h3>
      <ol class="steps">${(data.extractSteps || []).map(s => `<li>${esc(s)}</li>`).join('')}</ol>
    </div>
  `;

  const lootBoxEl = document.getElementById('lootBoxContent');
  if (lootBoxEl && data.lootBoxGuide) {
    const lb = data.lootBoxGuide;
    lootBoxEl.innerHTML = `
      <div class="callout amber">
        <strong>Varför man lätt missar den:</strong> ${esc(lb.whyMissed)}
      </div>
      <div class="quest-grid">
        <div class="card">
          <div class="quest-card-top" style="margin-bottom:8px;">
            <h3>1. Var du köper den</h3>
            <span class="badge green">${esc(lb.price)}</span>
          </div>
          <ul class="clean-list">${(lb.whereToBuy || []).map(s => `<li>${esc(s)}</li>`).join('')}</ul>
        </div>
        <div class="card">
          <h3>2. Hämta ut &amp; använd för FPS-loot</h3>
          <ol class="steps">${(lb.howToUseSteps || []).map(s => `<li>${esc(s)}</li>`).join('')}</ol>
        </div>
      </div>
    `;
  }

  const worth = data.craftingWorthIt;
  const worthHtml = worth ? `
    <div class="card">
      <div class="quest-card-top" style="margin-bottom:8px;">
        <h3>${esc(worth.title)}</h3>
        <span class="badge green">70–80 % = Sweet Spot</span>
      </div>
      <p style="color:var(--text-dim);">${esc(worth.summary)}</p>
      <div class="table-wrap" style="margin-top:12px;">
        <table>
          <thead>
            <tr>
              <th>Vad?</th>
              <th style="width:185px;">Värt det?</th>
              <th>Varför</th>
            </tr>
          </thead>
          <tbody>
            ${(worth.rows || []).map(r => `
              <tr>
                <td><span class="item-name">${esc(r.category)}</span></td>
                <td><span class="badge ${esc(r.verdictColor || 'cyan')}">${esc(r.verdict)}</span></td>
                <td>${esc(r.why)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  ` : '';

  document.getElementById('craftingContent').innerHTML = `
    ${worthHtml}
    <div class="quest-grid">
      <div class="card">
        <h3>1. Kom igång med Item Fabricator</h3>
        <ol class="steps">${(data.craftingSetupSteps || []).map(s => `<li>${esc(s)}</li>`).join('')}</ol>
      </div>
      <div class="card">
        <h3>2. Kvalitet, Dismantling &amp; Blueprint-pooler</h3>
        <ul class="clean-list">${(data.craftingTips || []).map(s => `<li>${esc(s)}</li>`).join('')}</ul>
      </div>
    </div>
    <div class="card" style="margin-top:14px;">
      <h3>Användbara externa verktyg</h3>
      <div class="ext-links" style="margin-top:8px;">
        ${(data.externalTools || []).map(t => `<a href="${esc(t.url)}" target="_blank" rel="noopener">🔗 ${esc(t.name)}</a>`).join('')}
      </div>
    </div>
  `;

  const p50El = document.getElementById('patch50Content');
  if (p50El && data.patch50Prep) {
    const p50 = data.patch50Prep;
    p50El.innerHTML = `
      <div class="callout purple" style="border-left-color:var(--purple); background:var(--purple-soft);">
        <strong>${esc(p50.status)}</strong> — ${esc(p50.summary)}
      </div>
      <div class="card">
        <h3>Vad som ändras i 5.0 (Pansar, Deflection &amp; Sköldar)</h3>
        <ul class="clean-list">${(p50.changes || []).map(c => `<li>${esc(c)}</li>`).join('')}</ul>
      </div>
      <div class="card">
        <h3>Vapen-status inför Alpha 5.0 (för Drake Corsair)</h3>
        <div class="table-wrap" style="margin-top:10px;">
          <table>
            <thead>
              <tr>
                <th>Vapentyp / Loadout</th>
                <th style="width:195px;">5.0-status</th>
                <th>Varför</th>
              </tr>
            </thead>
            <tbody>
              ${(p50.weaponVerdicts || []).map(w => `
                <tr>
                  <td><span class="item-name">${esc(w.weapon)}</span></td>
                  <td><span class="badge ${esc(w.statusColor || 'cyan')}">${esc(w.status)}</span></td>
                  <td>${esc(w.why)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  document.getElementById('shortcutsBody').innerHTML = (data.shortcuts || []).map(s => `
    <tr>
      <td><span class="badge cyan">${esc(s.category)}</span></td>
      <td><code>${esc(s.key)}</code></td>
      <td>${esc(s.desc)}</td>
    </tr>
  `).join('');
}

function initCopyButtons() {
  document.querySelectorAll('.copy-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const hash = btn.getAttribute('data-hash') || '';
      const url = getShareUrl(hash);
      try {
        await navigator.clipboard.writeText(url);
        showToast(`Kopierade ${url} — bara att klistra in i Discord!`);
      } catch {
        prompt('Kopiera länken till Discord:', url);
      }
    });
  });

  document.querySelectorAll('.copy-code-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const text = btn.getAttribute('data-copy-text') || '';
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
        showToast(`Kopierade referral-koden ${text}!`);
      } catch {
        prompt('Kopiera Star Citizen referral-koden:', text);
      }
    });
  });

  document.getElementById('resetProgressBtn').addEventListener('click', () => {
    if (!confirm('Vill du återställa alla dina avbockningar?')) return;
    localStorage.removeItem(STORAGE_KEY);
    document.querySelectorAll('tr[data-check-id]').forEach(row => {
      const cb = row.querySelector('input.track-cb');
      if (cb) cb.checked = false;
      row.classList.remove('is-done');
    });
    if (window.__rerenderBpTracker) window.__rerenderBpTracker();
    showToast('Avbockningar återställda.');
  });
}

async function boot() {
  initCopyButtons();
  try {
    const [ships, salvage, blueprints, guides] = await Promise.all([
      fetch('../data/ships.json').then(r => { if (!r.ok) throw new Error('ships.json'); return r.json(); }),
      fetch('../data/salvage.json').then(r => { if (!r.ok) throw new Error('salvage.json'); return r.json(); }),
      fetch('../data/blueprints.json').then(r => { if (!r.ok) throw new Error('blueprints.json'); return r.json(); }),
      fetch('../data/guides.json').then(r => { if (!r.ok) throw new Error('guides.json'); return r.json(); })
    ]);

    const latestUpdated = [ships.updated, salvage.updated, blueprints.updated, guides.updated]
      .filter(Boolean)
      .sort()
      .pop();
    if (ships.patch && latestUpdated) {
      document.getElementById('patchMeta').textContent = `${ships.patch} · Uppdaterad ${latestUpdated}`;
    }

    initShips(ships);
    initSalvage(salvage);
    initBlueprints(blueprints);
    initGuides(guides);
  } catch (err) {
    const box = document.getElementById('loadError');
    box.classList.remove('hidden');
    box.innerHTML = `
      <strong>Kunde inte läsa JSON-filerna (${esc(err.message)}).</strong><br />
      Om du öppnade <code>index.html</code> direkt via dubbelklick (<code>file://</code>) blockerar webbläsaren JSON-laddning av säkerhetsskäl.
      Öppna sidan via <strong>https://gaming.karnehall.com/star-citizen/</strong> eller via en lokal webbserver.
    `;
  }
}

boot();
