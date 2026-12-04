/* Gemensam minimera/maximera-funktion för alla spelsidor på gaming.karnehall.com
 * Sparar minimerade sektioner lokalt per sida i localStorage.
 */
(function () {
  'use strict';

  const pathKey = (window.location.pathname || '/')
    .replace(/index\.html$/i, '')
    .replace(/\/+$/, '') || 'root';
  const STORAGE_KEY = `gaming_karnehall_collapsed_v1:${pathKey}`;

  const CHEVRON_SVG =
    '<svg class="collapse-chevron" viewBox="0 0 16 16" aria-hidden="true">' +
    '<path d="M5.5 3.5L10.5 8L5.5 12.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />' +
    '</svg>';

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function saveState(map) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    } catch (_) {
      // Ignorera om localStorage är blockerat
    }
  }

  function initCollapsibleSections() {
    const collapsedMap = loadState();
    const sectionControllers = [];

    function applyCollapsed(el, btn, id, isCollapsed, persist) {
      el.classList.toggle('is-collapsed', isCollapsed);
      if (btn) {
        btn.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
        btn.setAttribute('title', isCollapsed ? 'Maximera sektion' : 'Minimera sektion');
        btn.setAttribute('aria-label', isCollapsed ? 'Maximera sektion' : 'Minimera sektion');
      }
      if (persist) {
        if (isCollapsed) collapsedMap[id] = true;
        else delete collapsedMap[id];
        saveState(collapsedMap);
      }
    }

    // 1. Standard wiki-sektioner: <section id="..."> med direkt .section-header
    const sections = Array.from(document.querySelectorAll('section[id]')).filter(sec =>
      Array.from(sec.children).some(ch => ch.classList && ch.classList.contains('section-header'))
    );

    sections.forEach(sec => {
      const id = sec.id;
      const header = Array.from(sec.children).find(
        ch => ch.classList && ch.classList.contains('section-header')
      );
      if (!header) return;

      const heading = header.querySelector('h2, h3');
      if (!heading) return;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'section-toggle';
      btn.innerHTML = CHEVRON_SVG;

      const titleGroup = document.createElement('div');
      titleGroup.className = 'section-title-group';
      heading.parentNode.insertBefore(titleGroup, heading);
      titleGroup.appendChild(btn);
      titleGroup.appendChild(heading);

      const badge = document.createElement('span');
      badge.className = 'section-collapsed-tag';
      badge.textContent = 'Minimerad';
      titleGroup.appendChild(badge);

      header.classList.add('is-collapsible-header');

      const controller = {
        id,
        el: sec,
        btn,
        isCollapsed: () => sec.classList.contains('is-collapsed'),
        setCollapsed: (val, persist = true) => {
          applyCollapsed(sec, btn, id, Boolean(val), persist);
          updateBulkButton();
        },
      };
      sectionControllers.push(controller);

      // Klick på pilen eller rubriken växlar läge (ignorerar kopiera-knapp m.m.)
      titleGroup.addEventListener('click', e => {
        if (e.target.closest('a, input, select')) return;
        controller.setCollapsed(!controller.isCollapsed(), true);
      });

      // Återställ sparat läge
      applyCollapsed(sec, btn, id, Boolean(collapsedMap[id]), false);
    });

    // 2. Flexibla kollapsbara boxar (t.ex. PoE 2-paneler med data-collapsible-id)
    const boxes = Array.from(document.querySelectorAll('[data-collapsible-id]'));
    boxes.forEach(box => {
      const id = box.getAttribute('data-collapsible-id');
      if (!id) return;
      const head = Array.from(box.children).find(
        ch =>
          ch.classList &&
          (ch.classList.contains('box-head') || ch.classList.contains('guide-col-head'))
      );
      if (!head) return;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'section-toggle box-collapse-btn';
      btn.innerHTML = CHEVRON_SVG;

      head.classList.add('is-collapsible-box-head');
      head.insertBefore(btn, head.firstChild);

      head.addEventListener('click', e => {
        if (e.target.closest('button:not(.box-collapse-btn), a, input, select')) return;
        const next = !box.classList.contains('is-collapsed');
        applyCollapsed(box, btn, id, next, true);
      });

      applyCollapsed(box, btn, id, Boolean(collapsedMap[id]), false);
    });

    // 3. Snabbknapp i vänstermenyn ("Minimera alla / Expandera alla")
    let bulkBtn = null;
    function updateBulkButton() {
      if (!bulkBtn || !sectionControllers.length) return;
      const anyOpen = sectionControllers.some(c => !c.isCollapsed());
      bulkBtn.textContent = anyOpen ? '▸ Minimera alla sektioner' : '▾ Expandera alla sektioner';
    }

    const sidebarFooter = document.querySelector('.sidebar-footer');
    if (sidebarFooter && sectionControllers.length > 1) {
      bulkBtn = document.createElement('button');
      bulkBtn.type = 'button';
      bulkBtn.className = 'btn-ghost btn-collapse-all';
      bulkBtn.addEventListener('click', () => {
        const anyOpen = sectionControllers.some(c => !c.isCollapsed());
        sectionControllers.forEach(c => c.setCollapsed(anyOpen, true));
      });

      const existingReset = sidebarFooter.querySelector('.btn-ghost');
      if (existingReset) {
        sidebarFooter.insertBefore(bulkBtn, existingReset);
      } else {
        sidebarFooter.appendChild(bulkBtn);
      }
      updateBulkButton();
    }

    // 4. Auto-expandera sektion när användaren klickar i vänstermenyn eller öppnar #hash-länk
    function expandByHash(rawHash) {
      const hash = String(rawHash || '').trim().toLowerCase();
      if (!hash.startsWith('#')) return;
      let targetId = hash.slice(1);
      if (targetId.startsWith('map-')) targetId = 'map-guide';

      const found = sectionControllers.find(c => c.id.toLowerCase() === targetId);
      if (found && found.isCollapsed()) {
        found.setCollapsed(false, true);
      }
    }

    document.querySelectorAll('.nav-links a[href^="#"]').forEach(link => {
      link.addEventListener('click', () => {
        expandByHash(link.getAttribute('href'));
      });
    });

    window.addEventListener('hashchange', () => expandByHash(window.location.hash));
    if (window.location.hash) {
      expandByHash(window.location.hash);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCollapsibleSections);
  } else {
    initCollapsibleSections();
  }
})();
