(() => {
  const MANIFEST = window.PAGES_MANIFEST;
  const DATA = window.BOOK_DATA || { chapters: [], gallery: [], qrItems: [] };

  if (!MANIFEST || !MANIFEST.pages || !MANIFEST.pages.length) {
    alert('Không tìm thấy danh sách trang nguyên bản (data/pages_manifest.js).');
    return;
  }

  const PAGES = MANIFEST.pages;
  const TOTAL_PAGES = PAGES.length;
  const STORAGE_KEY = 'cand60_exact_ebook_v1';

  const state = {
    boxOpen: false,
    mode: 'flip', // 'flip' | 'scroll'
    spreadIndex: 0,
    bookmark: null,
    soundOn: true,
    isFlipping: false,
  };

  // Subtle synthesized paper-turn sound via Web Audio API (no external audio files!)
  let audioCtx = null;
  const playFlipSound = () => {
    if (!state.soundOn) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const dur = 0.22;
      const bufSize = Math.floor(audioCtx.sampleRate * dur);
      const buf = audioCtx.createBuffer(1, bufSize, audioCtx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        const t = i / bufSize;
        const env = Math.sin(t * Math.PI) * (1 - t * 0.45);
        data[i] = (Math.random() * 2 - 1) * env * 0.22;
      }
      const src = audioCtx.createBufferSource();
      src.buffer = buf;
      const filter = audioCtx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1400, audioCtx.currentTime);
      filter.frequency.exponentialRampToValueAtTime(620, audioCtx.currentTime + dur);
      filter.Q.value = 1.2;
      const gain = audioCtx.createGain();
      gain.gain.value = 0.35;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(audioCtx.destination);
      src.start();
    } catch {}
  };

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    if (saved.bookmark) state.bookmark = saved.bookmark;
  } catch {}

  const persist = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ bookmark: state.bookmark }));
    } catch {}
  };

  const $ = (id) => document.getElementById(id);
  const esc = (s = '') => String(s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const soundBtn = $('btn-sound-toggle');
  if (soundBtn) {
    soundBtn.addEventListener('click', () => {
      state.soundOn = !state.soundOn;
      $('sound-icon').textContent = state.soundOn ? '🔊' : '🔇';
      showToast(state.soundOn ? 'Đã bật tiếng lật giấy' : 'Đã tắt tiếng lật giấy');
    });
  }

  const stageBox = $('stage-box');
  const stageReader = $('stage-reader');
  const giftBox = $('gift-box');
  const btnToggleBox = $('btn-toggle-box');
  const btnToggleBoxLabel = $('btn-toggle-box-label');
  const boxHint = $('box-hint');
  const readerFlip = $('reader-flip');
  const readerScroll = $('reader-scroll');
  const flipBook = $('flip-book');
  const flipLeft = $('flip-page-left');
  const flipRight = $('flip-page-right');
  const flipIndicator = $('flip-page-indicator');
  const flipScrubber = $('flip-scrubber');
  const progressFill = $('progress-fill');
  const currentTitleEl = $('reader-current-title');
  const tocDrawer = $('toc-drawer');
  const drawerBackdrop = $('drawer-backdrop');
  const toastEl = $('toast');

  let toastTimer = null;
  const showToast = (msg) => {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2200);
  };

  // ==================== BUILD RESPONSIVE SPREADS ====================
  const isSingleViewport = () =>
    window.innerWidth <= 860 || window.innerHeight > window.innerWidth * 1.05;

  let isSingleMode = isSingleViewport();
  let spreads = [];
  let pageToSpread = {};
  let backEndpaperIdx = 0;
  let backCoverIdx = 0;

  const buildSpreads = (singleMode) => {
    isSingleMode = singleMode;
    spreads = [];
    pageToSpread = {};

    spreads.push({
      label: 'Bìa trước A4',
      single: true,
      coverBg: true,
      right: { src: 'assets/design/book_cover_front.jpg', label: 'Bìa trước A4' },
    });

    if (singleMode) {
      // Portrait / phone: TRUE 1-page-at-a-time (never skip any page!)
      spreads.push({
        label: 'Tờ lót đầu (trái)',
        singlePage: true,
        coverBg: true,
        right: { src: 'assets/design/endpaper_front_left.jpg', label: 'Tờ lót đầu sách (trái)' },
      });
      spreads.push({
        label: 'Tờ lót đầu (phải)',
        singlePage: true,
        coverBg: true,
        right: { src: 'assets/design/endpaper_front_right.jpg', label: 'Tờ lót đầu sách (phải)' },
      });
      for (let i = 0; i < TOTAL_PAGES; i++) {
        const p = i + 1;
        pageToSpread[p] = spreads.length;
        spreads.push({
          label: `Trang ${p} / ${TOTAL_PAGES}`,
          pageStart: p,
          singlePage: true,
          right: { src: PAGES[i], label: `Trang ${p} / ${TOTAL_PAGES}`, pageNum: p },
        });
      }
      backEndpaperIdx = spreads.length;
      spreads.push({
        label: 'Tờ lót cuối (trái)',
        singlePage: true,
        coverBg: true,
        right: { src: 'assets/design/endpaper_back_left.jpg', label: 'Tờ lót cuối sách (trái)' },
      });
      spreads.push({
        label: 'Tờ lót cuối (phải)',
        singlePage: true,
        coverBg: true,
        right: { src: 'assets/design/endpaper_back_right.jpg', label: 'Tờ lót cuối sách (phải)' },
      });
    } else {
      // Desktop / landscape: 2-page open book spreads
      spreads.push({
        label: 'Tờ lót đầu sách',
        coverBg: true,
        left: { src: 'assets/design/endpaper_front_left.jpg', label: 'Tờ lót đầu sách (trái)' },
        right: { src: 'assets/design/endpaper_front_right.jpg', label: 'Tờ lót đầu sách (phải)' },
      });
      for (let i = 0; i < TOTAL_PAGES; i += 2) {
        const p1 = i + 1;
        const p2 = i + 2 <= TOTAL_PAGES ? i + 2 : null;
        const spIdx = spreads.length;
        pageToSpread[p1] = spIdx;
        if (p2) pageToSpread[p2] = spIdx;
        spreads.push({
          label: p2 ? `Trang ${p1}–${p2} / ${TOTAL_PAGES}` : `Trang ${p1} / ${TOTAL_PAGES}`,
          pageStart: p1,
          left: { src: PAGES[i], label: `Trang ${p1} / ${TOTAL_PAGES}`, pageNum: p1 },
          right: p2
            ? { src: PAGES[i + 1], label: `Trang ${p2} / ${TOTAL_PAGES}`, pageNum: p2 }
            : { blank: true, label: '' },
        });
      }
      backEndpaperIdx = spreads.length;
      spreads.push({
        label: 'Tờ lót cuối sách',
        coverBg: true,
        left: { src: 'assets/design/endpaper_back_left.jpg', label: 'Tờ lót cuối sách (trái)' },
        right: { src: 'assets/design/endpaper_back_right.jpg', label: 'Tờ lót cuối sách (phải)' },
      });
    }

    backCoverIdx = spreads.length;
    spreads.push({
      label: 'Bìa sau A4',
      single: true,
      coverBg: true,
      right: { src: 'assets/design/book_cover_back.jpg', label: 'Bìa sau A4' },
    });

    flipScrubber.max = String(spreads.length - 1);
  };

  buildSpreads(isSingleMode);
  $('toc-subtitle').textContent = `${TOTAL_PAGES} trang nguyên bản`;
  $('jump-page-input').max = String(TOTAL_PAGES);
  $('jump-page-input').placeholder = `1 – ${TOTAL_PAGES}`;
  $('btn-open-reader-label').textContent = `Bắt đầu đọc sách (${TOTAL_PAGES} trang nguyên bản)`;

  // Preload helper
  const preload = (src) => {
    if (!src) return;
    const im = new Image();
    im.src = src;
  };

  // ==================== RENDER FLIP SPREAD ====================
  const setPageSide = (el, side, isCoverBg) => {
    el.className = 'exact-page';
    if (isCoverBg) el.classList.add('cover-bg');
    if (!side || side.blank) {
      el.classList.add('blank');
      el.innerHTML = '';
      el.dataset.zoom = '';
      el.dataset.cap = '';
      return;
    }
    el.innerHTML = `<img src="${esc(side.src)}" alt="${esc(side.label || '')}" />`;
    el.dataset.zoom = side.src;
    el.dataset.cap = side.label || '';
  };

  const updateEdgeThickness = (idx) => {
    const edgeL = $('edge-stack-left');
    const edgeR = $('edge-stack-right');
    if (!edgeL || !edgeR) return;
    const sp = spreads[idx];
    if (sp?.single || sp?.singlePage) {
      edgeL.classList.add('hidden-edge');
      edgeR.classList.add('hidden-edge');
      return;
    }
    const ratio = idx / Math.max(1, spreads.length - 1);
    const maxW = 14;
    edgeL.classList.remove('hidden-edge');
    edgeR.classList.remove('hidden-edge');
    edgeL.style.width = `${Math.max(2, Math.round(ratio * maxW))}px`;
    edgeR.style.width = `${Math.max(2, Math.round((1 - ratio) * maxW))}px`;
  };

  const applyLeafFace = (el, side, isCoverBg) => {
    el.classList.toggle('cover-bg', !!isCoverBg);
    if (!side || side.blank) {
      el.classList.add('blank');
      el.innerHTML = '';
    } else {
      el.classList.remove('blank');
      el.innerHTML = `<img src="${esc(side.src)}" alt="" />`;
    }
  };

  const renderSpread = (idx, animate = false) => {
    const clamped = Math.max(0, Math.min(spreads.length - 1, idx));
    const prevIdx = state.spreadIndex;
    const dir = clamped > prevIdx ? 'next' : 'prev';
    const prevSp = spreads[prevIdx];
    const nextSp = spreads[clamped];

    const canAnimate3D =
      animate &&
      clamped !== prevIdx &&
      Math.abs(clamped - prevIdx) === 1 &&
      prevSp && nextSp &&
      !prevSp.single && !nextSp.single &&
      !prevSp.singlePage && !nextSp.singlePage &&
      !state.isFlipping;

    const finalize = () => {
      state.spreadIndex = clamped;
      flipBook.classList.toggle('single-cover', !!nextSp.single);
      flipBook.classList.toggle('single-mode', !!nextSp.singlePage);
      setPageSide(flipLeft, (nextSp.single || nextSp.singlePage) ? null : nextSp.left, nextSp.coverBg);
      setPageSide(flipRight, nextSp.right, nextSp.coverBg);
      updateEdgeThickness(clamped);

      flipIndicator.textContent = nextSp.label;
      currentTitleEl.textContent = nextSp.label;
      flipScrubber.value = String(clamped);
      $('btn-flip-prev').disabled = clamped === 0;
      $('btn-flip-next').disabled = clamped === spreads.length - 1;
      progressFill.style.width = `${(clamped / Math.max(1, spreads.length - 1)) * 100}%`;

      document.querySelectorAll('#toc-page-grid button').forEach(b => {
        const pn = Number(b.dataset.page);
        b.classList.toggle('active', pageToSpread[pn] === clamped);
      });

      [spreads[clamped - 1], spreads[clamped + 1]].forEach(adj => {
        if (!adj) return;
        if (adj.left?.src) preload(adj.left.src);
        if (adj.right?.src) preload(adj.right.src);
      });
    };

    if (!canAnimate3D) {
      if (animate && clamped !== prevIdx) {
        playFlipSound();
        if (nextSp?.singlePage || prevSp?.singlePage || nextSp?.single || prevSp?.single) {
          flipBook.classList.remove('anim-single-next', 'anim-single-prev');
          void flipBook.offsetWidth;
          flipBook.classList.add(dir === 'next' ? 'anim-single-next' : 'anim-single-prev');
        }
      }
      finalize();
      return;
    }

    // Real 3D hardcover leaf flip!
    state.isFlipping = true;
    playFlipSound();
    state.spreadIndex = clamped;
    updateEdgeThickness(clamped);

    const leaf = $('flip-leaf');
    const leafFront = $('leaf-front');
    const leafBack = $('leaf-back');
    const castShadow = $('flip-cast-shadow');

    // Update underlying revealed page while leaf sweeps across!
    if (dir === 'next') {
      // Underlying right shows new right immediately; turning leaf front = old right, back = new left
      setPageSide(flipLeft, prevSp.left, prevSp.coverBg);
      setPageSide(flipRight, nextSp.right, nextSp.coverBg);
      applyLeafFace(leafFront, prevSp.right, prevSp.coverBg);
      applyLeafFace(leafBack, nextSp.left, nextSp.coverBg);
    } else {
      // Underlying left shows new left immediately; turning leaf front = old left, back = new right
      setPageSide(flipLeft, nextSp.left, nextSp.coverBg);
      setPageSide(flipRight, prevSp.right, prevSp.coverBg);
      applyLeafFace(leafFront, prevSp.left, prevSp.coverBg);
      applyLeafFace(leafBack, nextSp.right, nextSp.coverBg);
    }

    // Restart CSS animations cleanly
    leaf.hidden = false;
    leaf.className = 'flip-leaf';
    castShadow.className = 'flip-cast-shadow';
    void leaf.offsetWidth;
    leaf.classList.add(dir === 'next' ? 'dir-next' : 'dir-prev');
    castShadow.classList.add(dir === 'next' ? 'shadow-next' : 'shadow-prev');

    setTimeout(() => {
      leaf.hidden = true;
      leaf.className = 'flip-leaf';
      castShadow.className = 'flip-cast-shadow';
      finalize();
      state.isFlipping = false;
    }, 760);
  };

  // ==================== SCROLL MODE (EXACT PAGES) ====================
  let scrollBuilt = false;
  const buildScrollStack = () => {
    if (scrollBuilt) return;
    scrollBuilt = true;
    const parts = [];
    parts.push(`<div class="scroll-sheet"><img src="assets/design/book_cover_front.jpg" alt="Bìa trước" loading="lazy" data-zoom="assets/design/book_cover_front.jpg" data-cap="Bìa trước A4" /><span class="scroll-sheet-badge">Bìa trước</span></div>`);
    parts.push(`<div class="scroll-sheet"><img src="assets/design/endpaper_front_left.jpg" alt="Tờ lót đầu trái" loading="lazy" data-zoom="assets/design/endpaper_front_left.jpg" data-cap="Tờ lót đầu sách (trái)" /></div>`);
    parts.push(`<div class="scroll-sheet"><img src="assets/design/endpaper_front_right.jpg" alt="Tờ lót đầu phải" loading="lazy" data-zoom="assets/design/endpaper_front_right.jpg" data-cap="Tờ lót đầu sách (phải)" /></div>`);
    PAGES.forEach((src, i) => {
      const pn = i + 1;
      parts.push(`<div class="scroll-sheet" id="scroll-page-${pn}"><img src="${esc(src)}" alt="Trang ${pn}" loading="lazy" data-zoom="${esc(src)}" data-cap="Trang ${pn} / ${TOTAL_PAGES}" /><span class="scroll-sheet-badge">Trang ${pn} / ${TOTAL_PAGES}</span></div>`);
    });
    parts.push(`<div class="scroll-sheet"><img src="assets/design/endpaper_back_left.jpg" alt="Tờ lót cuối trái" loading="lazy" data-zoom="assets/design/endpaper_back_left.jpg" data-cap="Tờ lót cuối sách (trái)" /></div>`);
    parts.push(`<div class="scroll-sheet"><img src="assets/design/endpaper_back_right.jpg" alt="Tờ lót cuối phải" loading="lazy" data-zoom="assets/design/endpaper_back_right.jpg" data-cap="Tờ lót cuối sách (phải)" /></div>`);
    parts.push(`<div class="scroll-sheet"><img src="assets/design/book_cover_back.jpg" alt="Bìa sau" loading="lazy" data-zoom="assets/design/book_cover_back.jpg" data-cap="Bìa sau A4" /><span class="scroll-sheet-badge">Bìa sau</span></div>`);
    $('exact-scroll-stack').innerHTML = parts.join('');
  };

  const setMode = (mode) => {
    state.mode = mode;
    const isScroll = mode === 'scroll';
    readerFlip.hidden = isScroll;
    readerScroll.hidden = !isScroll;
    $('mode-icon').textContent = isScroll ? '📖' : '📜';
    $('mode-label').textContent = isScroll ? 'Lật trang' : 'Cuộn dọc';
    if (isScroll) {
      buildScrollStack();
      const pn = spreads[state.spreadIndex]?.pageStart;
      if (pn) {
        setTimeout(() => {
          const el = document.getElementById(`scroll-page-${pn}`);
          if (el) el.scrollIntoView({ behavior: 'auto', block: 'start' });
        }, 40);
      }
    }
  };

  // ==================== TOC DRAWER ====================
  const buildPageGrid = () => {
    $('toc-page-grid').innerHTML = PAGES.map((_, i) => {
      const pn = i + 1;
      return `<button data-page="${pn}">${pn}</button>`;
    }).join('');
  };
  const openToc = () => { tocDrawer.classList.add('open'); drawerBackdrop.classList.add('open'); };
  const closeToc = () => { tocDrawer.classList.remove('open'); drawerBackdrop.classList.remove('open'); };
  $('btn-toggle-toc').addEventListener('click', openToc);
  $('btn-close-toc').addEventListener('click', closeToc);
  drawerBackdrop.addEventListener('click', closeToc);

  const jumpToPage = (pn) => {
    const p = Math.max(1, Math.min(TOTAL_PAGES, Number(pn) || 1));
    closeToc();
    if (state.mode === 'scroll') {
      buildScrollStack();
      const el = document.getElementById(`scroll-page-${p}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      renderSpread(pageToSpread[p] ?? 2);
    }
  };

  $('btn-jump-page').addEventListener('click', () => jumpToPage($('jump-page-input').value));
  $('jump-page-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') jumpToPage(e.target.value);
  });

  tocDrawer.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.dataset.spread !== undefined) {
      setMode('flip');
      renderSpread(Number(btn.dataset.spread));
      closeToc();
    } else if (btn.dataset.endpaperBack) {
      setMode('flip');
      renderSpread(backEndpaperIdx);
      closeToc();
    } else if (btn.dataset.coverBack) {
      setMode('flip');
      renderSpread(backCoverIdx);
      closeToc();
    } else if (btn.dataset.page) {
      jumpToPage(btn.dataset.page);
    }
  });

  // ==================== BOX & READER NAVIGATION ====================
  const setBoxOpen = (open) => {
    state.boxOpen = open;
    giftBox.classList.toggle('open', open);
    btnToggleBoxLabel.textContent = open ? 'Đóng hộp sách' : 'Mở hộp sách';
    boxHint.innerHTML = open
      ? 'Nhấn vào <strong>cuốn sách giữa khay</strong> hoặc <strong>Bắt đầu đọc sách</strong> để lật từng trang nguyên bản'
      : 'Chạm vào <strong>khóa hình thoi</strong> hoặc nhấn <strong>Mở hộp sách</strong> để khám phá ấn phẩm';
  };

  btnToggleBox.addEventListener('click', () => setBoxOpen(!state.boxOpen));
  $('btn-clasp').addEventListener('click', () => setBoxOpen(true));

  const openReader = () => {
    stageBox.classList.remove('active');
    stageReader.classList.add('active');
    renderSpread(state.spreadIndex);
    updateFloatingBookmark();
  };
  $('btn-open-reader').addEventListener('click', openReader);
  $('btn-skip-to-book').addEventListener('click', openReader);
  $('tray-book-slot').addEventListener('click', openReader);
  $('btn-back-box').addEventListener('click', () => {
    stageReader.classList.remove('active');
    stageBox.classList.add('active');
    closeToc();
    updateFloatingBookmark();
  });

  $('btn-mode-toggle').addEventListener('click', () => setMode(state.mode === 'flip' ? 'scroll' : 'flip'));
  $('btn-flip-prev').addEventListener('click', () => renderSpread(state.spreadIndex - 1, true));
  $('btn-flip-next').addEventListener('click', () => renderSpread(state.spreadIndex + 1, true));
  flipScrubber.addEventListener('input', (e) => renderSpread(Number(e.target.value), false));

  // Click left/right page to turn in 3D (single-page mode: tap left 35% = back, right 65% = next)
  flipLeft.addEventListener('click', () => {
    if (state.spreadIndex > 0) renderSpread(state.spreadIndex - 1, true);
  });
  flipRight.addEventListener('click', (e) => {
    const sp = spreads[state.spreadIndex];
    if (sp?.singlePage && typeof flipRight.getBoundingClientRect === 'function') {
      const rect = flipRight.getBoundingClientRect();
      if (rect.width > 0 && (e.clientX - rect.left) < rect.width * 0.35) {
        if (state.spreadIndex > 0) renderSpread(state.spreadIndex - 1, true);
        return;
      }
    }
    if (state.spreadIndex < spreads.length - 1) renderSpread(state.spreadIndex + 1, true);
  });

  // Auto-switch between 1-page (portrait/phone) & 2-page (landscape/desktop) on rotation/resize
  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const wantSingle = isSingleViewport();
      if (wantSingle !== isSingleMode) {
        const curPage = spreads[state.spreadIndex]?.pageStart;
        const wasCover = state.spreadIndex === 0;
        const wasBack = state.spreadIndex === backCoverIdx;
        buildSpreads(wantSingle);
        if (wasCover) renderSpread(0, false);
        else if (wasBack) renderSpread(backCoverIdx, false);
        else if (curPage && pageToSpread[curPage] !== undefined) renderSpread(pageToSpread[curPage], false);
        else renderSpread(Math.min(state.spreadIndex, spreads.length - 1), false);
      }
    }, 180);
  });

  // Double-tap / double-click on any page to zoom full-screen (great for reading fine print on phones!)
  let lastTapTime = 0;
  flipRight.addEventListener('touchend', () => {
    const now = Date.now();
    if (now - lastTapTime < 280) {
      const target = spreads[state.spreadIndex]?.right;
      if (target?.src) {
        $('lightbox-img').src = target.src;
        $('lightbox-caption').textContent = target.label || '';
        $('modal-lightbox').hidden = false;
      }
      lastTapTime = 0;
    } else {
      lastTapTime = now;
    }
  }, { passive: true });

  // Swipe / drag support on the open book
  let swipeStartX = null;
  flipBook.addEventListener('touchstart', (e) => { swipeStartX = e.touches[0].clientX; }, { passive: true });
  flipBook.addEventListener('touchend', (e) => {
    if (swipeStartX === null) return;
    const dx = e.changedTouches[0].clientX - swipeStartX;
    swipeStartX = null;
    if (Math.abs(dx) > 48) {
      if (dx < 0 && state.spreadIndex < spreads.length - 1) renderSpread(state.spreadIndex + 1, true);
      if (dx > 0 && state.spreadIndex > 0) renderSpread(state.spreadIndex - 1, true);
    }
  }, { passive: true });
  $('btn-zoom-spread').addEventListener('click', () => {
    const sp = spreads[state.spreadIndex];
    const target = sp.single ? sp.right : (sp.left && !sp.left.blank ? sp.left : sp.right);
    if (target?.src) {
      $('lightbox-img').src = target.src;
      $('lightbox-caption').textContent = target.label || sp.label;
      $('modal-lightbox').hidden = false;
    }
  });

  // Scroll progress tracking
  readerScroll.addEventListener('scroll', () => {
    const max = readerScroll.scrollHeight - readerScroll.clientHeight;
    const pct = max > 0 ? Math.min(100, (readerScroll.scrollTop / max) * 100) : 0;
    progressFill.style.width = `${pct}%`;
  });

  // ==================== BOOKMARK ====================
  const updateFloatingBookmark = () => {
    const bm = state.bookmark;
    const fab = $('floating-bm');
    const tocBm = $('toc-saved-bm');
    if (bm && stageReader.classList.contains('active')) {
      fab.hidden = false;
      $('floating-bm-label').textContent = bm.label;
      tocBm.hidden = false;
      tocBm.innerHTML = `🔖 <strong>Dấu trang đã lưu:</strong> ${esc(bm.label)} (nhấn để mở)`;
    } else {
      fab.hidden = true;
      tocBm.hidden = true;
    }
  };
  $('btn-save-bookmark').addEventListener('click', () => {
    state.bookmark = {
      spreadIndex: state.spreadIndex,
      label: spreads[state.spreadIndex]?.label || 'Trang đánh dấu',
    };
    persist();
    updateFloatingBookmark();
    showToast(`🔖 Đã kẹp dấu trang: ${state.bookmark.label}`);
  });
  const goBookmark = () => {
    if (!state.bookmark) return;
    setMode('flip');
    renderSpread(state.bookmark.spreadIndex || 0);
    closeToc();
  };
  $('floating-bm').addEventListener('click', goBookmark);
  $('toc-saved-bm').addEventListener('click', goBookmark);

  // ==================== SHOWCASE MODALS ====================
  const openShowcase = (title, items) => {
    $('showcase-title').textContent = title;
    $('showcase-body').innerHTML = items.map(it => `
      <div class="showcase-item">
        <img src="${esc(it.src)}" alt="${esc(it.label)}" />
        <div><small>${esc(it.label)}</small></div>
      </div>
    `).join('');
    $('modal-showcase').hidden = false;
  };
  $('btn-show-usb').addEventListener('click', () => openShowcase('Hộp USB kỷ niệm 60 năm (80×80 mm)', [
    { src: 'assets/design/usb_lid.jpg', label: 'Mặt ngoài nắp hộp USB' },
  ]));
  $('btn-show-bookmark').addEventListener('click', () => openShowcase('Thẻ Bookmark kỷ niệm 60 năm (70×200 mm)', [
    { src: 'assets/design/bookmark_front.jpg', label: 'Mặt trước thẻ Bookmark' },
    { src: 'assets/design/bookmark_back.jpg', label: 'Mặt sau thẻ Bookmark' },
  ]));
  $('btn-show-cover-3d').addEventListener('click', () => openShowcase('Bộ bìa sách cứng A4 & gáy sách', [
    { src: 'assets/design/book_cover_front.jpg', label: 'Bìa trước A4' },
    { src: 'assets/design/book_spine.jpg', label: 'Gáy sách 18mm' },
    { src: 'assets/design/book_cover_back.jpg', label: 'Bìa sau A4' },
  ]));

  // ==================== SEARCH ====================
  const openSearch = () => {
    $('modal-search').hidden = false;
    setTimeout(() => $('search-input').focus(), 60);
  };
  $('btn-open-search').addEventListener('click', openSearch);
  let searchTimer = null;
  $('search-input').addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      const q = e.target.value.trim();
      const resEl = $('search-results');
      const metaEl = $('search-meta');
      if (q.length < 2) {
        resEl.innerHTML = '';
        metaEl.textContent = 'Nhập ít nhất 2 ký tự để tra cứu nhanh nội dung bài dự thi.';
        return;
      }
      const qLower = q.toLowerCase();
      const hits = [];
      for (const ch of (DATA.chapters || [])) {
        for (const b of (ch.blocks || [])) {
          const txt = b.text || '';
          const idx = txt.toLowerCase().indexOf(qLower);
          if (idx !== -1) {
            const start = Math.max(0, idx - 60);
            const end = Math.min(txt.length, idx + q.length + 110);
            let snippet = esc(txt.slice(start, end));
            const safeQ = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            snippet = snippet.replace(new RegExp(`(${safeQ})`, 'ig'), '<mark>$1</mark>');
            hits.push({ chTitle: ch.shortTitle || ch.title, snippet: (start > 0 ? '…' : '') + snippet + (end < txt.length ? '…' : '') });
            if (hits.length >= 40) break;
          }
        }
        if (hits.length >= 40) break;
      }
      metaEl.textContent = hits.length ? `Tìm thấy ${hits.length}${hits.length === 40 ? '+' : ''} kết quả cho “${q}”.` : `Không tìm thấy kết quả nào cho “${q}”.`;
      resEl.innerHTML = hits.map(h => `<div class="search-item"><strong>${esc(h.chTitle)}</strong><div>${h.snippet}</div></div>`).join('');
    }, 150);
  });

  // ==================== GALLERY & QR ====================
  $('btn-open-gallery').addEventListener('click', () => {
    $('gallery-grid').innerHTML = (DATA.gallery || []).map(g => `
      <div class="gallery-tile" data-zoom="${esc(g.src)}" data-cap="${esc(g.caption || '')}">
        <img src="${esc(g.src)}" alt="${esc(g.caption || 'Hình ảnh')}" loading="lazy" />
        <span>${esc((g.caption || 'Ảnh tư liệu').slice(0, 110))}</span>
      </div>
    `).join('');
    $('modal-gallery').hidden = false;
  });
  $('btn-open-qr').addEventListener('click', () => {
    $('qr-grid').innerHTML = (DATA.qrItems || []).map((q, i) => `
      <div class="gallery-tile" data-zoom="${esc(q.src)}" data-cap="${esc(q.text || '')}">
        <img src="${esc(q.src)}" alt="Mã QR ${i + 1}" loading="lazy" />
        <span>${esc((q.text || `Mã QR #${i + 1}`).slice(0, 130))}</span>
      </div>
    `).join('');
    $('modal-qr').hidden = false;
  });

  // ==================== LIGHTBOX & KEYS ====================
  document.addEventListener('click', (e) => {
    const closeTarget = e.target.closest('[data-close]');
    if (closeTarget) { $(closeTarget.dataset.close).hidden = true; return; }
    if (e.target.classList.contains('modal')) { e.target.hidden = true; return; }
    const zoomEl = e.target.closest('[data-zoom]');
    if (zoomEl && zoomEl.dataset.zoom && !zoomEl.classList.contains('exact-page')) {
      $('lightbox-img').src = zoomEl.dataset.zoom;
      $('lightbox-caption').textContent = zoomEl.dataset.cap || '';
      $('modal-lightbox').hidden = false;
    }
  });

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (stageReader.classList.contains('active')) openSearch();
      return;
    }
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal:not([hidden])').forEach(m => { m.hidden = true; });
      closeToc();
      return;
    }
    if (stageReader.classList.contains('active') && state.mode === 'flip') {
      if (e.key === 'ArrowRight') renderSpread(state.spreadIndex + 1, true);
      if (e.key === 'ArrowLeft') renderSpread(state.spreadIndex - 1, true);
      if (e.key === 'Home') renderSpread(0, false);
      if (e.key === 'End') renderSpread(spreads.length - 1, false);
    }
  });

  buildPageGrid();
  renderSpread(0);
})();
