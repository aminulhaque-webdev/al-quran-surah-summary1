/* ==========================================================================
   আল-কুরআনের ১১৪টি সূরার সারসংক্ষেপ — Application Logic (Fixed v3)
   ========================================================================== */

(function () {
  if (typeof SURAHS_DATA === "undefined" || !Array.isArray(SURAHS_DATA)) {
    console.error("SURAHS_DATA is missing. Ensure surahs-data.js loads before app.js.");
    return;
  }

  const STORAGE_KEYS = {
    theme: "quran114_theme_v1",
    bookmarks: "quran114_bookmarks_v1",
    fontSize: "quran114_font_size_v1"
  };

  const state = {
    filter: "all",
    search: "",
    bookmarks: loadBookmarks(),
    activeSurahNumber: null,
    fontSizePx: loadFontSize(),
    touchStartX: 0,
    touchStartY: 0
  };

  // DOM Elements
  const gridEl = document.getElementById("surahGrid");
  const emptyStateEl = document.getElementById("emptyState");
  const resetFiltersBtn = document.getElementById("resetFiltersBtn");
  const resultCountEl = document.getElementById("resultCount");
  const bookmarkCountEl = document.getElementById("bookmarkCount");
  const searchInput = document.getElementById("searchInput");
  const clearSearchBtn = document.getElementById("clearSearchBtn");
  const filterPills = Array.from(document.querySelectorAll(".filter-pill"));
  const themeToggleBtn = document.getElementById("themeToggleBtn");
  const themeLabelEl = document.getElementById("themeLabel");
  const scrollTopBtn = document.getElementById("scrollTopBtn");
  const toastEl = document.getElementById("toast");

  // Modal Elements
  const modalBackdrop = document.getElementById("readerModal");
  const modalSheet = document.getElementById("modalSheet");
  const modalBody = document.getElementById("modalBody");
  const modalBnTitle = document.getElementById("modalBnTitle");
  const modalArTitle = document.getElementById("modalArTitle");
  const modalMetaLine = document.getElementById("modalMetaLine");
  const summaryListEl = document.getElementById("summaryList");
  const modalBookmarkBtn = document.getElementById("modalBookmarkBtn");
  const modalBookmarkLabel = document.getElementById("modalBookmarkLabel");
  const copySummaryBtn = document.getElementById("copySummaryBtn");
  const fontDecBtn = document.getElementById("fontDecBtn");
  const fontIncBtn = document.getElementById("fontIncBtn");
  const closeModalBtn = document.getElementById("closeModalBtn");
  const prevSurahBtn = document.getElementById("prevSurahBtn");
  const nextSurahBtn = document.getElementById("nextSurahBtn");

  // Bangla & English digit normalization
  const BN_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
  function toBanglaDigits(num) {
    return String(num).replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]);
  }
  function normalizeQuery(str) {
    return str
      .trim()
      .toLowerCase()
      .replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
  }

  function loadBookmarks() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.bookmarks);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.map(Number).filter((n) => !Number.isNaN(n)) : [];
    } catch {
      return [];
    }
  }

  function saveBookmarks() {
    try {
      localStorage.setItem(STORAGE_KEYS.bookmarks, JSON.stringify(state.bookmarks));
    } catch {
      // Ignore storage errors
    }
  }

  function loadFontSize() {
    const saved = Number(localStorage.getItem(STORAGE_KEYS.fontSize));
    return saved >= 14 && saved <= 24 ? saved : 16;
  }

  function applyFontSize(px) {
    state.fontSizePx = Math.max(14, Math.min(24, px));
    document.documentElement.style.setProperty("--reader-font-size", `${state.fontSizePx}px`);
    try {
      localStorage.setItem(STORAGE_KEYS.fontSize, String(state.fontSizePx));
    } catch {
      // Ignore storage errors
    }
  }

  function initTheme() {
    let saved = null;
    try {
      saved = localStorage.getItem(STORAGE_KEYS.theme);
    } catch {
      saved = null;
    }
    const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    const isDark = saved ? saved === "dark" : prefersDark;
    setTheme(isDark, false);
  }

  function setTheme(isDark, persist = true) {
    document.documentElement.classList.toggle("dark", isDark);
    if (themeLabelEl) {
      themeLabelEl.textContent = isDark ? "লাইট মোড" : "ডার্ক মোড";
    }
    if (persist) {
      try {
        localStorage.setItem(STORAGE_KEYS.theme, isDark ? "dark" : "light");
      } catch {
        // Ignore storage errors
      }
    }
  }

  let toastTimer = null;
  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove("show");
    }, 2200);
  }

  function toggleBookmark(surahNumber, event) {
    if (event) event.stopPropagation();
    const idx = state.bookmarks.indexOf(surahNumber);
    if (idx === -1) {
      state.bookmarks.push(surahNumber);
      showToast(`সূরা #${toBanglaDigits(surahNumber)} বুকমার্কে যুক্ত হয়েছে`);
    } else {
      state.bookmarks.splice(idx, 1);
      showToast(`সূরা #${toBanglaDigits(surahNumber)} বুকমার্ক থেকে সরানো হয়েছে`);
    }
    saveBookmarks();
    updateBookmarkCount();
    renderGrid();
    if (state.activeSurahNumber === surahNumber) {
      syncModalBookmarkButton(surahNumber);
    }
  }

  function updateBookmarkCount() {
    if (bookmarkCountEl) {
      bookmarkCountEl.textContent = `${toBanglaDigits(state.bookmarks.length)}টি`;
    }
  }

  function getFilteredSurahs() {
    const q = normalizeQuery(state.search);
    return SURAHS_DATA.filter((s) => {
      if (state.filter === "Makki" && s.type !== "Makki") return false;
      if (state.filter === "Madani" && s.type !== "Madani") return false;
      if (state.filter === "Bookmarked" && !state.bookmarks.includes(s.number)) return false;

      if (!q) return true;
      const numMatch = String(s.number) === q || toBanglaDigits(s.number).includes(state.search.trim());
      const bnMatch = s.bangla.toLowerCase().includes(q) || s.meaning.toLowerCase().includes(q);
      const arMatch = s.arabic.includes(state.search.trim());
      const summaryMatch = s.summary.some((line) => line.toLowerCase().includes(q));
      return numMatch || bnMatch || arMatch || summaryMatch;
    });
  }

  function renderGrid() {
    const list = getFilteredSurahs();
    if (resultCountEl) {
      resultCountEl.textContent = `দেখানো হচ্ছে ${toBanglaDigits(list.length)}টি সূরা (মোট ১১৪টি সূরা — প্রতিটি সূরার ২০ লাইনের সারসংক্ষেপ)`;
    }

    if (list.length === 0) {
      gridEl.innerHTML = "";
      emptyStateEl.hidden = false;
      return;
    }

    emptyStateEl.hidden = true;
    const fragment = document.createDocumentFragment();

    list.forEach((surah) => {
      const isBookmarked = state.bookmarks.includes(surah.number);
      const card = document.createElement("article");
      card.className = "surah-card";
      card.setAttribute("role", "button");
      card.setAttribute("tabindex", "0");
      card.setAttribute("aria-label", `সূরা ${toBanglaDigits(surah.number)}. ${surah.bangla} — ২০ লাইনের সারসংক্ষেপ দেখুন`);

      const typeLabel = surah.type === "Makki" ? "মাক্কী" : "মাদানী";
      const badgeClass = surah.type === "Makki" ? "badge-makki" : "badge-madani";

      card.innerHTML = `
        <div class="card-top">
          <div class="card-num-group">
            <div class="surah-number">${toBanglaDigits(surah.number)}</div>
            <div>
              <h2 class="surah-bn-name">${surah.bangla}</h2>
              <p class="surah-meaning">${surah.meaning}</p>
            </div>
          </div>
          <div class="font-arabic surah-ar-title" lang="ar">${surah.arabic}</div>
        </div>

        <p class="card-preview">${surah.summary[0]} ${surah.summary[1]}</p>

        <div class="card-footer">
          <div class="badges">
            <span class="badge ${badgeClass}">${typeLabel}</span>
            <span>আয়াত: ${toBanglaDigits(surah.verses)}</span>
            <span>• পারা: ${toBanglaDigits(surah.para)}</span>
          </div>
          <button
            type="button"
            class="bookmark-btn ${isBookmarked ? "bookmarked" : ""}"
            aria-label="${isBookmarked ? "বুকমার্ক সরান" : "বুকমার্ক করুন"}"
            title="${isBookmarked ? "বুকমার্ক সরান" : "বুকমার্ক করুন"}"
          >${isBookmarked ? "★" : "☆"}</button>
        </div>
      `;

      const bmBtn = card.querySelector(".bookmark-btn");
      bmBtn.addEventListener("click", (e) => toggleBookmark(surah.number, e));

      card.addEventListener("click", () => openModal(surah.number));
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openModal(surah.number);
        }
      });

      fragment.appendChild(card);
    });

    gridEl.innerHTML = "";
    gridEl.appendChild(fragment);
  }

  function syncModalBookmarkButton(surahNumber) {
    const isBookmarked = state.bookmarks.includes(surahNumber);
    modalBookmarkBtn.classList.toggle("bookmarked", isBookmarked);
    modalBookmarkLabel.textContent = isBookmarked ? "বুকমার্ক করা আছে" : "বুকমার্ক";
  }

  function openModal(surahNumber) {
    const surah = SURAHS_DATA.find((s) => s.number === surahNumber);
    if (!surah) return;

    state.activeSurahNumber = surah.number;
    const typeLabel = surah.type === "Makki" ? "মাক্কী সূরা" : "মাদানী সূরা";

    modalBnTitle.textContent = `${toBanglaDigits(surah.number)}. সূরা ${surah.bangla} (${surah.meaning})`;
    modalArTitle.textContent = surah.arabic;
    modalMetaLine.textContent = `${typeLabel} • আয়াত: ${toBanglaDigits(surah.verses)}টি • পারা: ${toBanglaDigits(surah.para)} • সারসংক্ষেপ: ২০ লাইন`;

    summaryListEl.innerHTML = surah.summary
      .map((line) => `<li class="summary-line">${line}</li>`)
      .join("");

    syncModalBookmarkButton(surah.number);
    prevSurahBtn.disabled = surah.number <= 1;
    nextSurahBtn.disabled = surah.number >= SURAHS_DATA.length;

    modalBackdrop.classList.add("open");
    modalBackdrop.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    modalBody.scrollTop = 0;
  }

  function closeModal() {
    modalBackdrop.classList.remove("open");
    modalBackdrop.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    state.activeSurahNumber = null;
  }

  function copyActiveSummary() {
    const surah = SURAHS_DATA.find((s) => s.number === state.activeSurahNumber);
    if (!surah) return;
    const text = [
      `সূরা ${toBanglaDigits(surah.number)}: ${surah.bangla} (${surah.arabic}) — ${surah.meaning}`,
      `পরিচিতি: ${surah.type === "Makki" ? "মাক্কী" : "মাদানী"} | আয়াত: ${toBanglaDigits(surah.verses)} | পারা: ${toBanglaDigits(surah.para)}`,
      "",
      ...surah.summary
    ].join("\n");

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showToast("২০ লাইনের সারসংক্ষেপ কপি করা হয়েছে"),
        () => fallbackCopy(text)
      );
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      showToast("২০ লাইনের সারসংক্ষেপ কপি করা হয়েছে");
    } catch {
      showToast("কপি করা সম্ভব হয়নি");
    }
    document.body.removeChild(ta);
  }

  // Event Listeners
  themeToggleBtn.addEventListener("click", () => {
    const currentlyDark = document.documentElement.classList.contains("dark");
    setTheme(!currentlyDark, true);
  });

  searchInput.addEventListener("input", (e) => {
    state.search = e.target.value;
    clearSearchBtn.classList.toggle("visible", state.search.length > 0);
    renderGrid();
  });

  clearSearchBtn.addEventListener("click", () => {
    searchInput.value = "";
    state.search = "";
    clearSearchBtn.classList.remove("visible");
    searchInput.focus();
    renderGrid();
  });

  filterPills.forEach((pill) => {
    pill.addEventListener("click", () => {
      state.filter = pill.dataset.filter;
      filterPills.forEach((p) => p.classList.toggle("active", p === pill));
      renderGrid();
    });
  });

  resetFiltersBtn.addEventListener("click", () => {
    state.filter = "all";
    state.search = "";
    searchInput.value = "";
    clearSearchBtn.classList.remove("visible");
    filterPills.forEach((p) => p.classList.toggle("active", p.dataset.filter === "all"));
    renderGrid();
  });

  closeModalBtn.addEventListener("click", closeModal);
  modalBackdrop.addEventListener("click", (e) => {
    if (e.target === modalBackdrop) closeModal();
  });

  modalBookmarkBtn.addEventListener("click", () => {
    if (state.activeSurahNumber) toggleBookmark(state.activeSurahNumber);
  });

  copySummaryBtn.addEventListener("click", copyActiveSummary);
  fontDecBtn.addEventListener("click", () => applyFontSize(state.fontSizePx - 1));
  fontIncBtn.addEventListener("click", () => applyFontSize(state.fontSizePx + 1));

  prevSurahBtn.addEventListener("click", () => {
    if (state.activeSurahNumber && state.activeSurahNumber > 1) {
      openModal(state.activeSurahNumber - 1);
    }
  });

  nextSurahBtn.addEventListener("click", () => {
    if (state.activeSurahNumber && state.activeSurahNumber < SURAHS_DATA.length) {
      openModal(state.activeSurahNumber + 1);
    }
  });

  // Swipe gestures on mobile modal
  modalSheet.addEventListener(
    "touchstart",
    (e) => {
      if (!e.touches.length) return;
      state.touchStartX = e.touches[0].clientX;
      state.touchStartY = e.touches[0].clientY;
    },
    { passive: true }
  );

  modalSheet.addEventListener(
    "touchend",
    (e) => {
      if (!e.changedTouches.length || !state.activeSurahNumber) return;
      const dx = e.changedTouches[0].clientX - state.touchStartX;
      const dy = e.changedTouches[0].clientY - state.touchStartY;

      if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        if (dx < 0 && state.activeSurahNumber < SURAHS_DATA.length) {
          openModal(state.activeSurahNumber + 1);
        } else if (dx > 0 && state.activeSurahNumber > 1) {
          openModal(state.activeSurahNumber - 1);
        }
      }
    },
    { passive: true }
  );

  // Keyboard shortcuts
  document.addEventListener("keydown", (e) => {
    if (!state.activeSurahNumber) return;
    if (e.key === "Escape") closeModal();
    if (e.key === "ArrowLeft" && state.activeSurahNumber < SURAHS_DATA.length) {
      openModal(state.activeSurahNumber + 1);
    }
    if (e.key === "ArrowRight" && state.activeSurahNumber > 1) {
      openModal(state.activeSurahNumber - 1);
    }
  });

  // Scroll-to-top button visibility
  window.addEventListener(
    "scroll",
    () => {
      scrollTopBtn.classList.toggle("visible", window.scrollY > 420);
    },
    { passive: true }
  );

  scrollTopBtn.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  // Boot
  initTheme();
  applyFontSize(state.fontSizePx);
  updateBookmarkCount();
  renderGrid();
})();
