(() => {
  'use strict';

  document.documentElement.classList.add('js-enabled');

  /* Mobile navigation toggle */
  const navToggle = document.querySelector('.nav-toggle');
  const globalNav = document.querySelector('.global-nav');
  const navLabel = navToggle ? navToggle.querySelector('.nav-toggle-label') : null;

  if (navToggle && globalNav) {
    const setNavOpen = (open) => {
      globalNav.classList.toggle('is-open', open);
      navToggle.setAttribute('aria-expanded', String(open));
      navToggle.setAttribute('aria-label', open ? 'メニューを閉じる' : 'メニューを開く');
      if (navLabel) {
        navLabel.textContent = open ? '閉じる' : 'メニュー';
      }
    };

    navToggle.addEventListener('click', () => {
      const isOpen = navToggle.getAttribute('aria-expanded') === 'true';
      setNavOpen(!isOpen);
    });

    globalNav.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        if (navToggle.getAttribute('aria-expanded') === 'true') {
          setNavOpen(false);
        }
      });
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && navToggle.getAttribute('aria-expanded') === 'true') {
        setNavOpen(false);
        navToggle.focus();
      }
    });

    const desktopMedia = window.matchMedia('(min-width: 769px)');
    const handleViewportChange = (event) => {
      if (event.matches) {
        setNavOpen(false);
      }
    };
    if (typeof desktopMedia.addEventListener === 'function') {
      desktopMedia.addEventListener('change', handleViewportChange);
    }
  }

  /* Category filtering for News & Business items */
  const filterGroups = document.querySelectorAll('[data-filter-group]');

  filterGroups.forEach((group) => {
    const targetId = group.dataset.filterGroup;
    const target = document.getElementById(targetId);
    if (!target) return;

    const buttons = Array.from(group.querySelectorAll('.filter-btn'));
    const items = Array.from(target.querySelectorAll('[data-category]'));
    const statusEl = document.getElementById(`${targetId}-status`);

    const applyFilter = (selectedFilter, label) => {
      let visibleCount = 0;

      items.forEach((item) => {
        const match = selectedFilter === 'all' || item.dataset.category === selectedFilter;
        item.hidden = !match;
        if (match) visibleCount += 1;
      });

      buttons.forEach((button) => {
        const isSelected = button.dataset.filter === selectedFilter;
        button.setAttribute('aria-pressed', String(isSelected));
      });

      if (statusEl) {
        statusEl.textContent = selectedFilter === 'all'
          ? `全${visibleCount}件を表示中`
          : `「${label}」${visibleCount}件を表示中`;
      }
    };

    buttons.forEach((button) => {
      button.addEventListener('click', () => {
        applyFilter(button.dataset.filter || 'all', button.textContent.trim());
      });
    });

    if (statusEl) {
      statusEl.textContent = `全${items.length}件を表示中`;
    }
  });
})();
