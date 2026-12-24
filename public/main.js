(() => {
  'use strict';

  document.documentElement.classList.add('js-enabled');

  /* メニューの開閉（狭い画面） */
  const navToggle = document.querySelector('.nav-toggle');
  const globalNav = document.querySelector('.global-nav');
  const navLabel = navToggle ? navToggle.querySelector('.nav-toggle-label') : null;

  if (navToggle && globalNav) {
    const setNavOpen = (open) => {
      globalNav.classList.toggle('is-open', open);
      navToggle.setAttribute('aria-expanded', String(open));
      navToggle.setAttribute('aria-label', open ? 'メニューを閉じる' : 'メニューを開く');
      if (navLabel) navLabel.textContent = open ? '閉じる' : 'メニュー';
    };

    navToggle.addEventListener('click', () => {
      setNavOpen(navToggle.getAttribute('aria-expanded') !== 'true');
    });

    globalNav.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => setNavOpen(false));
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && navToggle.getAttribute('aria-expanded') === 'true') {
        setNavOpen(false);
        navToggle.focus();
      }
    });

    const desktopMedia = window.matchMedia('(min-width: 1024px)');
    desktopMedia.addEventListener('change', (event) => {
      if (event.matches) setNavOpen(false);
    });
  }

  /* 見出しのレタリング: 画像が読めなければ、文字の見出しに戻す（style.css の is-lettering-failed） */
  const heroTitle = document.querySelector('.hero-title');
  if (heroTitle) {
    const probe = new Image();
    probe.addEventListener('error', () => heroTitle.classList.add('is-lettering-failed'));
    probe.src = window.devicePixelRatio > 1 ? 'hero/heading-1800.webp' : 'hero/heading-1200.webp';
  }

  /* トップのスライド */
  const INTERVAL = 8000;
  const SWIPE_MIN = 40;

  document.querySelectorAll('[data-carousel]').forEach((root) => {
    const track = root.querySelector('[data-carousel-slides]');
    const slides = Array.from(root.querySelectorAll('[data-carousel-slide]'));
    const controls = root.querySelector('[data-carousel-controls]');
    const counter = root.querySelector('[data-carousel-counter]');
    const dots = Array.from(root.querySelectorAll('[data-carousel-dot]'));
    const prevBtn = root.querySelector('[data-carousel-prev]');
    const nextBtn = root.querySelector('[data-carousel-next]');
    const toggleBtn = root.querySelector('[data-carousel-toggle]');
    if (!track || slides.length < 2) return;

    const reduceMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
    let current = 0;
    let timer = null;
    let userPaused = reduceMedia.matches; // 動きを減らす設定なら最初から止めておく
    let hovering = false;
    let focused = false;

    // JS が動くときだけ、全スライドを重ねて切り替える
    root.classList.add('is-enhanced');
    controls.hidden = false;
    slides.forEach((slide) => { slide.hidden = false; });

    const isRunning = () => !userPaused && !hovering && !focused && !document.hidden;

    const render = () => {
      slides.forEach((slide, i) => {
        const active = i === current;
        slide.classList.toggle('is-active', active);
        slide.setAttribute('aria-hidden', String(!active));
        slide.inert = !active;
      });
      dots.forEach((dot, i) => {
        if (i === current) dot.setAttribute('aria-current', 'true');
        else dot.removeAttribute('aria-current');
      });
      counter.textContent = `${current + 1} / ${slides.length}`;
    };

    const renderToggle = () => {
      root.classList.toggle('is-paused', userPaused);
      toggleBtn.setAttribute('aria-label', userPaused ? 'スライドの自動再生を開始' : 'スライドの自動再生を停止');
    };

    // 自動で動いている間は読み上げない。止まっているときと手で送ったときは読み上げる
    const renderLive = () => {
      track.setAttribute('aria-live', isRunning() ? 'off' : 'polite');
    };

    const schedule = () => {
      clearTimeout(timer);
      timer = null;
      renderLive();
      if (isRunning()) {
        timer = setTimeout(() => {
          current = (current + 1) % slides.length;
          render();
          schedule();
        }, INTERVAL);
      }
    };

    // 手で送ったら 8 秒を数え直す
    const goTo = (index) => {
      current = (index + slides.length) % slides.length;
      render();
      schedule();
      track.setAttribute('aria-live', 'polite');
    };

    prevBtn.addEventListener('click', () => goTo(current - 1));
    nextBtn.addEventListener('click', () => goTo(current + 1));
    dots.forEach((dot, i) => dot.addEventListener('click', () => goTo(i)));
    toggleBtn.addEventListener('click', () => {
      userPaused = !userPaused;
      renderToggle();
      schedule();
    });

    root.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowRight') { event.preventDefault(); goTo(current + 1); }
      if (event.key === 'ArrowLeft') { event.preventDefault(); goTo(current - 1); }
    });

    root.addEventListener('mouseenter', () => { hovering = true; schedule(); });
    root.addEventListener('mouseleave', () => { hovering = false; schedule(); });
    root.addEventListener('focusin', () => { focused = true; schedule(); });
    root.addEventListener('focusout', (event) => {
      if (!root.contains(event.relatedTarget)) { focused = false; schedule(); }
    });
    document.addEventListener('visibilitychange', schedule);
    reduceMedia.addEventListener('change', (event) => {
      if (event.matches) { userPaused = true; renderToggle(); schedule(); }
    });

    // スワイプ（縦のスクロールは止めない）
    let startX = null;
    let startY = null;
    track.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse') return;
      startX = event.clientX;
      startY = event.clientY;
    });
    track.addEventListener('pointerup', (event) => {
      if (startX === null) return;
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      startX = null;
      if (Math.abs(dx) >= SWIPE_MIN && Math.abs(dx) > Math.abs(dy)) {
        goTo(dx < 0 ? current + 1 : current - 1);
      }
    });
    track.addEventListener('pointercancel', () => { startX = null; });

    render();
    renderToggle();
    schedule();
  });
})();
