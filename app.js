/* HomeBase Interactive Prototype Controller */
(() => {
  'use strict';

  const state = {
    lang: localStorage.getItem('hb_lang') || 'he',
    view: 'home',
    role: 'soldier',
    activeDonationCat: 'all',
    activeThreadId: 't1',
    activeScenarioKey: 'soldier-booking',
    scenarioStep: 0,
    scenarioAltBanner: null,
    scenarioRejectedStep: null,
    reservedDonations: new Set(),
    requestedFamilies: new Set(),
    donations: [...window.HB_DATA.donations],
    threads: window.HB_DATA.threads.map((t) => ({
      ...t,
      messages: [...t.messages],
    })),
  };

  const t = (key) => (window.I18N[state.lang] && window.I18N[state.lang][key]) || key;
  const pick = (obj) => (typeof obj === 'string' ? obj : obj[state.lang] || obj.he);

  /* ==================== TOAST ==================== */
  function showToast(msg) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }

  /* ==================== LANGUAGE (RTL / LTR) ==================== */
  function applyLanguage(lang) {
    state.lang = lang;
    localStorage.setItem('hb_lang', lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'he' ? 'rtl' : 'ltr';
    document.getElementById('lang-label').textContent = lang === 'he' ? 'EN' : 'עב';
    document.title = lang === 'he' ? 'HomeBase | בית חם לחיילים בודדים' : 'HomeBase | Warm Home for Lone Soldiers';

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const val = t(el.dataset.i18n);
      if (val) el.textContent = val;
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const val = t(el.dataset.i18nPlaceholder);
      if (val) el.setAttribute('placeholder', val);
    });
    document.querySelectorAll('[data-i18n-title]').forEach((el) => {
      const val = t(el.dataset.i18nTitle);
      if (val) el.setAttribute('title', val);
    });

    updateRoleBadge();
    renderAllDynamic();
  }

  /* ==================== NAVIGATION ==================== */
  function navigateTo(viewName) {
    state.view = viewName;
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${viewName}`));
    document.querySelectorAll('[data-nav]').forEach((btn) => {
      if (btn.classList.contains('nav-link') || btn.classList.contains('mobile-nav-link')) {
        btn.classList.toggle('active', btn.dataset.nav === viewName);
      }
    });
    const mobileNav = document.getElementById('mobile-nav');
    const menuBtn = document.getElementById('mobile-menu-btn');
    if (mobileNav && !mobileNav.hidden) {
      mobileNav.hidden = true;
      menuBtn.setAttribute('aria-expanded', 'false');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openScenario(key) {
    state.activeScenarioKey = key;
    state.scenarioStep = 0;
    state.scenarioAltBanner = null;
    state.scenarioRejectedStep = null;
    document.querySelectorAll('[data-scenario-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.scenarioTab === key);
    });
    navigateTo('scenarios');
    renderScenario();
  }

  /* ==================== HOSTING DIRECTORY ==================== */
  function getFilteredFamilies() {
    const q = (document.getElementById('filter-search')?.value || '').trim().toLowerCase();
    const region = document.getElementById('filter-region')?.value || 'all';
    const kashrut = document.getElementById('filter-kashrut')?.value || 'all';
    const shabbat = document.getElementById('filter-shabbat')?.value || 'all';
    const langFilter = document.getElementById('filter-lang')?.value || 'all';
    const lastMinute = document.getElementById('filter-lastminute')?.checked;
    const ride = document.getElementById('filter-ride')?.checked;
    const friend = document.getElementById('filter-friend')?.checked;
    const veg = document.getElementById('filter-veg')?.checked;
    const lgbtq = document.getElementById('filter-lgbtq')?.checked;
    const laundry = document.getElementById('filter-laundry')?.checked;

    return window.HB_DATA.families.filter((f) => {
      if (region !== 'all' && f.region !== region) return false;
      if (kashrut !== 'all' && f.kashrut !== kashrut) return false;
      if (shabbat !== 'all' && f.shabbat !== shabbat) return false;
      if (langFilter !== 'all' && !f.langs.includes(langFilter)) return false;
      if (lastMinute && !f.lastMinute) return false;
      if (ride && !f.ride) return false;
      if (friend && !f.friend) return false;
      if (veg && !f.veg) return false;
      if (lgbtq && !f.lgbtq) return false;
      if (laundry && !f.laundry) return false;
      if (q) {
        const hay = `${pick(f.name)} ${pick(f.city)} ${pick(f.desc)} ${pick(f.atmosphere)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderHosting() {
    const grid = document.getElementById('hosting-grid');
    const countEl = document.getElementById('hosting-count');
    if (!grid) return;

    const list = getFilteredFamilies();
    countEl.textContent =
      state.lang === 'he'
        ? `נמצאו ${list.length} משפחות מארחות מאומתות`
        : `Showing ${list.length} verified host families`;

    if (!list.length) {
      grid.innerHTML = `<div class="doc-card" style="grid-column:1/-1;text-align:center;">
        <h3>${state.lang === 'he' ? 'לא נמצאו התאמות מדויקות' : 'No exact matches found'}</h3>
        <p class="muted" style="margin-top:0.4rem;">${state.lang === 'he' ? 'נסו לנקות חלק מהסינונים כדי לראות משפחות נוספות.' : 'Try clearing a few filters to see more host families.'}</p>
      </div>`;
      return;
    }

    grid.innerHTML = list
      .map((f) => {
        const requested = state.requestedFamilies.has(f.id);
        const kashrutLabel = f.kashrut === 'kosher' ? t('kashrut_kosher') : t('kashrut_non');
        const shabbatLabel = f.shabbat === 'shabbat' ? t('shabbat_yes') : t('shabbat_no');
        const tags = [
          `<span class="chip sage">${kashrutLabel}</span>`,
          `<span class="chip">${shabbatLabel}</span>`,
          f.lastMinute ? `<span class="chip warm">${state.lang === 'he' ? '⚡ ספונטני' : '⚡ Last-minute'}</span>` : '',
          f.ride ? `<span class="chip">${state.lang === 'he' ? '🚗 איסוף' : '🚗 Pickup'}</span>` : '',
          f.laundry ? `<span class="chip">${state.lang === 'he' ? '🧺 כביסה' : '🧺 Laundry'}</span>` : '',
          f.lgbtq ? `<span class="chip lgbtq">${state.lang === 'he' ? '🏳️‍🌈 מכיל' : '🏳️‍🌈 LGBTQ+'}</span>` : '',
        ]
          .filter(Boolean)
          .join('');

        return `
          <article class="host-card">
            <div class="host-top">
              <div class="preview-avatar ${f.tone}">${f.avatar}</div>
              <div class="host-title-wrap">
                <h3>${pick(f.name)}</h3>
                <div class="host-loc">📍 ${pick(f.city)}</div>
              </div>
              <span class="verified-chip">${t('verified')}</span>
            </div>
            <p class="host-desc">${pick(f.desc)}</p>
            <div class="host-tags">${tags}</div>
            <div class="host-meta-line">
              <span>🗣️ ${f.langs.map((l) => l.toUpperCase()).join(' / ')}</span>
              <span>${f.overnight ? (state.lang === 'he' ? '🛏️ כולל לינה' : '🛏️ Overnight') : (state.lang === 'he' ? '🍽️ ארוחה' : '🍽️ Meal')}</span>
            </div>
            <div class="host-actions">
              <button class="btn btn-secondary btn-sm" type="button" data-family-detail="${f.id}">${state.lang === 'he' ? 'פרטים מלאים' : 'Full details'}</button>
              <button class="btn btn-primary btn-sm" type="button" data-request-family="${f.id}">
                ${requested ? (state.lang === 'he' ? '✓ בקשה נשלחה' : '✓ Requested') : (state.lang === 'he' ? 'בקשת אירוח' : 'Request host')}
              </button>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function openFamilyModal(id) {
    const f = window.HB_DATA.families.find((x) => x.id === id);
    if (!f) return;
    const body = document.getElementById('family-modal-body');
    const requested = state.requestedFamilies.has(f.id);
    body.innerHTML = `
      <div class="host-top" style="margin-bottom:1rem;">
        <div class="preview-avatar ${f.tone}">${f.avatar}</div>
        <div>
          <h2 id="family-modal-title" style="font-size:1.3rem;">${pick(f.name)}</h2>
          <div class="host-loc">📍 ${pick(f.city)} • ${t('verified')}</div>
        </div>
      </div>
      <p style="color:var(--text-muted);margin-bottom:1rem;">${pick(f.desc)}</p>
      <div class="doc-grid" style="gap:0.65rem;margin-bottom:1rem;">
        <div class="alert-box info" style="margin:0;"><strong>${state.lang === 'he' ? 'אווירה:' : 'Vibe:'}</strong> ${pick(f.atmosphere)}</div>
        <div class="alert-box info" style="margin:0;"><strong>${state.lang === 'he' ? 'ילדים:' : 'Kids:'}</strong> ${pick(f.kids)}</div>
        <div class="alert-box info" style="margin:0;"><strong>${state.lang === 'he' ? 'חיות מחמד:' : 'Pets:'}</strong> ${pick(f.pets)}</div>
        <div class="alert-box info" style="margin:0;"><strong>${state.lang === 'he' ? 'תחבורה:' : 'Transit:'}</strong> ${pick(f.transit)}</div>
      </div>
      <div class="modal-review">
        <strong>${state.lang === 'he' ? 'חוות דעת מחייל שהתארח:' : 'Review from a hosted soldier:'}</strong>
        <p style="margin-top:0.25rem;">${pick(f.review)}</p>
      </div>
      <div style="margin-top:1.25rem;display:flex;flex-wrap:wrap;gap:0.6rem;justify-content:flex-end;">
        <button class="btn btn-secondary" type="button" data-close-modal="family-modal">${state.lang === 'he' ? 'סגירה' : 'Close'}</button>
        <button class="btn btn-primary" type="button" data-request-family="${f.id}">
          ${requested ? (state.lang === 'he' ? '✓ פתיחת צ׳אט' : '✓ Open Chat') : (state.lang === 'he' ? 'שלח בקשת אירוח ופתח צ׳אט' : 'Send Request & Open Chat')}
        </button>
      </div>
    `;
    openModal('family-modal');
  }

  function requestFamily(id) {
    const f = window.HB_DATA.families.find((x) => x.id === id);
    if (!f) return;
    state.requestedFamilies.add(f.id);
    closeModal('family-modal');
    renderHosting();
    showToast(
      state.lang === 'he'
        ? `בקשת האירוח נשלחה אל ${pick(f.name)}! הצ׳אט פתוח.`
        : `Request sent to ${pick(f.name)}! Chat is ready.`
    );
    navigateTo('messages');
  }

  /* ==================== DONATIONS ==================== */
  function renderDonations() {
    const grid = document.getElementById('donations-grid');
    if (!grid) return;

    const list =
      state.activeDonationCat === 'all'
        ? state.donations
        : state.donations.filter((d) => d.cat === state.activeDonationCat);

    grid.innerHTML = list
      .map((d) => {
        const reserved = state.reservedDonations.has(d.id);
        return `
          <article class="donation-card">
            <div class="donation-thumb">
              <span aria-hidden="true">${d.icon}</span>
              <span class="chip">${pick(d.cond)}</span>
            </div>
            <div class="donation-body">
              <h3>${pick(d.title)}</h3>
              <p>${pick(d.desc)}</p>
              <div class="donation-foot">
                <span class="donation-city">📍 ${pick(d.city)}</span>
                <button class="btn ${reserved ? 'btn-secondary' : 'btn-primary'} btn-sm" type="button" data-reserve-donation="${d.id}">
                  ${reserved ? (state.lang === 'he' ? '✓ שמור עבורך' : '✓ Reserved') : (state.lang === 'he' ? 'תיאום איסוף' : 'Claim item')}
                </button>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  /* ==================== CHAT ==================== */
  function renderChat() {
    const threadsEl = document.getElementById('chat-threads');
    const msgsEl = document.getElementById('chat-messages');
    const promptsEl = document.getElementById('quick-prompts');
    if (!threadsEl || !msgsEl) return;

    const active = state.threads.find((th) => th.id === state.activeThreadId) || state.threads[0];
    state.activeThreadId = active.id;

    threadsEl.innerHTML = state.threads
      .map((th) => {
        const lastMsg = th.messages[th.messages.length - 1];
        return `
          <button class="chat-thread-btn ${th.id === active.id ? 'active' : ''}" type="button" data-thread-id="${th.id}">
            <div class="preview-avatar ${th.tone}" style="width:40px;height:40px;font-size:0.95rem;">${th.avatar}</div>
            <div style="min-width:0;">
              <strong>${pick(th.name)}</strong>
              <small>${lastMsg ? pick(lastMsg.text) : ''}</small>
            </div>
          </button>
        `;
      })
      .join('');

    const peerAvatar = document.getElementById('chat-peer-avatar');
    peerAvatar.className = `preview-avatar ${active.tone}`;
    peerAvatar.textContent = active.avatar;
    document.getElementById('chat-peer-name').textContent = pick(active.name);
    document.getElementById('chat-peer-status').textContent = pick(active.status);

    msgsEl.innerHTML = active.messages
      .map(
        (m) => `
          <div class="msg-bubble ${m.from}">
            ${pick(m.text)}
            <span class="msg-time">${m.time}</span>
          </div>
        `
      )
      .join('');
    msgsEl.scrollTop = msgsEl.scrollHeight;

    promptsEl.innerHTML = window.HB_DATA.quickPrompts[state.lang]
      .map((p) => `<button type="button" class="prompt-chip" data-quick-prompt="${p}">${p}</button>`)
      .join('');
  }

  function sendChatMessage(text) {
    const clean = text.trim();
    if (!clean) return;
    const active = state.threads.find((th) => th.id === state.activeThreadId);
    if (!active) return;

    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    active.messages.push({ from: 'outgoing', text: { he: clean, en: clean }, time });
    renderChat();

    setTimeout(() => {
      active.messages.push({
        from: 'incoming',
        text: {
          he: 'תודה על ההודעה! אין שום בעיה, נשמח לתאם הכל בנוחות 😊',
          en: 'Thanks for letting us know! Totally fine, happy to coordinate smoothly 😊',
        },
        time,
      });
      renderChat();
    }, 650);
  }

  /* ==================== DEPTH SCENARIOS SIMULATOR ==================== */
  function renderScenario() {
    const host = document.getElementById('scenario-playground');
    if (!host) return;
    const scen = window.HB_DATA.depthScenarios[state.activeScenarioKey];
    const step = scen.steps[state.scenarioStep];

    const stepperHtml = scen.steps
      .map((s, idx) => {
        let cls = 'step-node';
        if (idx === state.scenarioRejectedStep) cls += ' rejected';
        else if (idx < state.scenarioStep) cls += ' done';
        else if (idx === state.scenarioStep) cls += ' current';
        return `<div class="${cls}"><div class="step-idx">${idx + 1}</div><div>${pick(s.short)}</div></div>`;
      })
      .join('');

    const altAlert = state.scenarioAltBanner
      ? `<div class="alert-box warn">${state.scenarioAltBanner}</div>`
      : '';
    const infoAlert = step.info ? `<div class="alert-box info">${pick(step.info)}</div>` : '';
    const successAlert = step.success
      ? `<div class="alert-box success">${state.lang === 'he' ? '🎉 התרחיש הושלם בהצלחה!' : '🎉 Scenario completed successfully!'}</div>`
      : '';

    const isFirst = state.scenarioStep === 0;
    const isLast = state.scenarioStep === scen.steps.length - 1;

    host.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.75rem;margin-bottom:1.25rem;">
        <h2 style="font-size:1.25rem;">${pick(scen.title)}</h2>
        <span class="chip sage">${state.lang === 'he' ? `שלב ${state.scenarioStep + 1} מתוך ${scen.steps.length}` : `Step ${state.scenarioStep + 1} of ${scen.steps.length}`}</span>
      </div>
      <div class="stepper">${stepperHtml}</div>
      <div class="scenario-body">
        ${altAlert}
        ${successAlert}
        <h3>${pick(step.heading)}</h3>
        <p>${pick(step.body)}</p>
        ${infoAlert}
        ${
          step.hasAlt
            ? `<button class="btn btn-secondary btn-sm" type="button" id="trigger-alt-btn">⚠️ ${pick(step.altLabel)}</button>`
            : ''
        }
      </div>
      <div class="scenario-controls">
        <button class="btn btn-ghost" type="button" id="scen-reset-btn">${state.lang === 'he' ? 'התחל מחדש' : 'Restart'}</button>
        <div class="scenario-controls-group">
          <button class="btn btn-secondary" type="button" id="scen-prev-btn" ${isFirst ? 'disabled' : ''}>${state.lang === 'he' ? '→ הקודם' : '← Previous'}</button>
          <button class="btn btn-primary" type="button" id="scen-next-btn" ${isLast ? 'disabled' : ''}>
            ${isLast ? (state.lang === 'he' ? 'הושלם ✓' : 'Done ✓') : (state.lang === 'he' ? 'הבא ←' : 'Next →')}
          </button>
        </div>
      </div>
    `;

    document.getElementById('scen-prev-btn')?.addEventListener('click', () => {
      if (state.scenarioStep > 0) {
        state.scenarioStep -= 1;
        state.scenarioAltBanner = null;
        state.scenarioRejectedStep = null;
        renderScenario();
      }
    });
    document.getElementById('scen-next-btn')?.addEventListener('click', () => {
      if (state.scenarioStep < scen.steps.length - 1) {
        state.scenarioStep += 1;
        state.scenarioAltBanner = null;
        state.scenarioRejectedStep = null;
        renderScenario();
      }
    });
    document.getElementById('scen-reset-btn')?.addEventListener('click', () => {
      state.scenarioStep = 0;
      state.scenarioAltBanner = null;
      state.scenarioRejectedStep = null;
      renderScenario();
    });
    document.getElementById('trigger-alt-btn')?.addEventListener('click', () => {
      state.scenarioRejectedStep = state.scenarioStep;
      state.scenarioAltBanner = pick(step.altMessage);
      state.scenarioStep = step.altTargetStep;
      showToast(state.lang === 'he' ? 'הופעל מסלול אלטרנטיבי — חזרה לשלב 3' : 'Alternative path triggered — returned to step 3');
      renderScenario();
    });
  }

  /* ==================== RESEARCH & PART B ==================== */
  function renderResearchSections() {
    // Use cases
    const ucGrid = document.getElementById('usecases-grid');
    if (ucGrid) {
      ucGrid.innerHTML = window.HB_DATA.useCases
        .map(
          (uc) => `
          <article class="usecase-card">
            <h3>${pick(uc.title)}</h3>
            <ol class="usecase-steps">
              ${uc.steps[state.lang].map((st) => `<li>${st}</li>`).join('')}
            </ol>
            <div class="usecase-alt">
              <strong>${state.lang === 'he' ? 'אלטרנטיבה:' : 'Alternative:'}</strong>
              ${pick(uc.alt)}
            </div>
          </article>
        `
        )
        .join('');
    }

    // Survey bars
    const sBars = document.getElementById('survey-soldiers-bars');
    if (sBars) {
      sBars.innerHTML = window.HB_DATA.surveySoldiers
        .map(
          (row) => `
          <div>
            <div class="bar-row-head"><span>${pick(row.label)}</span><span>${row.pct}%</span></div>
            <div class="bar-track"><div class="bar-fill" style="width:${row.pct}%"></div></div>
          </div>
        `
        )
        .join('');
    }

    const fBars = document.getElementById('survey-families-bars');
    if (fBars) {
      fBars.innerHTML = window.HB_DATA.surveyFamilies
        .map(
          (row) => `
          <div>
            <div class="bar-row-head"><span>${pick(row.label)}</span><span>${row.pct}%</span></div>
            <div class="bar-track"><div class="bar-fill warm" style="width:${row.pct}%"></div></div>
          </div>
        `
        )
        .join('');
    }

    // Personas
    const pGrid = document.getElementById('personas-grid');
    if (pGrid) {
      pGrid.innerHTML = window.HB_DATA.personas
        .map(
          (p) => `
          <article class="persona-card">
            <div class="persona-head">
              <div class="preview-avatar ${p.tone}">${p.avatar}</div>
              <div>
                <h3>${pick(p.name)}</h3>
                <small class="muted">${pick(p.role)}</small>
              </div>
            </div>
            <p>${pick(p.bio)}</p>
            <div class="persona-need">${pick(p.need)}</div>
          </article>
        `
        )
        .join('');
    }

    // Competitor Table
    const compTable = document.getElementById('competitor-table');
    if (compTable) {
      const cols =
        state.lang === 'he'
          ? ['שם העמותה', 'אירוח משפחות', 'סיוע ברהיטים', 'סיוע בארוחות', 'מוצרי חשמל', 'ליווי נהיגה', 'סיוע לדירות']
          : ['Organization', 'Family Hosting', 'Furniture', 'Meals', 'Appliances', 'Driving / Rides', 'Housing Support'];
      const mark = (v) => (v ? '<span class="check-yes">✓</span>' : '<span class="check-no">—</span>');
      compTable.innerHTML = `
        <thead><tr>${cols.map((c) => `<th>${c}</th>`).join('')}</tr></thead>
        <tbody>
          ${window.HB_DATA.competitors
            .map(
              (c) => `
              <tr class="${c.highlight ? 'highlight-row' : ''}">
                <td>${pick(c.name)}</td>
                <td>${mark(c.hosting)}</td>
                <td>${mark(c.furniture)}</td>
                <td>${mark(c.meals)}</td>
                <td>${mark(c.appliances)}</td>
                <td>${mark(c.driving)}</td>
                <td>${mark(c.housing)}</td>
              </tr>
            `
            )
            .join('')}
        </tbody>
      `;
    }

    // Usability Improvements
    const impList = document.getElementById('improvements-list');
    if (impList) {
      impList.innerHTML = window.HB_DATA.improvements
        .map(
          (i) => `
          <div class="improvement-item">
            <div class="imp-num">${i.num}</div>
            <div>
              <strong>${pick(i.title)}</strong>
              <p class="muted">${pick(i.desc)}</p>
            </div>
            <span class="verified-chip">${pick(i.badge)}</span>
          </div>
        `
        )
        .join('');
    }
  }

  /* ==================== MODALS & ROLE ==================== */
  function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.hidden = false;
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.hidden = true;
  }

  function updateRoleBadge() {
    const map = {
      soldier: { dot: 'ל', key: 'role_soldier_short' },
      family: { dot: 'י', key: 'role_family_short' },
      donor: { dot: 'מ', key: 'role_donor_short' },
      welfare: { dot: 'ת', key: 'role_welfare_short' },
    };
    const info = map[state.role] || map.soldier;
    document.getElementById('active-role-dot').textContent = info.dot;
    document.getElementById('active-role-label').textContent = t(info.key);
  }

  function renderAllDynamic() {
    renderHosting();
    renderDonations();
    renderChat();
    renderScenario();
    renderResearchSections();
  }

  /* ==================== EVENT WIRING ==================== */
  function bindEvents() {
    document.body.addEventListener('click', (e) => {
      const navBtn = e.target.closest('[data-nav]');
      if (navBtn) {
        e.preventDefault();
        navigateTo(navBtn.dataset.nav);
        return;
      }

      const scenOpen = e.target.closest('[data-open-scenario]');
      if (scenOpen) {
        openScenario(scenOpen.dataset.openScenario);
        return;
      }

      const scenTab = e.target.closest('[data-scenario-tab]');
      if (scenTab) {
        openScenario(scenTab.dataset.scenarioTab);
        return;
      }

      const famDetail = e.target.closest('[data-family-detail]');
      if (famDetail) {
        openFamilyModal(famDetail.dataset.familyDetail);
        return;
      }

      const famReq = e.target.closest('[data-request-family]');
      if (famReq) {
        requestFamily(famReq.dataset.requestFamily);
        return;
      }

      const reserveBtn = e.target.closest('[data-reserve-donation]');
      if (reserveBtn) {
        const id = reserveBtn.dataset.reserveDonation;
        if (state.reservedDonations.has(id)) {
          state.reservedDonations.delete(id);
        } else {
          state.reservedDonations.add(id);
          showToast(state.lang === 'he' ? 'הפריט נשמר עבורך! אפשר לתאם איסוף בצ׳אט.' : 'Item reserved! You can arrange pickup in Chat.');
        }
        renderDonations();
        return;
      }

      const threadBtn = e.target.closest('[data-thread-id]');
      if (threadBtn) {
        state.activeThreadId = threadBtn.dataset.threadId;
        renderChat();
        return;
      }

      const promptBtn = e.target.closest('[data-quick-prompt]');
      if (promptBtn) {
        sendChatMessage(promptBtn.dataset.quickPrompt);
        return;
      }

      const closeBtn = e.target.closest('[data-close-modal]');
      if (closeBtn) {
        closeModal(closeBtn.dataset.closeModal);
        return;
      }

      if (e.target.classList.contains('modal-backdrop')) {
        e.target.hidden = true;
      }
    });

    // Escape closes modals
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.modal-backdrop').forEach((m) => (m.hidden = true));
      }
    });

    // Language switcher
    document.getElementById('lang-toggle')?.addEventListener('click', () => {
      applyLanguage(state.lang === 'he' ? 'en' : 'he');
    });

    // High contrast toggle
    document.getElementById('contrast-toggle')?.addEventListener('click', () => {
      document.documentElement.classList.toggle('high-contrast');
      showToast(
        document.documentElement.classList.contains('high-contrast')
          ? (state.lang === 'he' ? 'מצב ניגודיות גבוהה הופעל' : 'High contrast enabled')
          : (state.lang === 'he' ? 'מצב ניגודיות רגיל' : 'Standard contrast')
      );
    });

    // Mobile menu
    document.getElementById('mobile-menu-btn')?.addEventListener('click', () => {
      const mobileNav = document.getElementById('mobile-nav');
      const btn = document.getElementById('mobile-menu-btn');
      const willOpen = mobileNav.hidden;
      mobileNav.hidden = !willOpen;
      btn.setAttribute('aria-expanded', String(willOpen));
    });

    // Profile modal
    document.getElementById('profile-btn')?.addEventListener('click', () => openModal('profile-modal'));
    document.getElementById('role-options')?.addEventListener('click', (e) => {
      const opt = e.target.closest('[data-role]');
      if (!opt) return;
      state.role = opt.dataset.role;
      document.querySelectorAll('.role-option').forEach((o) => o.classList.toggle('active', o === opt));
      updateRoleBadge();
      closeModal('profile-modal');
      showToast(state.lang === 'he' ? `מצב תצוגה הוחלף ל: ${t(`role_${state.role}_short`)}` : `Switched view to: ${t(`role_${state.role}_short`)}`);
    });

    // Hosting filters
    [
      'filter-search',
      'filter-region',
      'filter-kashrut',
      'filter-shabbat',
      'filter-lang',
      'filter-lastminute',
      'filter-ride',
      'filter-friend',
      'filter-veg',
      'filter-lgbtq',
      'filter-laundry',
    ].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener(el.type === 'search' ? 'input' : 'change', renderHosting);
    });

    document.getElementById('reset-filters')?.addEventListener('click', () => {
      document.getElementById('filter-search').value = '';
      ['filter-region', 'filter-kashrut', 'filter-shabbat', 'filter-lang'].forEach((id) => {
        document.getElementById(id).value = 'all';
      });
      ['filter-lastminute', 'filter-ride', 'filter-friend', 'filter-veg', 'filter-lgbtq', 'filter-laundry'].forEach((id) => {
        document.getElementById(id).checked = false;
      });
      renderHosting();
    });

    // Donation category tabs
    document.getElementById('donation-category-tabs')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cat]');
      if (!btn) return;
      state.activeDonationCat = btn.dataset.cat;
      document.querySelectorAll('#donation-category-tabs .tab-pill').forEach((p) => p.classList.toggle('active', p === btn));
      renderDonations();
    });

    // Open & submit donation modal
    document.getElementById('open-donate-modal')?.addEventListener('click', () => openModal('donate-modal'));
    document.getElementById('donate-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const title = document.getElementById('don-title').value.trim();
      const cat = document.getElementById('don-cat').value;
      const city = document.getElementById('don-city').value.trim();
      const cond = document.getElementById('don-condition').value;
      const desc = document.getElementById('don-desc').value.trim();
      const iconMap = { appliances: '🔌', furniture: '🪑', kitchen: '🍽️', textiles: '🛏️' };
      state.donations.unshift({
        id: `d_${Date.now()}`,
        icon: iconMap[cat] || '📦',
        cat,
        title: { he: title, en: title },
        city: { he: city, en: city },
        cond: cond === 'new' ? { he: 'חדש / כמעט חדש', en: 'New / Like new' } : { he: 'מצב מצוין', en: 'Great condition' },
        desc: { he: desc || 'זמין לאיסוף מיידי.', en: desc || 'Available for immediate pickup.' },
      });
      e.target.reset();
      closeModal('donate-modal');
      state.activeDonationCat = 'all';
      document.querySelectorAll('#donation-category-tabs .tab-pill').forEach((p) => p.classList.toggle('active', p.dataset.cat === 'all'));
      renderDonations();
      showToast(state.lang === 'he' ? 'התרומה פורסמה בהצלחה ללוח!' : 'Donation posted to the board!');
    });

    // Chat send
    document.getElementById('chat-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('chat-input');
      sendChatMessage(input.value);
      input.value = '';
    });

    // Video call modal
    document.getElementById('video-call-btn')?.addEventListener('click', () => openModal('video-modal'));

    // Research sub-tabs
    document.getElementById('research-tabs')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-rtab]');
      if (!btn) return;
      const target = btn.dataset.rtab;
      document.querySelectorAll('#research-tabs .tab-pill').forEach((p) => p.classList.toggle('active', p === btn));
      document.querySelectorAll('.rtab-panel').forEach((panel) => panel.classList.toggle('active', panel.id === `rtab-${target}`));
    });
  }

  /* ==================== INIT ==================== */
  document.addEventListener('DOMContentLoaded', () => {
    bindEvents();
    applyLanguage(state.lang);
  });
})();
