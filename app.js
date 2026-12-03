const FALLBACK_HUB_URL = 'https://gaming.karnehall.com/';

function getHubShareUrl() {
  if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
    const cleanPath = window.location.pathname.replace(/index\.html$/, '');
    return `${window.location.origin}${cleanPath}`;
  }
  return FALLBACK_HUB_URL;
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

function renderGames(games) {
  const grid = document.getElementById('gamesGrid');
  if (!games.length) {
    grid.innerHTML = `<div class="card" style="grid-column:1/-1; text-align:center; color:var(--text-dim);">Inga spel matchar din sökning just nu.</div>`;
    return;
  }

  grid.innerHTML = games.map(g => `
    <article class="game-card">
      <div class="game-card-head">
        <div class="game-title-row">
          <span class="game-icon" aria-hidden="true">${esc(g.icon || '🎮')}</span>
          <div>
            <h3>${esc(g.title)}</h3>
            <div class="game-sub">${esc(g.subtitle)}</div>
          </div>
        </div>
        <span class="badge ${esc(g.statusColor || 'cyan')}">${esc(g.status)}</span>
      </div>

      <p class="game-desc">${esc(g.description)}</p>

      ${g.quickLinks && g.quickLinks.length ? `
        <div class="game-quick-links">
          ${g.quickLinks.map(q => `<a href="${esc(q.href)}">${esc(q.label)}</a>`).join('')}
        </div>
      ` : ''}

      <div class="game-card-foot">
        <div style="display:flex; flex-wrap:wrap; gap:6px;">
          ${(g.tags || []).map(t => `<span class="badge purple">${esc(t)}</span>`).join('')}
        </div>
        <a class="btn-primary" href="${esc(g.href)}">Öppna wiki →</a>
      </div>
    </article>
  `).join('');
}

async function bootHub() {
  const copyBtn = document.getElementById('copyHubBtn');
  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      const url = getHubShareUrl();
      try {
        await navigator.clipboard.writeText(url);
        showToast(`Kopierade ${url} — bara att klistra in i Discord!`);
      } catch {
        prompt('Kopiera länken till Discord:', url);
      }
    });
  }

  try {
    const res = await fetch('data/games.json');
    if (!res.ok) throw new Error('games.json');
    const data = await res.json();
    const games = data.games || [];

    if (data.tagline) document.getElementById('hubTagline').textContent = data.tagline;
    document.getElementById('hubGameCount').textContent = games.length === 1
      ? '1 aktivt spel (redo för fler)'
      : `${games.length} aktiva spel`;
    document.getElementById('hubUpdated').textContent = data.updated || '—';

    renderGames(games);

    const searchEl = document.getElementById('gameSearch');
    searchEl.addEventListener('input', () => {
      const q = (searchEl.value || '').trim().toLowerCase();
      if (!q) return renderGames(games);
      const filtered = games.filter(g => {
        const hay = `${g.title} ${g.subtitle} ${g.description} ${g.status} ${(g.tags || []).join(' ')} ${(g.quickLinks || []).map(x => x.label).join(' ')}`.toLowerCase();
        return hay.includes(q);
      });
      renderGames(filtered);
    });
  } catch (err) {
    const box = document.getElementById('loadError');
    box.classList.remove('hidden');
    box.innerHTML = `
      <strong>Kunde inte läsa <code>data/games.json</code> (${esc(err.message)}).</strong><br />
      Om du öppnade <code>index.html</code> direkt via dubbelklick (<code>file://</code>) blockerar webbläsaren JSON-laddning av säkerhetsskäl.
      Öppna sidan via <strong>https://gaming.karnehall.com</strong> eller en lokal webbserver.
    `;
  }
}

bootHub();
