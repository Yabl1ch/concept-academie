(() => {
  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const catalog = Array.isArray(window.ACADEMIE_CATALOG) ? window.ACADEMIE_CATALOG : [];

  const formatPrice = (value) =>
    new Intl.NumberFormat("ru-RU").format(Math.round(value)) + "\u00a0₽";

  let displayPlannerTotal = 0;
  let plannerRafId = null;

  function animatePlannerTotal(el, targetValue) {
    if (!el) return;
    if (plannerRafId !== null) {
      window.cancelAnimationFrame(plannerRafId);
      plannerRafId = null;
    }
    const startValue = displayPlannerTotal;
    if (prefersReduced || startValue === targetValue) {
      displayPlannerTotal = targetValue;
      el.textContent = formatPrice(targetValue);
      return;
    }
    const duration = 380;
    const startTime = performance.now();
    const step = (now) => {
      const t = Math.min((now - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      const val = Math.round(startValue + (targetValue - startValue) * eased);
      displayPlannerTotal = val;
      el.textContent = formatPrice(val);
      if (t < 1) {
        plannerRafId = window.requestAnimationFrame(step);
      } else {
        displayPlannerTotal = targetValue;
        el.textContent = formatPrice(targetValue);
        plannerRafId = null;
      }
    };
    plannerRafId = window.requestAnimationFrame(step);
  }

  // Smooth scroll via local Lenis
  let lenis = null;
  if (!prefersReduced && typeof window.Lenis === "function") {
    lenis = new window.Lenis({
      duration: 1.05,
      smoothWheel: true,
      touchMultiplier: 1.2,
    });
    const raf = (time) => {
      lenis.raf(time);
      window.requestAnimationFrame(raf);
    };
    window.requestAnimationFrame(raf);
  }

  // Blur-to-sharp reveal observer
  const reveals = Array.from(document.querySelectorAll(".reveal-block"));
  if (prefersReduced || !("IntersectionObserver" in window)) {
    reveals.forEach((el) => el.classList.add("reveal-block--shown"));
  } else {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("reveal-block--shown");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: "0px 0px -32px 0px" }
    );
    reveals.forEach((el, idx) => {
      el.style.transitionDelay = `${Math.min(idx % 4, 3) * 45}ms`;
      io.observe(el);
    });
  }

  // Anchor navigation with Lenis support
  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    const targetId = link.getAttribute("href");
    if (!targetId || targetId === "#") return;
    link.addEventListener("click", (event) => {
      const target = document.querySelector(targetId);
      if (!target) return;
      event.preventDefault();
      closeDrawer();
      if (lenis) {
        lenis.scrollTo(target, { offset: -64 });
      } else {
        target.scrollIntoView({ behavior: prefersReduced ? "auto" : "smooth" });
      }
    });
  });

  // Mobile drawer
  const drawer = document.getElementById("navDrawer");
  const menuBtn = document.getElementById("menuOpenBtn");
  const closeDrawerBtn = document.getElementById("menuCloseBtn");
  const drawerBackdrop = document.getElementById("navBackdrop");

  function openDrawer() {
    if (!drawer) return;
    drawer.classList.add("drawer--open");
    drawer.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    if (lenis) lenis.stop();
  }

  function closeDrawer() {
    if (!drawer) return;
    drawer.classList.remove("drawer--open");
    drawer.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    if (lenis) lenis.start();
  }

  if (menuBtn) menuBtn.addEventListener("click", openDrawer);
  if (closeDrawerBtn) closeDrawerBtn.addEventListener("click", closeDrawer);
  if (drawerBackdrop) drawerBackdrop.addEventListener("click", closeDrawer);

  // Catalog filter + search + visit planner state
  const state = {
    category: "all",
    query: "",
    visibleLimit: 18,
    selected: new Map(),
  };

  const priceListEl = document.getElementById("priceList");
  const filterStripEl = document.getElementById("filterStrip");
  const searchInputEl = document.getElementById("catalogSearch");
  const clearSearchBtn = document.getElementById("clearSearchBtn");
  const resultCountEl = document.getElementById("resultCount");
  const showMoreBtn = document.getElementById("showMoreBtn");

  const plannerItemsEl = document.getElementById("plannerItems");
  const plannerEmptyEl = document.getElementById("plannerEmpty");
  const plannerTotalEl = document.getElementById("plannerTotal");
  const plannerCountChipEl = document.getElementById("planChipCount");
  const plannerBookBtn = document.getElementById("plannerBookBtn");
  const plannerResetBtn = document.getElementById("plannerResetBtn");
  const headerPlanBtn = document.getElementById("headerPlanBtn");

  const categories = [
    { slug: "all", label: "Все направления" },
    { slug: "consult", label: "Консультации" },
    { slug: "hardware", label: "Аппаратная" },
    { slug: "injection", label: "Инъекционная" },
    { slug: "therapy", label: "Эстетика" },
    { slug: "body", label: "Тело" },
    { slug: "derma", label: "Дерматология" },
    { slug: "protocols", label: "Протоколы" },
  ];

  function renderFilters() {
    if (!filterStripEl) return;
    filterStripEl.innerHTML = "";
    categories.forEach((cat) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "filter-pill" + (state.category === cat.slug ? " filter-pill--active" : "");
      btn.textContent = cat.label;
      btn.addEventListener("click", () => {
        state.category = cat.slug;
        state.visibleLimit = 18;
        renderFilters();
        renderCatalog(true);
      });
      filterStripEl.appendChild(btn);
    });
  }

  function getFiltered() {
    const q = state.query.trim().toLowerCase();
    return catalog.filter((item) => {
      if (state.category !== "all" && item.cat !== state.category) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.catLabel.toLowerCase().includes(q) ||
        (item.code && item.code.toLowerCase().includes(q))
      );
    });
  }

  function toggleItem(item) {
    if (state.selected.has(item.id)) {
      state.selected.delete(item.id);
    } else {
      state.selected.set(item.id, item);
    }
    renderCatalog();
    renderPlanner();
  }

  function renderCatalog(animate) {
    if (!priceListEl) return;
    if (animate && !prefersReduced) {
      priceListEl.classList.remove("price-list--switching");
      void priceListEl.offsetWidth;
      priceListEl.classList.add("price-list--switching");
    }
    const filtered = getFiltered();
    if (resultCountEl) {
      resultCountEl.textContent = `Позиций: ${filtered.length}`;
    }

    priceListEl.innerHTML = "";
    if (filtered.length === 0) {
      const empty = document.createElement("div");
      empty.className = "ledger__empty";
      empty.textContent = "По этому запросу ничего не нашлось. Попробуйте другое название процедуры или сбросьте фильтр.";
      priceListEl.appendChild(empty);
      if (showMoreBtn) showMoreBtn.hidden = true;
      return;
    }

    const slice = filtered.slice(0, state.visibleLimit);
    slice.forEach((item) => {
      const isAdded = state.selected.has(item.id);
      const row = document.createElement("div");
      row.className = "price-row" + (isAdded ? " price-row--selected" : "");

      const info = document.createElement("div");
      info.className = "price-row__info";

      const title = document.createElement("p");
      title.className = "price-row__title";
      title.textContent = item.title;

      const sub = document.createElement("div");
      sub.className = "price-row__sub";
      const catSpan = document.createElement("span");
      catSpan.textContent = item.catLabel;
      sub.appendChild(catSpan);
      if (item.code) {
        const codeSpan = document.createElement("span");
        codeSpan.textContent = item.code;
        sub.appendChild(codeSpan);
      }

      info.appendChild(title);
      info.appendChild(sub);

      const right = document.createElement("div");
      right.className = "price-row__right";

      const amount = document.createElement("span");
      amount.className = "price-row__amount";
      amount.textContent = formatPrice(item.price);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "toggle-btn" + (isAdded ? " toggle-btn--added" : "");
      btn.setAttribute("aria-pressed", String(isAdded));
      btn.textContent = isAdded ? "В плане" : "+ В план";
      btn.addEventListener("click", () => toggleItem(item));

      right.appendChild(amount);
      right.appendChild(btn);

      row.appendChild(info);
      row.appendChild(right);
      priceListEl.appendChild(row);
    });

    if (showMoreBtn) {
      const remaining = filtered.length - slice.length;
      showMoreBtn.hidden = remaining <= 0;
      if (remaining > 0) {
        showMoreBtn.textContent = `Показать еще (${remaining})`;
      }
    }
  }

  function renderPlanner() {
    const items = Array.from(state.selected.values());
    const total = items.reduce((sum, it) => sum + it.price, 0);

    if (plannerCountChipEl) plannerCountChipEl.textContent = String(items.length);
    if (plannerTotalEl) animatePlannerTotal(plannerTotalEl, total);
    if (plannerEmptyEl) plannerEmptyEl.hidden = items.length > 0;
    if (plannerResetBtn) plannerResetBtn.hidden = items.length === 0;

    if (!plannerItemsEl) return;
    plannerItemsEl.innerHTML = "";
    items.forEach((item) => {
      const li = document.createElement("li");
      li.className = "planner__item";

      const title = document.createElement("span");
      title.className = "planner__item-title";
      title.textContent = item.title;

      const price = document.createElement("span");
      price.className = "planner__item-price";
      price.textContent = formatPrice(item.price);

      const rem = document.createElement("button");
      rem.type = "button";
      rem.className = "planner__remove";
      rem.setAttribute("aria-label", `Убрать ${item.title}`);
      rem.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>';
      rem.addEventListener("click", () => toggleItem(item));

      li.appendChild(title);
      li.appendChild(price);
      li.appendChild(rem);
      plannerItemsEl.appendChild(li);
    });
  }

  if (searchInputEl) {
    searchInputEl.addEventListener("input", () => {
      state.query = searchInputEl.value;
      state.visibleLimit = 18;
      if (clearSearchBtn) clearSearchBtn.hidden = state.query.length === 0;
      renderCatalog();
    });
  }

  if (clearSearchBtn && searchInputEl) {
    clearSearchBtn.addEventListener("click", () => {
      searchInputEl.value = "";
      state.query = "";
      clearSearchBtn.hidden = true;
      renderCatalog();
      searchInputEl.focus();
    });
  }

  if (showMoreBtn) {
    showMoreBtn.addEventListener("click", () => {
      state.visibleLimit += 24;
      renderCatalog();
    });
  }

  if (plannerResetBtn) {
    plannerResetBtn.addEventListener("click", () => {
      state.selected.clear();
      renderCatalog();
      renderPlanner();
    });
  }

  if (headerPlanBtn) {
    headerPlanBtn.addEventListener("click", () => {
      const target = document.getElementById("visit-planner");
      if (!target) return;
      if (lenis) {
        lenis.scrollTo(target, { offset: -72 });
      } else {
        target.scrollIntoView({ behavior: prefersReduced ? "auto" : "smooth" });
      }
    });
  }

  // Booking modal
  const modal = document.getElementById("bookingModal");
  const modalBackdrop = document.getElementById("modalBackdrop");
  const modalCloseBtn = document.getElementById("modalCloseBtn");
  const modalNoteEl = document.getElementById("modalSummary");
  const modalForm = document.getElementById("modalForm");
  const modalStatus = document.getElementById("modalStatus");

  function openBookingModal(contextText) {
    if (!modal) return;
    const selectedItems = Array.from(state.selected.values());
    let summary = contextText || "";
    if (!summary && selectedItems.length > 0) {
      const total = selectedItems.reduce((s, it) => s + it.price, 0);
      summary = selectedItems.map((it) => `${it.title} — ${formatPrice(it.price)}`).join("\n") + `\nИтого: ${formatPrice(total)}`;
    }
    if (modalNoteEl) modalNoteEl.value = summary;
    if (modalStatus) modalStatus.textContent = "";
    modal.classList.add("modal--open");
    modal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    if (lenis) lenis.stop();
  }

  function closeBookingModal() {
    if (!modal) return;
    modal.classList.remove("modal--open");
    modal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    if (lenis) lenis.start();
  }

  if (plannerBookBtn) {
    plannerBookBtn.addEventListener("click", () => openBookingModal(""));
  }

  document.querySelectorAll("[data-book-subject]").forEach((btn) => {
    btn.addEventListener("click", () => {
      openBookingModal(btn.getAttribute("data-book-subject") || "");
    });
  });

  if (modalCloseBtn) modalCloseBtn.addEventListener("click", closeBookingModal);
  if (modalBackdrop) modalBackdrop.addEventListener("click", closeBookingModal);

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeBookingModal();
      closeDrawer();
    }
  });

  function wireForm(form, statusEl) {
    if (!form || !statusEl) return;
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const phone = form.querySelector('input[type="tel"]');
      if (phone && phone.value.replace(/\D/g, "").length < 10) {
        statusEl.textContent = "Укажите корректный номер телефона (не менее 10 цифр).";
        phone.focus();
        return;
      }
      statusEl.textContent = "Заявка сформирована. Администратор перезвонит в рабочее время (09:00–21:00) или ответит на academieclinic@yandex.ru.";
      form.reset();
    });
  }

  wireForm(modalForm, modalStatus);
  wireForm(document.getElementById("visitForm"), document.getElementById("visitFormStatus"));

  renderFilters();
  renderCatalog();
  renderPlanner();
})();
