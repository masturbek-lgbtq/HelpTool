/* ==========================================================================
   Личный помощник v4.0 — Complete Interactive Personal OS Frontend
   ========================================================================== */

(function () {
  'use strict';

  const state = {
    view: 'today',
    selectedDate: '',
    planScope: 'all', // 'all' | 'personal' | 'work'
    radarPeriod: 'week', // 'week' | 'month'
    radarData: null,
    calendarYm: '',
    calendarData: null,
    mediaTab: 'all', // 'all' | 'movie' | 'series' | 'anime' | 'book'
    mediaViewMode: 'grid', // 'grid' | 'tierlist'
    mediaSearch: '',
    sleepKind: 'main', // 'main' | 'nap'
    sleepDays: 7,
    sleepData: null,
    activeProjectId: 0,
    dashboard: null,
    lastDataVersion: 0,
    posterSearchResults: [],
    pickedPoster: null,
  };

  const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const MONTHS_NOM = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
  const WEEKDAYS_LONG = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];
  const CAT_META = {
    work: { label: 'Работа', color: '#22c55e' },
    video: { label: 'Видео', color: '#a855f7' },
    social: { label: 'Общение', color: '#38bdf8' },
    gaming: { label: 'Игры', color: '#f43f5e' },
    other: { label: 'Другое', color: '#71717a' },
  };
  const STATUS_META = {
    focus: { label: 'В фокусе', cls: 'badge-green' },
    active: { label: 'Активный', cls: 'badge-blue' },
    backlog: { label: 'В очереди', cls: 'badge-amber' },
    done: { label: 'Завершён', cls: '' },
  };

  // ================= HELPERS =================

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtDurSec(sec) {
    const mins = Math.round((Number(sec) || 0) / 60);
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h > 0 && m > 0) return `${h} ч ${m} мин`;
    if (h > 0) return `${h} ч`;
    return `${m} мин`;
  }

  function fmtDurMin(mins) {
    const t = Math.round(Number(mins) || 0);
    const h = Math.floor(t / 60);
    const m = t % 60;
    if (h > 0 && m > 0) return `${h} ч ${m} мин`;
    if (h > 0) return `${h} ч`;
    return `${m} мин`;
  }

  function fmtDateRu(dateStr) {
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || '';
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return `${WEEKDAYS_LONG[dt.getDay()]}, ${d} ${MONTHS_GEN[m - 1]}`;
  }

  function owlSlotToClock(slotIdx, owlStartHour) {
    const totalMin = ((slotIdx * 30) + owlStartHour * 60) % 1440;
    const hh = Math.floor(totalMin / 60);
    const mm = totalMin % 60;
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }

  let toastTimer = 0;
  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
  }
  window.v4Toast = showToast;

  async function apiGet(url) {
    const r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  }

  async function apiPost(url, body = {}) {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const j = await r.json();
    if (!r.ok || j.ok === false) throw new Error(j.error || `HTTP ${r.status}`);
    return j;
  }

  // ================= MODAL SYSTEM =================

  function openModal(html) {
    const bd = document.getElementById('modalBackdrop');
    const card = document.getElementById('modalCard');
    card.innerHTML = html;
    bd.classList.add('open');
  }

  function closeModal() {
    document.getElementById('modalBackdrop').classList.remove('open');
    document.getElementById('modalCard').innerHTML = '';
  }

  // ================= THEME, MEDIA PILL & COMPANION SYNC =================

  function applyThemeAndMedia(d) {
    const settings = d.settings || {};
    const media = d.liveMedia || {};

    // Media pill
    const titleEl = document.getElementById('mediaTitle');
    const artistEl = document.getElementById('mediaArtist');
    const coverEl = document.getElementById('mediaCover');
    const playBtn = document.getElementById('mediaPlayBtn');

    if (media.title) {
      titleEl.textContent = media.title;
      artistEl.textContent = media.artist || media.app || 'Сейчас играет';
      playBtn.textContent = media.status === 'Playing' ? '⏸' : '▶';
      if (media.cover_data) {
        coverEl.innerHTML = `<img src="${esc(media.cover_data)}" alt="Обложка" />`;
      } else {
        coverEl.textContent = '♫';
      }
    } else {
      titleEl.textContent = 'Музыка на паузе';
      artistEl.textContent = d.music?.topTrack ? `Трек месяца: ${d.music.topTrack.title}` : 'Подстраивает цвет фона';
      playBtn.textContent = '⏯';
      coverEl.textContent = '♫';
    }

    // Theme mode: Adaptive (from track accent) vs Preserved 25 Classic Wallpapers
    const themeMode = settings.theme_mode || 'adaptive';
    const wallEl = document.getElementById('wallpaperLayer');
    if (themeMode === 'wallpaper' && Array.isArray(window.V4_WALLPAPER_SKINS)) {
      const skin = window.V4_WALLPAPER_SKINS.find((s) => s.id === settings.wallpaper_skin_id) || window.V4_WALLPAPER_SKINS[0];
      if (skin) {
        document.body.classList.add('wallpaper-mode');
        wallEl.style.backgroundImage = `url('${skin.img}')`;
        const acc = skin.colors?.pink || '#7fa650';
        document.documentElement.style.setProperty('--accent-tint', acc);
        document.documentElement.style.setProperty('--accent', acc);
      }
    } else {
      document.body.classList.remove('wallpaper-mode');
      wallEl.style.backgroundImage = '';
      const tint = (media.title && media.accent_hex) ? media.accent_hex : '#6d7c47';
      document.documentElement.style.setProperty('--accent-tint', tint);
      document.documentElement.style.setProperty('--accent', (media.title && media.accent_hex) ? tint : '#86b859');
    }

    // Companion stage visibility & character
    const compEnabled = settings.companion_enabled !== '0';
    document.body.classList.toggle('companion-hidden', !compEnabled);

    const compBtn = document.getElementById('toggleCompanionBtn');
    const compDot = document.getElementById('companionDot');
    const compLbl = document.getElementById('companionBtnLabel');
    const comp = d.companion || {};
    const compId = settings.companion_id || 'teto';

    compBtn.classList.toggle('active', compEnabled);
    compDot.style.background = compEnabled ? (comp.accent || '#ef4444') : '#52525b';
    compLbl.textContent = compEnabled ? (compId === 'custom_vrm' ? '3D VRM' : (comp.shortName || 'Тэто')) : 'Компаньон выкл';

    // Speech bubble
    document.getElementById('speechAuthorName').textContent = compId === 'custom_vrm' ? 'Твоя 3D-модель' : (comp.name || 'Касане Тэто');
    document.getElementById('speechText').textContent = comp.bubble || '';
    const bo = d.blackout || {};
    const badgeEl = document.getElementById('speechWorkBadge');
    if (bo.currentStatus === 'off') {
      badgeEl.textContent = `⚡ Нет света (${bo.group})`;
      badgeEl.style.background = 'rgba(239,68,68,0.16)';
      badgeEl.style.color = '#991b1b';
    } else if (bo.currentStatus === 'light') {
      badgeEl.textContent = `☀ Свет есть (${bo.group})`;
      badgeEl.style.background = 'rgba(34,197,94,0.18)';
      badgeEl.style.color = '#14532d';
    } else {
      badgeEl.textContent = `Работа: ${fmtDurSec(d.activity?.byCategory?.work || 0)}`;
      badgeEl.style.background = 'rgba(0,0,0,0.08)';
      badgeEl.style.color = '#272b34';
    }

    // Switcher chips
    document.querySelectorAll('#companionSwitcher .char-chip[data-char]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.char === compId);
    });

    if (window.v4CompanionStage && compEnabled) {
      window.v4CompanionStage.applyCompanion(compId, settings.companion_vrm_file || '', settings.eco_fps_30 !== '0');
    }
  }

  // ================= DATA LOADING =================

  async function loadDashboard(silent = false) {
    try {
      const q = state.selectedDate ? `?date=${encodeURIComponent(state.selectedDate)}` : '';
      const d = await apiGet(`/api/dashboard${q}`);
      state.dashboard = d;
      state.lastDataVersion = d.dataVersion || 0;
      if (!state.selectedDate) state.selectedDate = d.owlDate;
      if (!state.calendarYm) state.calendarYm = d.owlDate.slice(0, 7);
      if (!state.activeProjectId && d.projects?.length) state.activeProjectId = d.projects[0].id;

      applyThemeAndMedia(d);
      if (!silent) {
        renderCurrentView();
      } else {
        // Gentle re-render only if no input/textarea is currently focused
        const activeTag = document.activeElement?.tagName;
        const modalOpen = document.getElementById('modalBackdrop').classList.contains('open');
        if (!modalOpen && activeTag !== 'INPUT' && activeTag !== 'TEXTAREA' && activeTag !== 'SELECT') {
          renderCurrentView();
        }
      }
    } catch (err) {
      if (!silent) {
        document.getElementById('viewRoot').innerHTML = `<div class="card">Не удалось связаться с локальным сервисом: ${esc(err.message)}</div>`;
      }
    }
  }
  window.v4RefreshDashboard = () => loadDashboard(false);

  async function switchView(viewName) {
    state.view = viewName;
    document.querySelectorAll('#topNavPills .nav-pill, #menuPopover .menu-item').forEach((el) => {
      el.classList.toggle('active', el.dataset.view === viewName);
    });
    document.getElementById('menuPopover').classList.remove('open');

    if (viewName === 'stats' && !state.radarData) {
      state.radarData = state.dashboard?.radarWeek || (await apiGet(`/api/radar?period=${state.radarPeriod}&date=${state.selectedDate}`));
    }
    if (viewName === 'calendar') {
      state.calendarData = await apiGet(`/api/calendar?ym=${encodeURIComponent(state.calendarYm || state.selectedDate.slice(0, 7))}`);
    }
    if (viewName === 'diary') {
      state.sleepData = await apiGet(`/api/sleep/range?days=${state.sleepDays}&date=${encodeURIComponent(state.selectedDate)}`);
    }
    renderCurrentView();
    document.getElementById('mainScroll').scrollTop = 0;
  }

  // ================= VIEW DISPATCHER =================

  function renderCurrentView() {
    const d = state.dashboard;
    if (!d) return;
    const root = document.getElementById('viewRoot');
    if (state.view === 'today') root.innerHTML = renderTodayView(d);
    else if (state.view === 'activity') root.innerHTML = renderActivityView(d);
    else if (state.view === 'projects') root.innerHTML = renderProjectsView(d);
    else if (state.view === 'stats') root.innerHTML = renderStatsView(d);
    else if (state.view === 'calendar') root.innerHTML = renderCalendarView(d);
    else if (state.view === 'media') root.innerHTML = renderMediaView(d);
    else if (state.view === 'diary') root.innerHTML = renderDiaryView(d);
    else if (state.view === 'chat') root.innerHTML = renderChatView(d);
    bindViewHandlers();
  }

  // ================= SCREEN 1: TODAY + BLACKOUT 47.1 + HOURLY SCHEDULE =================

  function blockHasBlackoutConflict(block, blackout) {
    if (!blackout?.halfHours) return false;
    const a = Math.max(0, Math.floor(block.start_min / 30));
    const b = Math.min(48, Math.ceil(block.end_min / 30));
    for (let i = a; i < b; i++) {
      if (blackout.halfHours[i] === 'off') return true;
    }
    return false;
  }

  function renderTodayView(d) {
    const bo = d.blackout || {};
    const owlStart = d.owlStartHour ?? 6;
    const blocks = d.timeBlocks || [];
    const conflictCount = blocks.filter((b) => !b.is_done && blockHasBlackoutConflict(b, bo)).length;

    // Week ribbon
    const weekHtml = (d.weekRibbon || []).map((wd) => `
      <button class="week-day-btn ${wd.isToday ? 'today' : ''} ${wd.isSelected ? 'selected' : ''}" data-pick-date="${wd.date}">
        <span class="week-day-name">${wd.dayShort}</span>
        <span class="week-day-num tabular">${wd.dayNum}</span>
      </button>
    `).join('');

    // 24 hour labels for owl day (06 .. 05)
    let hoursHtml = '';
    for (let i = 0; i < 24; i++) {
      const h = (owlStart + i) % 24;
      hoursHtml += `<span class="tabular">${String(h).padStart(2, '0')}</span>`;
    }

    // 48 clickable 30-min blackout cells
    const cellsHtml = (bo.halfHours || new Array(48).fill('unknown')).map((st, idx) => {
      const c1 = owlSlotToClock(idx, owlStart);
      const c2 = owlSlotToClock(idx + 1, owlStart);
      const lbl = st === 'off' ? 'Отключение света' : st === 'light' ? 'Свет есть' : st === 'maybe' ? 'Возможно отключение' : 'Нет данных';
      return `<div class="bo-cell ${st}" data-toggle-bo="${idx}" title="${c1}–${c2} · ${lbl} (клик — переключить)"></div>`;
    }).join('');

    const nowLinePct = d.owlDate === d.todayOwl ? ((d.nowOwlMin / 1440) * 100).toFixed(2) : -1;

    // Time blocks on visual track
    const trackBlocksHtml = blocks.map((b) => {
      const left = ((b.start_min / 1440) * 100).toFixed(2);
      const width = Math.max(3.5, (((b.end_min - b.start_min) / 1440) * 100)).toFixed(2);
      const conf = !b.is_done && blockHasBlackoutConflict(b, bo);
      return `
        <div class="time-block-pill ${conf ? 'conflict' : ''} ${b.is_done ? 'done' : ''}"
             style="left:${left}%; width:${width}%; background:${esc(b.color || '#22c55e')}cc;"
             data-toggle-block="${b.id}"
             title="${b.start_clock}–${b.end_clock} · ${esc(b.title)}${conf ? ' (Попадает на отключение!)' : ''}">
          <span>${esc(b.title)}</span>
          <span class="tabular" style="opacity:0.88; font-size:10.5px;">${b.start_clock}–${b.end_clock}</span>
        </div>
      `;
    }).join('');

    const blocksListHtml = blocks.length
      ? blocks.map((b) => {
          const conf = !b.is_done && blockHasBlackoutConflict(b, bo);
          return `
            <div class="block-chip ${conf ? 'conflict' : ''} ${b.is_done ? 'done' : ''}">
              <button class="check-circle ${b.is_done ? 'checked' : ''}" data-toggle-block="${b.id}">✓</button>
              <span class="dot" style="background:${esc(b.color || '#22c55e')}"></span>
              <strong class="tabular">${b.start_clock}–${b.end_clock}</strong>
              <span>${esc(b.title)}</span>
              ${conf ? `<span class="badge badge-red">Без света</span>` : ''}
              <button class="btn-ghost btn-danger" style="height:20px; padding:0 5px;" data-del-block="${b.id}" title="Удалить блок">×</button>
            </div>
          `;
        }).join('')
      : `<button class="btn-secondary" id="quickOwlShiftBtn">+ Поставить смену совы: 16:00–21:00 Видео и сценарии</button>`;

    let lightWindowsHtml = '';
    if ((bo.lightWindows || []).length) {
      lightWindowsHtml = bo.lightWindows.map((w) => `<span class="badge badge-green tabular">${w.startClock}–${w.endClock} (${fmtDurMin(w.durationMin)})</span>`).join('');
    } else if (bo.rawTomorrow?.slots?.length) {
      const tomWins = bo.rawTomorrow.slots
        .filter((s) => s.type === 'NotPlanned' && (Number(s.end) - Number(s.start)) >= 60)
        .map((s) => {
          const f = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
          const e = Number(s.end) === 1440 ? '00:00' : f(Number(s.end));
          return `<span class="badge badge-green tabular">${f(Number(s.start))}–${e} (${fmtDurMin(Number(s.end) - Number(s.start))})</span>`;
        }).join('');
      lightWindowsHtml = tomWins
        ? `<span class="card-sub">на ${esc(bo.rawTomorrow.date_str.slice(5))}:</span> ${tomWins}`
        : `<span class="card-sub">Нажми «Обновить» или отметь слоты кликом</span>`;
    } else {
      lightWindowsHtml = `<span class="card-sub">Нажми «Обновить» или отметь слоты кликом</span>`;
    }

    // Plans filtered by scope
    const filterScope = (arr) => state.planScope === 'all' ? arr : arr.filter((p) => (p.scope || 'personal') === state.planScope);
    const todayPlans = filterScope(d.plans?.today || []);
    const overduePlans = filterScope(d.plans?.overdue || []);

    const renderPlanItem = (p, isOverdue = false) => `
      <div class="plan-row ${p.is_done ? 'done' : ''}">
        <button class="check-circle ${p.is_done ? 'checked' : ''}" data-toggle-plan="${p.id}">✓</button>
        <span class="plan-title">${esc(p.title)}</span>
        ${p.scope === 'work' ? '<span class="badge badge-blue">Работа</span>' : ''}
        ${isOverdue ? `<span class="badge badge-red tabular">${esc(p.plan_date.slice(5))}</span>` : ''}
        ${p.remind_time ? `<span class="plan-meta tabular">${esc(p.remind_time)}</span>` : ''}
        <button class="row-del" data-del-plan="${p.id}" title="Удалить">×</button>
      </div>
    `;

    // Habits 7-day grid
    const habits = d.habitsWeek?.habits || [];
    const habitsHtml = habits.length
      ? habits.map((h) => `
          <div class="habit-row">
            <span class="habit-name" title="${esc(h.title)}">${esc(h.title)}</span>
            <div class="habit-days">
              ${h.days.map((day) => `
                <button class="hday-btn ${day.isToday ? 'today' : ''} ${day.done ? 'done' : ''}"
                        data-toggle-habit="${h.id}" data-habit-date="${day.date}"
                        title="${day.label} (${day.date})">${day.label}</button>
              `).join('')}
            </div>
            <button class="row-del" data-del-habit="${h.id}" title="Удалить привычку">×</button>
          </div>
        `).join('')
      : `<div class="card-sub" style="padding:8px 2px;">Пока нет привычек — добавь первую выше (например, вода, прогулка, чтение).</div>`;

    // Right Column: Day Summary (NO XP / Levels!)
    const sleepMain = d.sleep?.todayMain;
    const sleepTxt = sleepMain ? fmtDurMin(sleepMain.duration_min) : 'Не записан';
    const sleepSub = sleepMain ? (sleepMain.confirmed ? `${sleepMain.bed_time} → ${sleepMain.wake_time}` : `Авто: ${sleepMain.bed_time} → ${sleepMain.wake_time} (подтвердить)`) : 'Нажми, чтобы записать';
    const moodTxt = d.mood ? `${d.mood.score} / 10` : '—';
    const act = d.activity || {};
    const topTrack = d.music?.topTrack;
    const sphereToday = d.sphereToday || [];

    const boStatusBadge = bo.currentStatus === 'off'
      ? `<span class="badge badge-red">⚡ Сейчас нет света · ${esc(bo.group)}</span>`
      : bo.currentStatus === 'light'
      ? `<span class="badge badge-green">☀ Свет есть · ${esc(bo.group)}</span>`
      : `<span class="badge">Киев · Группа ${esc(bo.group || '1.1')}</span>`;

    return `
      <section class="today-head">
        <div>
          <h1 class="page-heading">${d.owlDate === d.todayOwl ? 'Сегодня' : fmtDateRu(d.owlDate)}</h1>
          <div class="page-meta">
            <span>${fmtDateRu(d.owlDate)}</span>
            <span>·</span>
            <span class="tabular">Сутки совы: ${String(owlStart).padStart(2, '0')}:00 → ${String(owlStart).padStart(2, '0')}:00</span>
            ${boStatusBadge}
          </div>
        </div>
        <div class="week-ribbon-wrap">
          <button class="week-nav-btn" data-shift-day="-7" title="Предыдущая неделя">‹</button>
          <div class="week-ribbon">${weekHtml}</div>
          <button class="week-nav-btn" data-shift-day="7" title="Следующая неделя">›</button>
        </div>
      </section>

      <!-- Hourly Work Schedule + Kyiv 47.1 Blackout Schedule -->
      <section class="card blackout-card">
        <div class="blackout-top">
          <div class="blackout-status-row">
            <div class="card-title">⚡ График дня и свет — ${esc(bo.address || 'Київ')} (${esc(bo.group || '1.1')})</div>
            ${bo.nextChangeLabel ? `<span class="badge badge-amber tabular">${esc(bo.nextChangeLabel)}</span>` : ''}
          </div>
          <div class="blackout-actions">
            <button class="btn-secondary" id="addBlockBtn">+ Блок часов</button>
            ${conflictCount > 0 ? `<button class="btn-primary" id="snapLightBtn">⚡ Подстроить под свет (${conflictCount})</button>` : `<button class="btn-secondary" id="snapLightBtn">⚡ Подстроить под свет</button>`}
            <button class="btn-secondary" id="pasteBlackoutBtn" title="Вставить экстренный график текстом из Telegram">📋 Текст</button>
            <button class="btn-secondary" id="syncBlackoutBtn" title="Обновить график света с Yasno">↻ ${esc(bo.group || 'Свет')}</button>
          </div>
        </div>

        <div class="strip-wrap">
          <div class="strip-hours">${hoursHtml}</div>
          <div class="blackout-strip">
            ${cellsHtml}
            ${nowLinePct >= 0 ? `<div class="strip-now-line" style="left:${nowLinePct}%;" title="Сейчас ${d.nowClock}"></div>` : ''}
          </div>
          <div class="blocks-track">
            ${trackBlocksHtml || `<div style="height:100%; display:flex; align-items:center; padding:0 12px; font-size:12px; color:var(--text-3);">Добавь рабочие блоки по часам — они наложатся прямо поверх графика света</div>`}
            ${nowLinePct >= 0 ? `<div class="strip-now-line" style="left:${nowLinePct}%;"></div>` : ''}
          </div>
        </div>

        <div class="blocks-list">${blocksListHtml}</div>

        <div class="light-windows-row">
          <span>Светлые окна:</span>
          ${lightWindowsHtml}
          <button class="btn-ghost" style="margin-left:auto;" data-shift-day="1" title="Посмотреть расписание на завтра">Следующий день →</button>
        </div>
      </section>

      <!-- 2-Column Video-Reference Bento -->
      <section class="bento-2col">
        <div class="bento-col">
          <!-- Plans Card -->
          <div class="card">
            <div class="card-header">
              <div class="card-title">План на день</div>
              <div class="segmented">
                <button class="seg-btn ${state.planScope === 'all' ? 'active' : ''}" data-plan-scope="all">Все</button>
                <button class="seg-btn ${state.planScope === 'personal' ? 'active' : ''}" data-plan-scope="personal">Личное</button>
                <button class="seg-btn ${state.planScope === 'work' ? 'active' : ''}" data-plan-scope="work">Работа</button>
              </div>
            </div>

            <form class="inline-add" id="quickPlanForm">
              <input class="input-field" id="quickPlanInput" placeholder="Добавить задачу на этот день…" autocomplete="off" />
              <button class="btn-secondary" type="submit">+</button>
            </form>

            ${overduePlans.length ? `
              <div style="margin-bottom:10px;">
                <div class="card-sub" style="margin-bottom:5px; color:#fca5a5;">Просроченные (${overduePlans.length})</div>
                <div class="plan-list">${overduePlans.map((p) => renderPlanItem(p, true)).join('')}</div>
              </div>
            ` : ''}

            <div class="plan-list">
              ${todayPlans.length ? todayPlans.map((p) => renderPlanItem(p, false)).join('') : `<div class="card-sub" style="padding:8px 2px;">На этот день задач пока нет.</div>`}
            </div>
          </div>

          <!-- Habits 7-day Card -->
          <div class="card">
            <div class="card-header">
              <div class="card-title">Привычки</div>
              <span class="card-sub">Неделя Пн–Вс</span>
            </div>
            <form class="inline-add" id="quickHabitForm">
              <input class="input-field" id="quickHabitInput" placeholder="Новая привычка (например, Зарядка 20 мин)…" autocomplete="off" />
              <button class="btn-secondary" type="submit">+</button>
            </form>
            <div class="habit-list">${habitsHtml}</div>
          </div>
        </div>

        <!-- Right Column: Day Summary -->
        <div class="bento-col">
          <div class="card">
            <div class="card-header">
              <div class="card-title">Сводка дня</div>
              <button class="btn-ghost" data-jump-view="diary">Дневник →</button>
            </div>

            <div class="summary-grid">
              <div class="stat-tile" style="cursor:pointer;" data-jump-view="diary">
                <div class="stat-label"><span>🌙 Сон</span></div>
                <div class="stat-value tabular">${sleepTxt}</div>
                <div class="stat-sub">${esc(sleepSub)}</div>
              </div>

              <div class="stat-tile" style="cursor:pointer;" id="quickMoodTile">
                <div class="stat-label"><span>✦ Настроение</span><span style="color:var(--accent);">Оценить</span></div>
                <div class="stat-value tabular">${moodTxt}</div>
                <div class="stat-sub">${d.mood?.note ? esc(d.mood.note) : 'Оценка самочувствия 1–10'}</div>
              </div>

              <div class="stat-tile" style="cursor:pointer;" data-jump-view="activity">
                <div class="stat-label"><span>🖥 Активность ПК</span></div>
                <div class="stat-value tabular">${fmtDurSec(act.activeSec || 0)}</div>
                <div class="stat-sub">Работа: ${fmtDurSec(act.byCategory?.work || 0)} · АФК: ${fmtDurSec(act.afkSec || 0)}</div>
              </div>

              <div class="stat-tile">
                <div class="stat-label"><span>♫ Прослушивания</span></div>
                <div class="stat-value tabular">${d.music?.todayCount || 0}</div>
                <div class="stat-sub">За месяц: ${d.music?.monthCount || 0} треков</div>
              </div>
            </div>

            <div class="track-month-card">
              <div class="track-month-art">
                ${topTrack?.cover_data ? `<img src="${esc(topTrack.cover_data)}" alt="Обложка" />` : '♫'}
              </div>
              <div style="min-width:0; flex:1;">
                <div class="card-sub">Трек месяца</div>
                <div style="font-weight:700; font-size:13.5px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                  ${topTrack ? esc(topTrack.title) : 'Включи Spotify или музыку на ПК'}
                </div>
                <div class="card-sub">${topTrack ? `${esc(topTrack.artist || '')} · ${topTrack.plays} просл.` : 'Статистика соберётся автоматически'}</div>
              </div>
            </div>
          </div>

          <!-- Sport / Hobby / Games quick log -->
          <div class="card">
            <div class="card-header">
              <div class="card-title">Спорт, хобби и игры</div>
              <button class="btn-secondary" id="addSphereBtn">+ Отметить</button>
            </div>
            <div class="plan-list">
              ${sphereToday.length
                ? sphereToday.map((s) => `
                    <div class="plan-row">
                      <span class="badge ${s.sphere === 'sport' ? 'badge-green' : s.sphere === 'hobby' ? 'badge-amber' : 'badge-blue'}">
                        ${s.sphere === 'sport' ? 'Спорт' : s.sphere === 'hobby' ? 'Хобби' : 'Игры'}
                      </span>
                      <span class="plan-title">${esc(s.title || 'Занятие')}</span>
                      <span class="plan-meta tabular">${s.minutes} мин</span>
                      <button class="row-del" data-del-sphere="${s.id}">×</button>
                    </div>
                  `).join('')
                : `<div class="card-sub">Отметь тренировку, хобби или игровую сессию — это заполнит «Радар сфер» в Статистике.</div>`}
            </div>
          </div>
        </div>
      </section>
    `;
  }

  // ================= SCREEN 2: PC ACTIVITY (MATCHING SCREENSHOT) =================

  function renderActivityView(d) {
    const act = d.activity || {};
    const cats = act.byCategory || {};
    const owlStart = d.owlStartHour ?? 6;
    const delta = Number(act.deltaMinVsYesterday) || 0;
    const deltaTxt = delta === 0 ? 'как вчера' : delta > 0 ? `+${delta} мин к вчера` : `${delta} мин к вчера`;

    const tlSlots = (act.timelineSlots || new Array(96).fill(null)).map((c, idx) => {
      const mStart = (owlStart * 60 + idx * 15) % 1440;
      const hh = String(Math.floor(mStart / 60)).padStart(2, '0');
      const mm = String(mStart % 60).padStart(2, '0');
      const cName = c === 'afk' ? 'АФК' : (CAT_META[c]?.label || 'Нет активности');
      return `<div class="tl-seg ${c || ''}" title="${hh}:${mm} · ${cName}"></div>`;
    }).join('');

    let axisHtml = '';
    for (let i = 0; i <= 4; i++) {
      const h = (owlStart + i * 6) % 24;
      axisHtml += `<span class="tabular">${String(h).padStart(2, '0')}:00</span>`;
    }

    const projects = d.projects || [];
    const topAppsHtml = (act.topApps || []).length
      ? act.topApps.map((app) => {
          const meta = CAT_META[app.category] || CAT_META.other;
          return `
            <div class="top-app-row">
              <div class="top-app-name">
                <span class="dot" style="background:${meta.color};"></span>
                <span title="${esc(app.app_name)}">${esc(app.app_name)}</span>
              </div>
              <div style="display:flex; gap:5px; align-items:center;">
                <select class="cat-select" data-rule-app="${esc(app.domain || app.app_name)}" data-rule-disp="${esc(app.app_name)}" data-rule-field="category">
                  ${Object.entries(CAT_META).map(([k, v]) => `<option value="${k}" ${app.category === k ? 'selected' : ''}>${v.label}</option>`).join('')}
                </select>
                <select class="cat-select" data-rule-app="${esc(app.domain || app.app_name)}" data-rule-disp="${esc(app.app_name)}" data-rule-field="project">
                  <option value="0">Без проекта</option>
                  ${projects.map((p) => `<option value="${p.id}" ${app.project_id === p.id ? 'selected' : ''}>${esc(p.title)}</option>`).join('')}
                </select>
              </div>
              <strong class="tabular" style="font-size:13px; min-width:70px; text-align:right;">${fmtDurSec(app.duration_sec)}</strong>
            </div>
          `;
        }).join('')
      : `<div class="card-sub" style="padding:14px 4px;">Трекер автоматически записывает активные программы и сайты, пока запущен «Помощник.exe».</div>`;

    const weekDays = act.weekDays || [];
    const maxWeekSec = Math.max(3600, ...weekDays.map((w) => w.totalSec || 0));
    const weekChartHtml = weekDays.map((w) => {
      const totalH = Math.max(4, Math.round(((w.totalSec || 0) / maxWeekSec) * 155));
      const segs = ['work', 'social', 'video', 'gaming', 'other'].map((k) => {
        const val = w[k] || 0;
        if (!val || !w.totalSec) return '';
        const pct = (val / w.totalSec) * 100;
        return `<div style="height:${pct.toFixed(1)}%; background:${CAT_META[k].color};"></div>`;
      }).join('');
      return `
        <div class="week-col" title="${w.date} · ${fmtDurSec(w.totalSec)}">
          <div class="week-stack" style="height:${totalH}px;">${segs}</div>
          <div class="week-col-lbl">${w.label}</div>
        </div>
      `;
    }).join('');

    return `
      <section class="today-head">
        <div>
          <h1 class="page-heading">Активность ПК</h1>
          <div class="page-meta">Автоматический трекер за ${fmtDateRu(d.owlDate)} · категории и проекты меняются в 1 клик</div>
        </div>
      </section>

      <section class="kpi-3col">
        <div class="card">
          <div class="card-sub">За ПК</div>
          <div class="kpi-big tabular">${fmtDurSec(act.totalSec || 0)}</div>
          <div class="card-sub" style="margin-top:4px;">${deltaTxt}</div>
        </div>
        <div class="card">
          <div class="card-sub">Активен</div>
          <div class="kpi-big tabular" style="color:var(--cat-work);">${fmtDurSec(act.activeSec || 0)}</div>
          <div class="card-sub" style="margin-top:4px;">В работе: ${fmtDurSec(cats.work || 0)}</div>
        </div>
        <div class="card">
          <div class="card-sub">АФК</div>
          <div class="kpi-big tabular" style="color:var(--text-2);">${fmtDurSec(act.afkSec || 0)}</div>
          <div class="card-sub" style="margin-top:4px;">Простой больше 5 минут</div>
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <div class="card-title">Лента дня (сутки совы)</div>
          <span class="card-sub">Интервал 15 минут</span>
        </div>
        <div class="activity-timeline-bar">${tlSlots}</div>
        <div style="display:flex; justify-content:space-between; font-size:11px; color:var(--text-3); margin-top:6px;">${axisHtml}</div>
        <div class="legend-row">
          ${Object.entries(CAT_META).map(([k, v]) => `
            <span class="legend-item">
              <span class="dot" style="background:${v.color};"></span>
              <span>${v.label}</span>
              <strong class="tabular" style="color:var(--text-1);">${fmtDurSec(cats[k] || 0)}</strong>
            </span>
          `).join('')}
        </div>
      </section>

      <section class="activity-bottom">
        <div class="card">
          <div class="card-header">
            <div class="card-title">Топ за сегодня</div>
            <span class="card-sub">Настрой категорию или привяжи к проекту</span>
          </div>
          <div class="plan-list">${topAppsHtml}</div>
        </div>

        <div class="card">
          <div class="card-header">
            <div class="card-title">Неделя</div>
            <span class="card-sub">По категориям</span>
          </div>
          <div class="week-chart">${weekChartHtml}</div>
        </div>
      </section>
    `;
  }

  // ================= SCREEN 3: 5 PERSONAL PROJECTS HUB =================

  function renderProjectsView(d) {
    const projects = d.projects || [];
    const cardsHtml = projects.map((p) => {
      const st = STATUS_META[p.status] || STATUS_META.active;
      const targetMin = Number(p.daily_target_min) || 0;
      const todayMin = Math.round((p.todaySec || 0) / 60);
      const pct = targetMin > 0 ? Math.min(100, Math.round((todayMin / targetMin) * 100)) : 0;

      const itemsHtml = (p.items || []).map((it) => `
        <div class="proj-item-row ${it.is_done ? 'done' : ''}">
          <button class="check-circle ${it.is_done ? 'checked' : ''}" data-toggle-pitem="${it.id}">✓</button>
          <span class="badge" style="height:19px; font-size:10px;">
            ${it.kind === 'order' ? `Заказ $${it.amount_usd}` : it.kind === 'case' ? 'Кейс' : it.kind === 'idea' ? 'Идея' : 'Шаг'}
          </span>
          <span class="txt" style="flex:1; min-width:0;">${esc(it.title)}</span>
          <button class="row-del" data-del-pitem="${it.id}">×</button>
        </div>
      `).join('');

      return `
        <article class="project-card ${p.status === 'focus' ? 'focus' : ''}">
          <div class="project-head">
            <div style="display:flex; gap:10px; align-items:center; min-width:0;">
              <div class="project-icon" style="border:1px solid ${esc(p.color || '#38bdf8')}55;">${esc(p.icon || '✦')}</div>
              <div style="min-width:0;">
                <div style="font-weight:700; font-size:15px;">${esc(p.title)}</div>
                <div class="card-sub" style="margin-top:2px;">${esc(p.subtitle || '')}</div>
              </div>
            </div>
            <select class="cat-select" data-proj-status="${p.id}">
              <option value="focus" ${p.status === 'focus' ? 'selected' : ''}>В фокусе</option>
              <option value="active" ${p.status === 'active' ? 'selected' : ''}>Активный</option>
              <option value="backlog" ${p.status === 'backlog' ? 'selected' : ''}>В очереди</option>
              <option value="done" ${p.status === 'done' ? 'selected' : ''}>Готово</option>
            </select>
          </div>

          <div style="display:flex; justify-content:space-between; font-size:12px; color:var(--text-2);">
            <span>Сегодня: <strong class="tabular" style="color:var(--text-1);">${fmtDurSec(p.todaySec)}</strong>${targetMin ? ` / ${fmtDurMin(targetMin)}` : ''}</span>
            <span>Всего: <strong class="tabular" style="color:var(--text-1);">${fmtDurSec(p.totalSec)}</strong></span>
          </div>

          ${targetMin > 0 ? `
            <div class="progress-bar">
              <div class="progress-fill" style="width:${pct}%; background:${esc(p.color || '#22c55e')};"></div>
            </div>
          ` : ''}

          ${p.is_monetized ? `
            <div class="money-banner">
              <div>
                <div class="card-sub">Заработано с дизайна</div>
                <div class="tabular" style="font-size:18px; font-weight:800; color:#f9a8d4;">$${p.totalIncome || 0}</div>
              </div>
              <div>
                <div class="card-sub">В работе / заказы</div>
                <div class="tabular" style="font-size:18px; font-weight:800; color:#f3f4f6;">$${p.pipelineIncome || 0}</div>
              </div>
            </div>
          ` : ''}

          <div class="plan-list">
            ${itemsHtml || `<div class="card-sub">Пока нет шагов или идей — добавь первый ниже.</div>`}
          </div>

          <div style="display:flex; gap:6px; margin-top:auto; padding-top:4px;">
            <button class="btn-secondary" style="flex:1;" data-add-pitem="${p.id}" data-is-money="${p.is_monetized ? '1' : '0'}">
              ${p.is_monetized ? '+ Кейс / Заказ ($)' : '+ Шаг или идея'}
            </button>
            <button class="btn-ghost" data-edit-proj="${p.id}" title="Заметки и цель проекта">✎</button>
          </div>
        </article>
      `;
    }).join('');

    return `
      <section class="today-head">
        <div>
          <h1 class="page-heading">Мои проекты</h1>
          <div class="page-meta">5 ключевых направлений · реальное время подтягивается автоматически из трекера ПК</div>
        </div>
        <button class="btn-primary" id="addProjectBtn">+ Новый проект</button>
      </section>

      <section class="projects-grid">${cardsHtml}</section>
    `;
  }

  // ================= SCREEN 4: STATISTICS & 6-AXIS RADAR =================

  function buildRadarSvg(spheres) {
    const cx = 160;
    const cy = 152;
    const rMax = 104;
    const n = spheres.length || 6;

    const pt = (idx, frac) => {
      const ang = -Math.PI / 2 + (idx * 2 * Math.PI) / n;
      return [cx + Math.cos(ang) * rMax * frac, cy + Math.sin(ang) * rMax * frac];
    };

    const rings = [0.25, 0.5, 0.75, 1].map((f) => {
      const pts = spheres.map((_, i) => pt(i, f).map((v) => v.toFixed(1)).join(',')).join(' ');
      return `<polygon points="${pts}" fill="none" stroke="rgba(255,255,255,0.09)" stroke-width="1" />`;
    }).join('');

    const axes = spheres.map((s, i) => {
      const [x, y] = pt(i, 1);
      const [lx, ly] = pt(i, 1.22);
      return `
        <line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="rgba(255,255,255,0.08)" stroke-width="1" />
        <text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" dominant-baseline="middle" fill="#c7cdd8" font-size="11.5" font-weight="600">${esc(s.label)}</text>
      `;
    }).join('');

    const valPts = spheres.map((s, i) => {
      const frac = Math.max(0.08, Math.min(1, (s.pct || 0) / 100));
      return pt(i, frac).map((v) => v.toFixed(1)).join(',');
    }).join(' ');

    const dots = spheres.map((s, i) => {
      const frac = Math.max(0.08, Math.min(1, (s.pct || 0) / 100));
      const [x, y] = pt(i, frac);
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4" fill="${s.color || '#86b859'}" stroke="#101215" stroke-width="1.5" />`;
    }).join('');

    return `
      <svg viewBox="0 0 320 304" width="320" height="304" aria-label="Радар сфер">
        ${rings}
        ${axes}
        <polygon points="${valPts}" fill="rgba(134, 184, 89, 0.24)" stroke="var(--accent)" stroke-width="2" />
        ${dots}
      </svg>
    `;
  }

  function renderStatsView(d) {
    const radar = state.radarData || d.radarWeek || { spheres: [] };
    const spheres = radar.spheres || [];

    return `
      <section class="today-head">
        <div>
          <h1 class="page-heading">Статистика</h1>
          <div class="page-meta">Баланс шести сфер жизни без искусственного опыта и уровней</div>
        </div>
        <div style="display:flex; gap:8px; align-items:center;">
          <div class="segmented">
            <button class="seg-btn ${state.radarPeriod === 'week' ? 'active' : ''}" data-radar-period="week">Неделя</button>
            <button class="seg-btn ${state.radarPeriod === 'month' ? 'active' : ''}" data-radar-period="month">Месяц</button>
          </div>
          <button class="btn-secondary" id="addSphereBtnStats">+ Отметить занятие</button>
          <button class="btn-secondary" id="editGoalsBtn">Цели</button>
        </div>
      </section>

      <section class="radar-layout">
        <div class="card">
          <div class="card-header">
            <div class="card-title">Радар сфер</div>
            <span class="card-sub">${state.radarPeriod === 'month' ? 'За 30 дней' : 'За 7 дней'}</span>
          </div>
          <div class="radar-svg-wrap">${buildRadarSvg(spheres)}</div>
        </div>

        <div class="card">
          <div class="card-header">
            <div class="card-title">По сферам</div>
            <span class="card-sub">% выполнения цели</span>
          </div>
          <div class="plan-list" style="gap:9px;">
            ${spheres.map((s) => `
              <div class="sphere-row">
                <div style="display:flex; justify-content:space-between; align-items:center; font-size:13px;">
                  <span style="display:flex; align-items:center; gap:7px; font-weight:600;">
                    <span class="dot" style="background:${s.color};"></span>${esc(s.label)}
                  </span>
                  <span class="tabular" style="color:var(--text-2); font-size:12px;">${esc(s.valueText)} · <strong style="color:var(--text-1);">${s.pct}%</strong></span>
                </div>
                <div class="progress-bar">
                  <div class="progress-fill" style="width:${Math.min(100, s.pct)}%; background:${s.color};"></div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      </section>
    `;
  }

  // ================= SCREEN 5: CALENDAR =================

  function renderCalendarView(d) {
    const ym = state.calendarYm || d.owlDate.slice(0, 7);
    const [y, m] = ym.split('-').map(Number);
    const firstDt = new Date(y, m - 1, 1);
    const firstIso = firstDt.getDay() === 0 ? 7 : firstDt.getDay();
    const daysInMonth = new Date(y, m, 0).getDate();

    const calData = state.calendarData || { plans: [], sleeps: [], moods: [] };
    const planMap = {};
    for (const p of calData.plans || []) {
      planMap[p.plan_date] = (planMap[p.plan_date] || 0) + 1;
    }
    const sleepSet = new Set((calData.sleeps || []).map((s) => s.owl_date));
    const moodMap = Object.fromEntries((calData.moods || []).map((x) => [x.owl_date, x.score]));

    let cells = '';
    const startOffset = firstIso - 1;
    const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

    for (let i = 0; i < totalCells; i++) {
      const dayNum = i - startOffset + 1;
      const cellDt = new Date(y, m - 1, dayNum);
      const cStr = `${cellDt.getFullYear()}-${String(cellDt.getMonth() + 1).padStart(2, '0')}-${String(cellDt.getDate()).padStart(2, '0')}`;
      const isOther = cellDt.getMonth() !== m - 1;
      const isToday = cStr === d.todayOwl;
      const isSel = cStr === d.owlDate;
      const pCount = planMap[cStr] || 0;
      const moodVal = moodMap[cStr];

      cells += `
        <button class="cal-cell ${isOther ? 'other-month' : ''} ${isToday ? 'today' : ''} ${isSel ? 'selected' : ''}" data-cal-pick="${cStr}">
          <div style="display:flex; justify-content:space-between; width:100%;">
            <strong class="tabular">${cellDt.getDate()}</strong>
            ${moodVal ? `<span class="tabular" style="font-size:10.5px; color:var(--accent);">${moodVal}/10</span>` : ''}
          </div>
          <div class="cal-dots">
            ${pCount ? `<span class="badge" style="height:18px; font-size:10px;">${pCount} дел</span>` : ''}
            ${sleepSet.has(cStr) ? `<span class="dot" style="background:#60a5fa;" title="Есть запись сна"></span>` : ''}
          </div>
        </button>
      `;
    }

    const undated = d.plans?.undated || [];
    const selPlans = d.plans?.today || [];

    return `
      <section class="today-head">
        <div>
          <h1 class="page-heading">Календарь</h1>
          <div class="page-meta">${MONTHS_NOM[m - 1]} ${y}</div>
        </div>
        <div style="display:flex; gap:6px;">
          <button class="btn-secondary" data-cal-shift="-1">← Пред.</button>
          <button class="btn-secondary" data-cal-shift="0">Сегодня</button>
          <button class="btn-secondary" data-cal-shift="1">След. →</button>
        </div>
      </section>

      <section class="card">
        <div class="cal-grid">
          ${['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((w) => `<div class="cal-weekday">${w}</div>`).join('')}
          ${cells}
        </div>
      </section>

      <section class="bento-2col">
        <div class="card">
          <div class="card-header">
            <div class="card-title">План на ${fmtDateRu(d.owlDate)}</div>
            <button class="btn-ghost" data-jump-view="today">Открыть день →</button>
          </div>
          <div class="plan-list">
            ${selPlans.length
              ? selPlans.map((p) => `
                  <div class="plan-row ${p.is_done ? 'done' : ''}">
                    <button class="check-circle ${p.is_done ? 'checked' : ''}" data-toggle-plan="${p.id}">✓</button>
                    <span class="plan-title">${esc(p.title)}</span>
                    <button class="row-del" data-del-plan="${p.id}">×</button>
                  </div>
                `).join('')
              : `<div class="card-sub">На выбранную дату задач нет.</div>`}
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div class="card-title">Без даты</div>
            <span class="card-sub">${undated.length}</span>
          </div>
          <form class="inline-add" id="undatedPlanForm">
            <input class="input-field" id="undatedPlanInput" placeholder="Добавить задачу без срока…" autocomplete="off" />
            <button class="btn-secondary" type="submit">+</button>
          </form>
          <div class="plan-list">
            ${undated.length
              ? undated.map((p) => `
                  <div class="plan-row ${p.is_done ? 'done' : ''}">
                    <button class="check-circle ${p.is_done ? 'checked' : ''}" data-toggle-plan="${p.id}">✓</button>
                    <span class="plan-title">${esc(p.title)}</span>
                    <button class="row-del" data-del-plan="${p.id}">×</button>
                  </div>
                `).join('')
              : `<div class="card-sub">Список задач без даты пуст.</div>`}
          </div>
        </div>
      </section>
    `;
  }

  // ================= SCREEN 6: MEDIA LIBRARY + TIERLIST S/A/B/C/D =================

  function renderMediaView(d) {
    const all = d.media || [];
    const filtered = all.filter((item) => {
      if (state.mediaTab !== 'all' && item.media_type !== state.mediaTab) return false;
      if (state.mediaSearch) {
        const q = state.mediaSearch.toLowerCase();
        return `${item.title} ${item.subtitle} ${item.year}`.toLowerCase().includes(q);
      }
      return true;
    });

    const typeLbl = { movie: 'Фильм', series: 'Сериал', anime: 'Аниме', book: 'Книга' };
    const statusLbl = { planned: 'В планах', watching: 'Смотрю / Читаю', done: 'Завершено' };

    let bodyHtml = '';
    if (state.mediaViewMode === 'tierlist') {
      const tiers = ['S', 'A', 'B', 'C', 'D'];
      const unranked = filtered.filter((x) => !tiers.includes(x.tier));
      bodyHtml = `
        <div class="tierlist-board">
          ${tiers.map((t) => {
            const list = filtered.filter((x) => x.tier === t);
            return `
              <div class="tier-row">
                <div class="tier-label tier-${t}">${t}</div>
                <div class="tier-items">
                  ${list.length
                    ? list.map((it) => `
                        <div class="tier-mini" data-open-media="${it.id}" title="${esc(it.title)} (клик — изменить тир)">
                          ${it.poster_url ? `<img src="${esc(it.poster_url)}" alt="${esc(it.title)}" />` : `<div class="tier-mini-txt">${esc(it.title)}</div>`}
                        </div>
                      `).join('')
                    : `<span class="card-sub">Пусто — нажми на любую карточку, чтобы выставить тир ${t}</span>`}
                </div>
              </div>
            `;
          }).join('')}
        </div>

        ${unranked.length ? `
          <div class="card" style="margin-top:14px;">
            <div class="card-header">
              <div class="card-title">Без тира (${unranked.length})</div>
              <span class="card-sub">Нажми на постер, чтобы выбрать S / A / B / C / D</span>
            </div>
            <div class="tier-items">
              ${unranked.map((it) => `
                <div class="tier-mini" data-open-media="${it.id}" title="${esc(it.title)}">
                  ${it.poster_url ? `<img src="${esc(it.poster_url)}" alt="${esc(it.title)}" />` : `<div class="tier-mini-txt">${esc(it.title)}</div>`}
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      `;
    } else {
      bodyHtml = filtered.length
        ? `<div class="media-grid">
            ${filtered.map((it) => `
              <div class="poster-card" data-open-media="${it.id}">
                <div class="poster-img-box">
                  ${it.poster_url ? `<img src="${esc(it.poster_url)}" alt="${esc(it.title)}" loading="lazy" />` : `<div style="padding:14px; text-align:center; color:var(--text-3); font-size:12px;">${esc(it.title)}</div>`}
                  ${it.tier ? `<div class="poster-tier-badge tier-${it.tier}">${it.tier}</div>` : ''}
                </div>
                <div class="poster-meta">
                  <div class="poster-title" title="${esc(it.title)}">${esc(it.title)}</div>
                  <div class="poster-sub">${typeLbl[it.media_type] || ''} ${it.year ? '· ' + esc(it.year) : ''} · ${statusLbl[it.status] || ''}</div>
                </div>
              </div>
            `).join('')}
          </div>`
        : `<div class="card" style="padding:32px; text-align:center; color:var(--text-2);">
             Коллекция пока пуста. Нажми <strong>«+ Добавить»</strong> — постеры для фильмов, сериалов, аниме и книг подтянутся автоматически!
           </div>`;
    }

    return `
      <section class="today-head">
        <div>
          <h1 class="page-heading">Смотрю и Фильмография</h1>
          <div class="page-meta">Личная библиотека постеров и тирлист S / A / B / C / D</div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button class="btn-secondary ${state.mediaViewMode === 'tierlist' ? 'active' : ''}" id="toggleTierlistBtn">
            ${state.mediaViewMode === 'tierlist' ? '▦ Постеры' : '🏆 Тирлист S–D'}
          </button>
          <button class="btn-primary" id="addMediaBtn">+ Добавить</button>
        </div>
      </section>

      <section style="display:flex; justify-content:space-between; gap:10px; flex-wrap:wrap; align-items:center;">
        <div class="segmented">
          ${[['all', 'Все'], ['movie', 'Фильмы'], ['series', 'Сериалы'], ['anime', 'Аниме'], ['book', 'Книги']].map(([k, l]) => `
            <button class="seg-btn ${state.mediaTab === k ? 'active' : ''}" data-media-tab="${k}">${l}</button>
          `).join('')}
        </div>
        <input class="input-field" id="mediaSearchInput" style="max-width:260px;" placeholder="Поиск по названию…" value="${esc(state.mediaSearch)}" />
      </section>

      ${bodyHtml}
    `;
  }

  // ================= SCREEN 7: DIARY (SLEEP & MOOD) =================

  function renderDiaryView(d) {
    const sleep = state.sleepData || d.sleep || {};
    const rows = (sleep.rows || []).filter((r) => r.kind === state.sleepKind);
    const todayMain = sleep.todayMain;
    const mood = d.mood;

    const bars = rows.slice(0, 7).reverse();
    const maxMin = Math.max(480, ...bars.map((r) => r.duration_min || 0));

    return `
      <section class="today-head">
        <div>
          <h1 class="page-heading">Дневник</h1>
          <div class="page-meta">Сон совы и ежедневная оценка самочувствия за ${fmtDateRu(d.owlDate)}</div>
        </div>
      </section>

      <section class="bento-2col">
        <div class="card">
          <div class="card-header">
            <div class="card-title">🌙 Сон</div>
            <div style="display:flex; gap:6px;">
              <div class="segmented">
                <button class="seg-btn ${state.sleepKind === 'main' ? 'active' : ''}" data-sleep-kind="main">Основной</button>
                <button class="seg-btn ${state.sleepKind === 'nap' ? 'active' : ''}" data-sleep-kind="nap">Дневной</button>
              </div>
              <div class="segmented">
                <button class="seg-btn ${state.sleepDays === 7 ? 'active' : ''}" data-sleep-days="7">7 дн</button>
                <button class="seg-btn ${state.sleepDays === 30 ? 'active' : ''}" data-sleep-days="30">30 дн</button>
              </div>
            </div>
          </div>

          <div class="summary-grid" style="margin-bottom:12px;">
            <div class="stat-tile">
              <div class="stat-label">Средний сон</div>
              <div class="stat-value tabular">${sleep.avgMainMin ? fmtDurMin(sleep.avgMainMin) : '—'}</div>
              <div class="stat-sub">Записей: ${sleep.mainDaysCount || 0}</div>
            </div>
            <div class="stat-tile">
              <div class="stat-label">Сегодня</div>
              <div class="stat-value tabular">${todayMain ? fmtDurMin(todayMain.duration_min) : '—'}</div>
              <div class="stat-sub">${todayMain ? `${todayMain.bed_time} → ${todayMain.wake_time}` : 'Заполни форму ниже'}</div>
            </div>
          </div>

          <form id="sleepForm" style="display:flex; flex-direction:column; gap:10px; padding:12px; border-radius:11px; background:var(--surface-2);">
            <div class="form-grid">
              <div class="form-row">
                <label class="form-label">Лёг спать</label>
                <input class="input-field tabular" type="time" id="sleepBed" value="${esc(todayMain?.bed_time || '05:30')}" />
              </div>
              <div class="form-row">
                <label class="form-label">Проснулся</label>
                <input class="input-field tabular" type="time" id="sleepWake" value="${esc(todayMain?.wake_time || '13:30')}" />
              </div>
            </div>
            <input class="input-field" id="sleepNote" placeholder="Комментарий ко сну (выспался / сбился режим)…" value="${esc(todayMain?.note || '')}" />
            <button class="btn-primary" type="submit">Сохранить ${state.sleepKind === 'nap' ? 'дневной сон' : 'основной сон'}</button>
          </form>

          ${bars.length ? `
            <div class="sleep-bars">
              ${bars.map((b) => {
                const hPct = Math.max(10, Math.round(((b.duration_min || 0) / maxMin) * 100));
                return `
                  <div class="sleep-bar-col" title="${b.owl_date} · ${fmtDurMin(b.duration_min)}">
                    <span class="tabular" style="font-size:10px; color:var(--text-2);">${(b.duration_min / 60).toFixed(1)}ч</span>
                    <div class="sleep-bar-fill" style="height:${hPct}%;"></div>
                    <span class="tabular" style="font-size:10px; color:var(--text-3);">${b.owl_date.slice(5)}</span>
                  </div>
                `;
              }).join('')}
            </div>
          ` : ''}
        </div>

        <div class="card">
          <div class="card-header">
            <div class="card-title">✦ Самочувствие и настроение</div>
            <span class="badge">${mood ? `${mood.score} / 10` : 'Не оценено'}</span>
          </div>

          <div class="card-sub">Как чувствуешь себя в этот день?</div>
          <div class="mood-scale">
            ${[1,2,3,4,5,6,7,8,9,10].map((n) => `
              <button class="mood-btn tabular ${mood?.score === n ? 'active' : ''}" data-pick-mood="${n}">${n}</button>
            `).join('')}
          </div>

          <form id="moodForm" style="display:flex; flex-direction:column; gap:10px; margin-top:10px;">
            <input type="hidden" id="moodScoreInput" value="${mood?.score || 7}" />
            <div class="form-row">
              <label class="form-label">Заметка дня</label>
              <textarea class="input-field" id="moodNoteInput" placeholder="Что дало энергию, а что выбило из колеи?">${esc(mood?.note || '')}</textarea>
            </div>
            <button class="btn-primary" type="submit">Сохранить настроение</button>
          </form>
        </div>
      </section>
    `;
  }

  // ================= SCREEN 8: COMPANION CHAT =================

  function renderChatView(d) {
    const msgs = d.chat || [];
    const comp = d.companion || {};
    return `
      <section class="today-head">
        <div>
          <h1 class="page-heading">Чат — ${esc(comp.name || 'Касане Тэто')}</h1>
          <div class="page-meta">Знает твои реальные часы за ПК, светлые окна и 5 проектов</div>
        </div>
        <button class="btn-secondary" id="clearChatBtn">Очистить чат</button>
      </section>

      <section class="card chat-box">
        <div class="chat-messages" id="chatMessages">
          ${msgs.length
            ? msgs.map((m) => `<div class="chat-msg ${m.role}">${esc(m.content)}</div>`).join('')
            : `<div class="chat-msg assistant">${esc(comp.bubble || 'Привет! Спроси про светлые окна, статистику за сегодня или давай разберём идеи для сценариев.')}</div>`}
        </div>
        <form class="chat-composer" id="chatForm">
          <input class="input-field" id="chatInput" placeholder="Написать ${esc(comp.shortName || 'Тэто')}…" autocomplete="off" />
          <button class="btn-primary" type="submit">Отправить</button>
        </form>
      </section>
    `;
  }

  // ================= MODALS (ADD BLOCK, PASTE BLACKOUT, MEDIA + POSTER SEARCH, QUICK ADD, CTRL+K, SETTINGS) =================

  function openAddBlockModal() {
    const d = state.dashboard;
    const projects = d.projects || [];
    openModal(`
      <div class="modal-head">
        <h3>Новый блок рабочего дня</h3>
        <button class="btn-ghost" data-close-modal>✕</button>
      </div>
      <form id="modalBlockForm" style="display:flex; flex-direction:column; gap:10px;">
        <div class="form-row">
          <label class="form-label">Задача или проект</label>
          <input class="input-field" id="mbTitle" value="Видео и сценарии" required />
        </div>
        <div class="form-grid">
          <div class="form-row">
            <label class="form-label">Начало</label>
            <input class="input-field tabular" type="time" id="mbStart" value="16:00" required />
          </div>
          <div class="form-row">
            <label class="form-label">Конец</label>
            <input class="input-field tabular" type="time" id="mbEnd" value="21:00" required />
          </div>
        </div>
        <div class="form-grid">
          <div class="form-row">
            <label class="form-label">Проект</label>
            <select class="input-field" id="mbProject">
              <option value="0">Без проекта</option>
              ${projects.map((p) => `<option value="${p.id}" data-color="${esc(p.color)}">${esc(p.icon)} ${esc(p.title)}</option>`).join('')}
            </select>
          </div>
          <div class="form-row">
            <label class="form-label">Цвет блока</label>
            <input class="input-field" type="color" id="mbColor" value="#22c55e" style="padding:3px;" />
          </div>
        </div>
        <button class="btn-primary" type="submit">Добавить блок в график</button>
      </form>
    `);

    document.getElementById('mbProject').addEventListener('change', (e) => {
      const opt = e.target.selectedOptions[0];
      if (opt && opt.dataset.color) document.getElementById('mbColor').value = opt.dataset.color;
      if (opt && Number(opt.value) > 0) document.getElementById('mbTitle').value = opt.textContent.replace(/^\S+\s+/, '');
    });

    document.getElementById('modalBlockForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await apiPost('/api/timeblocks/add', {
          owl_date: state.selectedDate,
          title: document.getElementById('mbTitle').value,
          start_clock: document.getElementById('mbStart').value,
          end_clock: document.getElementById('mbEnd').value,
          project_id: Number(document.getElementById('mbProject').value) || 0,
          color: document.getElementById('mbColor').value,
        });
        closeModal();
        showToast('Блок добавлен в график дня');
        await loadDashboard(false);
      } catch (err) { showToast(err.message); }
    });
  }

  function openPasteBlackoutModal() {
    openModal(`
      <div class="modal-head">
        <h3>Вставить график света текстом</h3>
        <button class="btn-ghost" data-close-modal>✕</button>
      </div>
      <div class="card-sub">Если ДТЭК экстренно поменял очередь в Telegram — просто скопируй интервалы сюда (например: <code>02:00-08:30, 12:30-19:30</code>).</div>
      <form id="modalPasteBoForm" style="display:flex; flex-direction:column; gap:10px;">
        <textarea class="input-field" id="mboText" placeholder="Например: 02:00 - 08:30, 12:30 - 19:30" required></textarea>
        <button class="btn-primary" type="submit">Применить к ${state.selectedDate}</button>
      </form>
    `);
    document.getElementById('modalPasteBoForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await apiPost('/api/blackout/paste', {
          date_str: state.selectedDate,
          owl_date: state.selectedDate,
          text: document.getElementById('mboText').value,
        });
        closeModal();
        showToast(`Применено интервалов: ${res.intervals}`);
        await loadDashboard(false);
      } catch (err) { showToast(err.message); }
    });
  }

  function openAddSphereModal() {
    openModal(`
      <div class="modal-head">
        <h3>Отметить спорт, хобби или игру</h3>
        <button class="btn-ghost" data-close-modal>✕</button>
      </div>
      <form id="modalSphereForm" style="display:flex; flex-direction:column; gap:10px;">
        <div class="form-grid">
          <div class="form-row">
            <label class="form-label">Сфера</label>
            <select class="input-field" id="msSphere">
              <option value="sport">Спорт</option>
              <option value="hobby">Хобби</option>
              <option value="games">Игры</option>
            </select>
          </div>
          <div class="form-row">
            <label class="form-label">Минут</label>
            <input class="input-field tabular" type="number" id="msMin" value="45" min="5" max="600" />
          </div>
        </div>
        <div class="form-row">
          <label class="form-label">Название</label>
          <input class="input-field" id="msTitle" placeholder="Например: Тренировка / Прогулка / Монтаж для души" />
        </div>
        <button class="btn-primary" type="submit">Сохранить</button>
      </form>
    `);
    document.getElementById('modalSphereForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await apiPost('/api/spheres/add', {
          owl_date: state.selectedDate,
          sphere: document.getElementById('msSphere').value,
          title: document.getElementById('msTitle').value,
          minutes: Number(document.getElementById('msMin').value) || 30,
        });
        closeModal();
        showToast('Запись добавлена в радар сфер');
        state.radarData = null;
        await loadDashboard(false);
      } catch (err) { showToast(err.message); }
    });
  }

  function openAddMediaModal() {
    state.posterSearchResults = [];
    state.pickedPoster = null;
    openModal(`
      <div class="modal-head">
        <h3>Добавить в «Смотрю»</h3>
        <button class="btn-ghost" data-close-modal>✕</button>
      </div>
      <form id="modalMediaForm" style="display:flex; flex-direction:column; gap:10px;">
        <div class="form-grid">
          <div class="form-row">
            <label class="form-label">Категория</label>
            <select class="input-field" id="mmType">
              <option value="movie">Фильм</option>
              <option value="series">Сериал</option>
              <option value="anime">Аниме</option>
              <option value="book">Книга</option>
            </select>
          </div>
          <div class="form-row">
            <label class="form-label">Статус</label>
            <select class="input-field" id="mmStatus">
              <option value="done">Посмотрел / Прочёл</option>
              <option value="watching">Смотрю сейчас</option>
              <option value="planned">В планах</option>
            </select>
          </div>
        </div>
        <div class="form-row">
          <label class="form-label">Название (автопоиск постера)</label>
          <div style="display:flex; gap:6px;">
            <input class="input-field" id="mmTitle" placeholder="Например: Интерстеллар / Frieren / Дюна" required />
            <button class="btn-secondary" type="button" id="mmSearchBtn">Найти постер</button>
          </div>
        </div>
        <div id="mmPosterResults" class="poster-results"></div>
        <div class="form-grid">
          <div class="form-row">
            <label class="form-label">Тир (S–D)</label>
            <select class="input-field" id="mmTier">
              <option value="">Без тира</option>
              <option value="S">S — Шедевр</option>
              <option value="A">A — Отлично</option>
              <option value="B">B — Хорошо</option>
              <option value="C">C — Норм</option>
              <option value="D">D — Слабо</option>
            </select>
          </div>
          <div class="form-row">
            <label class="form-label">Год</label>
            <input class="input-field tabular" id="mmYear" placeholder="2024" />
          </div>
        </div>
        <input type="hidden" id="mmPosterUrl" value="" />
        <input type="hidden" id="mmSubtitle" value="" />
        <button class="btn-primary" type="submit">Добавить в коллекцию</button>
      </form>
    `);

    const runSearch = async () => {
      const q = document.getElementById('mmTitle').value.trim();
      const t = document.getElementById('mmType').value;
      if (!q) return;
      const box = document.getElementById('mmPosterResults');
      box.innerHTML = `<div class="card-sub">Ищу постеры…</div>`;
      try {
        const res = await apiGet(`/api/media/search-poster?q=${encodeURIComponent(q)}&type=${encodeURIComponent(t)}`);
        state.posterSearchResults = res.items || [];
        if (!state.posterSearchResults.length) {
          box.innerHTML = `<div class="card-sub">Постер не нашёлся — можно добавить без него.</div>`;
          return;
        }
        box.innerHTML = state.posterSearchResults.map((p, idx) => `
          <button type="button" class="poster-res-item" data-pick-poster="${idx}">
            ${p.poster_url ? `<img src="${esc(p.poster_url)}" alt="" />` : ''}
            <div style="min-width:0;">
              <div style="font-size:12px; font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(p.title)}</div>
              <div class="card-sub">${esc(p.year || '')} ${esc(p.subtitle || '')}</div>
            </div>
          </button>
        `).join('');
        box.querySelectorAll('[data-pick-poster]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const p = state.posterSearchResults[Number(btn.dataset.pickPoster)];
            if (!p) return;
            box.querySelectorAll('.poster-res-item').forEach((x) => x.classList.remove('picked'));
            btn.classList.add('picked');
            document.getElementById('mmTitle').value = p.title;
            document.getElementById('mmYear').value = p.year || '';
            document.getElementById('mmPosterUrl').value = p.poster_url || '';
            document.getElementById('mmSubtitle').value = p.subtitle || '';
          });
        });
      } catch {
        box.innerHTML = `<div class="card-sub">Нет связи для поиска постеров.</div>`;
      }
    };

    document.getElementById('mmSearchBtn').addEventListener('click', runSearch);
    document.getElementById('modalMediaForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await apiPost('/api/media/add', {
          media_type: document.getElementById('mmType').value,
          title: document.getElementById('mmTitle').value,
          subtitle: document.getElementById('mmSubtitle').value,
          year: document.getElementById('mmYear').value,
          poster_url: document.getElementById('mmPosterUrl').value,
          status: document.getElementById('mmStatus').value,
          tier: document.getElementById('mmTier').value,
        });
        closeModal();
        showToast('Добавлено в «Смотрю»');
        await loadDashboard(false);
      } catch (err) { showToast(err.message); }
    });
  }

  function openMediaDetailModal(item) {
    openModal(`
      <div class="modal-head">
        <h3>${esc(item.title)}</h3>
        <button class="btn-ghost" data-close-modal>✕</button>
      </div>
      <div style="display:flex; gap:14px;">
        ${item.poster_url ? `<img src="${esc(item.poster_url)}" style="width:110px; height:165px; object-fit:cover; border-radius:9px;" />` : ''}
        <div style="flex:1; display:flex; flex-direction:column; gap:10px;">
          <div class="card-sub">${esc(item.subtitle || '')} ${item.year ? '· ' + esc(item.year) : ''}</div>
          <div>
            <div class="form-label" style="margin-bottom:5px;">Выставить тир</div>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              ${['S', 'A', 'B', 'C', 'D', ''].map((t) => `
                <button class="btn-secondary ${item.tier === t ? 'active' : ''}"
                        style="${t && item.tier === t ? 'border-color:var(--accent);' : ''}"
                        data-set-tier="${t}">${t || 'Снять'}</button>
              `).join('')}
            </div>
          </div>
          <div class="form-row">
            <label class="form-label">Статус</label>
            <select class="input-field" id="mdStatus">
              <option value="planned" ${item.status === 'planned' ? 'selected' : ''}>В планах</option>
              <option value="watching" ${item.status === 'watching' ? 'selected' : ''}>Смотрю / Читаю</option>
              <option value="done" ${item.status === 'done' ? 'selected' : ''}>Завершено</option>
            </select>
          </div>
          <textarea class="input-field" id="mdNote" placeholder="Личная заметка или впечатления…">${esc(item.note || '')}</textarea>
          <div style="display:flex; justify-content:space-between; gap:8px;">
            <button class="btn-ghost btn-danger" id="mdDeleteBtn">Удалить</button>
            <button class="btn-primary" id="mdSaveBtn">Сохранить</button>
          </div>
        </div>
      </div>
    `);

    let pickedTier = item.tier || '';
    document.querySelectorAll('[data-set-tier]').forEach((btn) => {
      btn.addEventListener('click', () => {
        pickedTier = btn.dataset.setTier;
        document.querySelectorAll('[data-set-tier]').forEach((b) => (b.style.borderColor = ''));
        btn.style.borderColor = 'var(--accent)';
      });
    });

    document.getElementById('mdSaveBtn').addEventListener('click', async () => {
      await apiPost('/api/media/update', {
        id: item.id,
        tier: pickedTier,
        status: document.getElementById('mdStatus').value,
        note: document.getElementById('mdNote').value,
      });
      closeModal();
      showToast('Сохранено');
      await loadDashboard(false);
    });

    document.getElementById('mdDeleteBtn').addEventListener('click', async () => {
      await apiPost('/api/media/delete', { id: item.id });
      closeModal();
      showToast('Удалено из коллекции');
      await loadDashboard(false);
    });
  }

  function openQuickAddModal() {
    openModal(`
      <div class="modal-head">
        <h3>Быстрое добавление</h3>
        <button class="btn-ghost" data-close-modal>✕</button>
      </div>
      <div style="display:grid; grid-template-columns:repeat(2, 1fr); gap:8px;">
        <button class="btn-secondary" style="height:44px;" id="qaBlock">⚡ Блок часов в график</button>
        <button class="btn-secondary" style="height:44px;" id="qaMedia">🎬 Фильм / Аниме / Книга</button>
        <button class="btn-secondary" style="height:44px;" id="qaSphere">✦ Спорт / Хобби / Игра</button>
        <button class="btn-secondary" style="height:44px;" id="qaPasteBo">📋 Текст графика света</button>
      </div>
      <form id="qaPlanForm" style="display:flex; flex-direction:column; gap:8px; padding-top:8px; border-top:1px solid var(--border-1);">
        <div class="form-label">Или быстро добавить задачу на ${state.selectedDate}</div>
        <input class="input-field" id="qaPlanTitle" placeholder="Название задачи…" required />
        <div style="display:flex; gap:8px;">
          <select class="input-field" id="qaPlanScope" style="max-width:140px;">
            <option value="work">Работа</option>
            <option value="personal">Личное</option>
          </select>
          <button class="btn-primary" style="flex:1;" type="submit">Добавить задачу</button>
        </div>
      </form>
    `);

    document.getElementById('qaBlock').addEventListener('click', openAddBlockModal);
    document.getElementById('qaMedia').addEventListener('click', openAddMediaModal);
    document.getElementById('qaSphere').addEventListener('click', openAddSphereModal);
    document.getElementById('qaPasteBo').addEventListener('click', openPasteBlackoutModal);
    document.getElementById('qaPlanForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      await apiPost('/api/plans/add', {
        title: document.getElementById('qaPlanTitle').value,
        plan_date: state.selectedDate,
        scope: document.getElementById('qaPlanScope').value,
      });
      closeModal();
      showToast('Задача добавлена');
      await loadDashboard(false);
    });
  }

  function openSearchModal() {
    const d = state.dashboard;
    openModal(`
      <div class="modal-head">
        <h3>Быстрый поиск и переходы</h3>
        <button class="btn-ghost" data-close-modal>✕</button>
      </div>
      <input class="input-field" id="cmdSearchInput" placeholder="Введи задачу, проект, фильм или раздел…" autofocus />
      <div id="cmdSearchResults" class="plan-list" style="max-height:300px; overflow-y:auto;"></div>
    `);

    const renderRes = (q) => {
      const low = q.trim().toLowerCase();
      const out = [];
      const navs = [
        ['today', '☀ Сегодня и график света'],
        ['activity', '🖥 Активность ПК'],
        ['projects', '🚀 Мои 5 проектов'],
        ['stats', '✦ Статистика и радар сфер'],
        ['calendar', '📅 Календарь'],
        ['media', '🎬 Смотрю и тирлист S–D'],
        ['diary', '🌙 Дневник сна и настроения'],
        ['chat', '💬 Чат с компаньоном'],
      ];
      for (const [v, lbl] of navs) {
        if (!low || lbl.toLowerCase().includes(low)) {
          out.push(`<button class="menu-item" data-cmd-view="${v}"><span>${lbl}</span><span class="card-sub">Раздел</span></button>`);
        }
      }
      if (low) {
        for (const p of d.projects || []) {
          if (p.title.toLowerCase().includes(low)) {
            out.push(`<button class="menu-item" data-cmd-view="projects"><span>${esc(p.icon)} ${esc(p.title)}</span><span class="card-sub">Проект</span></button>`);
          }
        }
        for (const m of d.media || []) {
          if (m.title.toLowerCase().includes(low)) {
            out.push(`<button class="menu-item" data-cmd-view="media"><span>🎬 ${esc(m.title)}</span><span class="card-sub">Смотрю</span></button>`);
          }
        }
        for (const pl of [...(d.plans?.today || []), ...(d.plans?.undated || [])]) {
          if (pl.title.toLowerCase().includes(low)) {
            out.push(`<button class="menu-item" data-cmd-view="today"><span>✓ ${esc(pl.title)}</span><span class="card-sub">Задача</span></button>`);
          }
        }
      }
      const box = document.getElementById('cmdSearchResults');
      box.innerHTML = out.join('') || `<div class="card-sub">Ничего не найдено</div>`;
      box.querySelectorAll('[data-cmd-view]').forEach((b) => {
        b.addEventListener('click', () => {
          closeModal();
          switchView(b.dataset.cmdView);
        });
      });
    };

    const inp = document.getElementById('cmdSearchInput');
    inp.addEventListener('input', () => renderRes(inp.value));
    renderRes('');
    setTimeout(() => inp.focus(), 30);
  }

  function openSettingsModal() {
    const s = state.dashboard?.settings || {};
    const skins = window.V4_WALLPAPER_SKINS || [];
    const customModels = state.dashboard?.companion?.customModels || [];

    openModal(`
      <div class="modal-head">
        <h3>Настройки</h3>
        <button class="btn-ghost" data-close-modal>✕</button>
      </div>
      <form id="settingsForm" style="display:flex; flex-direction:column; gap:12px;">
        <div class="form-grid">
          <div class="form-row">
            <label class="form-label">Граница суток совы (час)</label>
            <input class="input-field tabular" type="number" id="stOwlHour" min="0" max="12" value="${esc(s.owl_day_start_hour || '6')}" />
          </div>
          <div class="form-row">
            <label class="form-label">Группа света (Киев)</label>
            <input class="input-field tabular" id="stGroup" value="${esc(s.blackout_group || '1.1')}" />
          </div>
        </div>

        <div class="form-row">
          <label class="form-label">Адрес (для подписи в шапке)</label>
          <input class="input-field" id="stAddress" value="${esc(s.blackout_address || 'Київ')}" />
        </div>

        <div class="form-grid">
          <div class="form-row">
            <label class="form-label">Характер компаньона</label>
            <select class="input-field" id="stTone">
              <option value="playful" ${s.companion_tone !== 'calm' ? 'selected' : ''}>С подколами и драйвом</option>
              <option value="calm" ${s.companion_tone === 'calm' ? 'selected' : ''}>Спокойная поддержка</option>
            </select>
          </div>
          <div class="form-row">
            <label class="form-label">Эко-режим 3D (для слабого ноута)</label>
            <select class="input-field" id="stEco30">
              <option value="1" ${s.eco_fps_30 !== '0' ? 'selected' : ''}>Вкл · 30 кадров + автопауза</option>
              <option value="0" ${s.eco_fps_30 === '0' ? 'selected' : ''}>60 кадров</option>
            </select>
          </div>
        </div>

        <div class="form-row">
          <label class="form-label">Своя 3D-модель (.vrm / .glb) — просто перетащи на персонажа или выбери файл</label>
          <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
            <button type="button" class="btn-secondary" id="stUploadVrmBtn">Загрузить .vrm / .glb</button>
            ${customModels.map((m) => `<button type="button" class="char-chip" data-pick-vrm="${esc(m.url)}">${esc(m.name)}</button>`).join('')}
          </div>
          <div class="card-sub">Модели Тэто, Аяки и Ху Тао в формате .vrm можно скачать на VRoid Hub или Sketchfab и закинуть прямо сюда.</div>
        </div>

        <div class="form-row">
          <label class="form-label">Режим оформления</label>
          <select class="input-field" id="stThemeMode">
            <option value="adaptive" ${s.theme_mode !== 'wallpaper' ? 'selected' : ''}>Адаптивный матовый (под цвет обложки трека)</option>
            <option value="wallpaper" ${s.theme_mode === 'wallpaper' ? 'selected' : ''}>Классические обои (все 25 прошлых тем)</option>
          </select>
        </div>

        <div id="stSkinsWrap" style="display:${s.theme_mode === 'wallpaper' ? 'block' : 'none'};">
          <div class="skins-grid">
            ${skins.map((sk) => `
              <button type="button" class="skin-tile ${s.wallpaper_skin_id === sk.id ? 'active' : ''}" data-pick-skin="${esc(sk.id)}">
                <img src="${esc(sk.img)}" alt="" loading="lazy" />
                <span>${esc(sk.name)}</span>
              </button>
            `).join('')}
          </div>
        </div>

        <div class="form-row">
          <label class="form-label">Ключ ИИ для свободного чата (необязательно, хранится зашифрованно)</label>
          <input class="input-field" type="password" id="stGeminiKey" placeholder="${s.has_gemini_api_key ? 'Ключ сохранён (введи новый для замены)' : 'Оставь пустым для локального режима'}" />
        </div>

        <button class="btn-primary" type="submit">Сохранить настройки</button>
      </form>
    `);

    let pickedSkin = s.wallpaper_skin_id || (skins[0]?.id || '');
    const modeSel = document.getElementById('stThemeMode');
    modeSel.addEventListener('change', () => {
      document.getElementById('stSkinsWrap').style.display = modeSel.value === 'wallpaper' ? 'block' : 'none';
    });

    document.querySelectorAll('[data-pick-skin]').forEach((b) => {
      b.addEventListener('click', () => {
        pickedSkin = b.dataset.pickSkin;
        document.querySelectorAll('[data-pick-skin]').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
      });
    });

    document.getElementById('stUploadVrmBtn').addEventListener('click', () => {
      closeModal();
      document.getElementById('vrmFileInput').click();
    });

    document.querySelectorAll('[data-pick-vrm]').forEach((b) => {
      b.addEventListener('click', async () => {
        await apiPost('/api/settings', { companion_id: 'custom_vrm', companion_vrm_file: b.dataset.pickVrm, companion_enabled: '1' });
        closeModal();
        showToast('3D-модель активирована');
        await loadDashboard(false);
      });
    });

    document.getElementById('settingsForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        owl_day_start_hour: document.getElementById('stOwlHour').value,
        blackout_group: document.getElementById('stGroup').value.trim() || '1.1',
        blackout_address: document.getElementById('stAddress').value.trim(),
        companion_tone: document.getElementById('stTone').value,
        eco_fps_30: document.getElementById('stEco30').value,
        theme_mode: modeSel.value,
        wallpaper_skin_id: pickedSkin,
      };
      const gk = document.getElementById('stGeminiKey').value.trim();
      if (gk) payload.gemini_api_key = gk;
      await apiPost('/api/settings', payload);
      closeModal();
      showToast('Настройки сохранены');
      await loadDashboard(false);
    });
  }

  function openGoalsModal() {
    const s = state.dashboard?.settings || {};
    openModal(`
      <div class="modal-head">
        <h3>Недельные цели для радара</h3>
        <button class="btn-ghost" data-close-modal>✕</button>
      </div>
      <form id="goalsForm" style="display:flex; flex-direction:column; gap:10px;">
        <div class="form-grid">
          <div class="form-row"><label class="form-label">Спорт (мин/нед)</label><input class="input-field tabular" type="number" id="gSport" value="${esc(s.weekly_goal_sport_min || '210')}" /></div>
          <div class="form-row"><label class="form-label">Работа (часов/нед)</label><input class="input-field tabular" type="number" id="gWorkH" value="${esc(s.weekly_goal_work_hours || '28')}" /></div>
          <div class="form-row"><label class="form-label">Хобби (мин/нед)</label><input class="input-field tabular" type="number" id="gHobby" value="${esc(s.weekly_goal_hobby_min || '120')}" /></div>
          <div class="form-row"><label class="form-label">Музыка (дней/нед)</label><input class="input-field tabular" type="number" id="gMusic" min="1" max="7" value="${esc(s.weekly_goal_music_days || '7')}" /></div>
        </div>
        <button class="btn-primary" type="submit">Сохранить цели</button>
      </form>
    `);
    document.getElementById('goalsForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      await apiPost('/api/settings', {
        weekly_goal_sport_min: document.getElementById('gSport').value,
        weekly_goal_work_hours: document.getElementById('gWorkH').value,
        weekly_goal_hobby_min: document.getElementById('gHobby').value,
        weekly_goal_music_days: document.getElementById('gMusic').value,
      });
      closeModal();
      state.radarData = null;
      await loadDashboard(false);
      if (state.view === 'stats') switchView('stats');
      showToast('Цели обновлены');
    });
  }

  // ================= VIEW EVENT BINDING =================

  function bindViewHandlers() {
    const root = document.getElementById('viewRoot');

    // Jump buttons
    root.querySelectorAll('[data-jump-view]').forEach((el) => {
      el.addEventListener('click', () => switchView(el.dataset.jumpView));
    });

    // Pick date from week ribbon & shift buttons
    root.querySelectorAll('[data-pick-date]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedDate = btn.dataset.pickDate;
        loadDashboard(false);
      });
    });

    root.querySelectorAll('[data-shift-day]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const delta = Number(btn.dataset.shiftDay) || 0;
        const [y, m, d] = (state.selectedDate || state.dashboard.owlDate).split('-').map(Number);
        const dt = new Date(y, m - 1, d + delta);
        state.selectedDate = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
        loadDashboard(false);
      });
    });

    // Blackout cells click toggle
    root.querySelectorAll('[data-toggle-bo]').forEach((cell) => {
      cell.addEventListener('click', async () => {
        await apiPost('/api/blackout/toggle-slot', { owl_date: state.selectedDate, slotIdx: Number(cell.dataset.toggleBo) });
        await loadDashboard(false);
      });
    });

    document.getElementById('syncBlackoutBtn')?.addEventListener('click', async (e) => {
      e.target.disabled = true;
      const grp = state.dashboard?.blackout?.group || 'света';
      showToast(`Обновляю график ${grp}…`);
      try {
        const r = await apiPost('/api/blackout/sync', { owl_date: state.selectedDate });
        showToast(r.ok ? `График ${grp} обновлён (${r.source})` : 'Не удалось получить новый график');
        await loadDashboard(false);
      } finally { e.target.disabled = false; }
    });

    document.getElementById('pasteBlackoutBtn')?.addEventListener('click', openPasteBlackoutModal);
    document.getElementById('addBlockBtn')?.addEventListener('click', openAddBlockModal);

    document.getElementById('snapLightBtn')?.addEventListener('click', async () => {
      const r = await apiPost('/api/timeblocks/snap-light', { owl_date: state.selectedDate });
      showToast(r.moved > 0 ? `Перенесено блоков в светлые окна: ${r.moved}` : 'Все рабочие блоки уже попадают на свет!');
      await loadDashboard(false);
    });

    document.getElementById('quickOwlShiftBtn')?.addEventListener('click', async () => {
      const p1 = state.dashboard?.projects?.[0];
      await apiPost('/api/timeblocks/add', {
        owl_date: state.selectedDate,
        start_clock: '16:00',
        end_clock: '21:00',
        title: p1 ? p1.title : 'Видео и сценарии',
        project_id: p1 ? p1.id : 0,
        color: p1 ? p1.color : '#22c55e',
      });
      showToast('Смена совы 16:00–21:00 добавлена');
      await loadDashboard(false);
    });

    root.querySelectorAll('[data-toggle-block]').forEach((el) => {
      el.addEventListener('click', async () => {
        const blk = (state.dashboard?.timeBlocks || []).find((b) => b.id === Number(el.dataset.toggleBlock));
        if (!blk) return;
        await apiPost('/api/timeblocks/update', { id: blk.id, is_done: !blk.is_done });
        await loadDashboard(false);
      });
    });

    root.querySelectorAll('[data-del-block]').forEach((el) => {
      el.addEventListener('click', async () => {
        await apiPost('/api/timeblocks/delete', { id: Number(el.dataset.delBlock) });
        await loadDashboard(false);
      });
    });

    // Plans
    root.querySelectorAll('[data-plan-scope]').forEach((b) => {
      b.addEventListener('click', () => {
        state.planScope = b.dataset.planScope;
        renderCurrentView();
      });
    });

    document.getElementById('quickPlanForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const inp = document.getElementById('quickPlanInput');
      if (!inp.value.trim()) return;
      await apiPost('/api/plans/add', {
        title: inp.value.trim(),
        plan_date: state.selectedDate,
        scope: state.planScope === 'work' ? 'work' : 'personal',
      });
      inp.value = '';
      await loadDashboard(false);
    });

    document.getElementById('undatedPlanForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const inp = document.getElementById('undatedPlanInput');
      if (!inp.value.trim()) return;
      await apiPost('/api/plans/add', { title: inp.value.trim(), list_type: 'global' });
      inp.value = '';
      await loadDashboard(false);
    });

    root.querySelectorAll('[data-toggle-plan]').forEach((b) => {
      b.addEventListener('click', async () => {
        await apiPost('/api/plans/toggle', { id: Number(b.dataset.togglePlan) });
        await loadDashboard(false);
      });
    });

    root.querySelectorAll('[data-del-plan]').forEach((b) => {
      b.addEventListener('click', async () => {
        await apiPost('/api/plans/delete', { id: Number(b.dataset.delPlan) });
        await loadDashboard(false);
      });
    });

    // Habits
    document.getElementById('quickHabitForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const inp = document.getElementById('quickHabitInput');
      if (!inp.value.trim()) return;
      await apiPost('/api/habits/add', { title: inp.value.trim() });
      inp.value = '';
      await loadDashboard(false);
    });

    root.querySelectorAll('[data-toggle-habit]').forEach((b) => {
      b.addEventListener('click', async () => {
        await apiPost('/api/habits/toggle', { id: Number(b.dataset.toggleHabit), date_str: b.dataset.habitDate });
        await loadDashboard(false);
      });
    });

    root.querySelectorAll('[data-del-habit]').forEach((b) => {
      b.addEventListener('click', async () => {
        await apiPost('/api/habits/delete', { id: Number(b.dataset.delHabit) });
        await loadDashboard(false);
      });
    });

    // Quick mood tile on Today
    document.getElementById('quickMoodTile')?.addEventListener('click', () => switchView('diary'));

    // Spheres
    document.getElementById('addSphereBtn')?.addEventListener('click', openAddSphereModal);
    document.getElementById('addSphereBtnStats')?.addEventListener('click', openAddSphereModal);
    root.querySelectorAll('[data-del-sphere]').forEach((b) => {
      b.addEventListener('click', async () => {
        await apiPost('/api/spheres/delete', { id: Number(b.dataset.delSphere) });
        state.radarData = null;
        await loadDashboard(false);
      });
    });

    // Activity 1-click rules
    root.querySelectorAll('[data-rule-app]').forEach((sel) => {
      sel.addEventListener('change', async () => {
        const row = sel.closest('.top-app-row');
        const catSel = row.querySelector('[data-rule-field="category"]');
        const projSel = row.querySelector('[data-rule-field="project"]');
        await apiPost('/api/activity/rule', {
          pattern: sel.dataset.ruleApp,
          display_name: sel.dataset.ruleDisp,
          category: catSel.value,
          project_id: Number(projSel.value) || 0,
        });
        showToast(`Правило для «${sel.dataset.ruleDisp}» обновлено`);
        await loadDashboard(false);
      });
    });

    // Projects
    document.getElementById('addProjectBtn')?.addEventListener('click', () => {
      openModal(`
        <div class="modal-head"><h3>Новый проект</h3><button class="btn-ghost" data-close-modal>✕</button></div>
        <form id="newProjForm" style="display:flex; flex-direction:column; gap:10px;">
          <input class="input-field" id="npTitle" placeholder="Название проекта" required />
          <input class="input-field" id="npSub" placeholder="Короткое описание цели" />
          <div class="form-grid">
            <input class="input-field" id="npIcon" value="🚀" />
            <input class="input-field" type="color" id="npColor" value="#38bdf8" style="padding:3px;" />
          </div>
          <button class="btn-primary" type="submit">Создать проект</button>
        </form>
      `);
      document.getElementById('newProjForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        await apiPost('/api/projects/add', {
          title: document.getElementById('npTitle').value,
          subtitle: document.getElementById('npSub').value,
          icon: document.getElementById('npIcon').value,
          color: document.getElementById('npColor').value,
        });
        closeModal();
        await loadDashboard(false);
      });
    });

    root.querySelectorAll('[data-proj-status]').forEach((sel) => {
      sel.addEventListener('change', async () => {
        await apiPost('/api/projects/update', { id: Number(sel.dataset.projStatus), status: sel.value });
        await loadDashboard(false);
      });
    });

    root.querySelectorAll('[data-add-pitem]').forEach((b) => {
      b.addEventListener('click', () => {
        const pid = Number(b.dataset.addPitem);
        const isMoney = b.dataset.isMoney === '1';
        openModal(`
          <div class="modal-head"><h3>Добавить в проект</h3><button class="btn-ghost" data-close-modal>✕</button></div>
          <form id="piForm" style="display:flex; flex-direction:column; gap:10px;">
            <select class="input-field" id="piKind">
              ${isMoney ? '<option value="order">Коммерческий заказ ($)</option><option value="case">Кейс в портфолио</option>' : ''}
              <option value="task">Шаг / задача</option>
              <option value="idea">Идея</option>
            </select>
            <input class="input-field" id="piTitle" placeholder="Что нужно сделать или какой заказ?" required />
            ${isMoney ? `<input class="input-field tabular" type="number" id="piUsd" placeholder="Сумма заказа в $" value="0" min="0" />` : ''}
            <button class="btn-primary" type="submit">Добавить</button>
          </form>
        `);
        document.getElementById('piForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          await apiPost('/api/projects/items/add', {
            project_id: pid,
            kind: document.getElementById('piKind').value,
            title: document.getElementById('piTitle').value,
            amount_usd: Number(document.getElementById('piUsd')?.value || 0),
          });
          closeModal();
          await loadDashboard(false);
        });
      });
    });

    root.querySelectorAll('[data-edit-proj]').forEach((b) => {
      b.addEventListener('click', () => {
        const p = (state.dashboard?.projects || []).find((x) => x.id === Number(b.dataset.editProj));
        if (!p) return;
        openModal(`
          <div class="modal-head"><h3>${esc(p.icon)} ${esc(p.title)}</h3><button class="btn-ghost" data-close-modal>✕</button></div>
          <form id="epForm" style="display:flex; flex-direction:column; gap:10px;">
            <div class="form-row"><label class="form-label">Дневная цель (минут)</label><input class="input-field tabular" type="number" id="epTarget" value="${p.daily_target_min || 0}" /></div>
            <div class="form-row"><label class="form-label">Заметки по проекту</label><textarea class="input-field" id="epNotes">${esc(p.notes || '')}</textarea></div>
            <button class="btn-primary" type="submit">Сохранить</button>
          </form>
        `);
        document.getElementById('epForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          await apiPost('/api/projects/update', {
            id: p.id,
            daily_target_min: Number(document.getElementById('epTarget').value) || 0,
            notes: document.getElementById('epNotes').value,
          });
          closeModal();
          await loadDashboard(false);
        });
      });
    });

    root.querySelectorAll('[data-toggle-pitem]').forEach((b) => {
      b.addEventListener('click', async () => {
        await apiPost('/api/projects/items/toggle', { id: Number(b.dataset.togglePitem) });
        await loadDashboard(false);
      });
    });

    root.querySelectorAll('[data-del-pitem]').forEach((b) => {
      b.addEventListener('click', async () => {
        await apiPost('/api/projects/items/delete', { id: Number(b.dataset.delPitem) });
        await loadDashboard(false);
      });
    });

    // Stats Radar
    root.querySelectorAll('[data-radar-period]').forEach((b) => {
      b.addEventListener('click', async () => {
        state.radarPeriod = b.dataset.radarPeriod;
        state.radarData = await apiGet(`/api/radar?period=${state.radarPeriod}&date=${encodeURIComponent(state.selectedDate)}`);
        renderCurrentView();
      });
    });
    document.getElementById('editGoalsBtn')?.addEventListener('click', openGoalsModal);

    // Calendar
    root.querySelectorAll('[data-cal-shift]').forEach((b) => {
      b.addEventListener('click', async () => {
        const sh = Number(b.dataset.calShift);
        if (sh === 0) {
          state.selectedDate = state.dashboard.todayOwl;
          state.calendarYm = state.selectedDate.slice(0, 7);
        } else {
          const [y, m] = (state.calendarYm || state.selectedDate.slice(0, 7)).split('-').map(Number);
          const next = new Date(y, m - 1 + sh, 1);
          state.calendarYm = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`;
        }
        state.calendarData = await apiGet(`/api/calendar?ym=${encodeURIComponent(state.calendarYm)}`);
        renderCurrentView();
      });
    });

    root.querySelectorAll('[data-cal-pick]').forEach((b) => {
      b.addEventListener('click', async () => {
        state.selectedDate = b.dataset.calPick;
        await loadDashboard(false);
      });
    });

    // Media + Tierlist
    document.getElementById('addMediaBtn')?.addEventListener('click', openAddMediaModal);
    document.getElementById('toggleTierlistBtn')?.addEventListener('click', () => {
      state.mediaViewMode = state.mediaViewMode === 'tierlist' ? 'grid' : 'tierlist';
      renderCurrentView();
    });
    root.querySelectorAll('[data-media-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        state.mediaTab = b.dataset.mediaTab;
        renderCurrentView();
      });
    });
    document.getElementById('mediaSearchInput')?.addEventListener('input', (e) => {
      state.mediaSearch = e.target.value;
      renderCurrentView();
    });
    root.querySelectorAll('[data-open-media]').forEach((el) => {
      el.addEventListener('click', () => {
        const it = (state.dashboard?.media || []).find((x) => x.id === Number(el.dataset.openMedia));
        if (it) openMediaDetailModal(it);
      });
    });

    // Diary (Sleep & Mood)
    root.querySelectorAll('[data-sleep-kind]').forEach((b) => {
      b.addEventListener('click', () => { state.sleepKind = b.dataset.sleepKind; renderCurrentView(); });
    });
    root.querySelectorAll('[data-sleep-days]').forEach((b) => {
      b.addEventListener('click', async () => {
        state.sleepDays = Number(b.dataset.sleepDays);
        state.sleepData = await apiGet(`/api/sleep/range?days=${state.sleepDays}&date=${encodeURIComponent(state.selectedDate)}`);
        renderCurrentView();
      });
    });
    document.getElementById('sleepForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await apiPost('/api/sleep/save', {
        owl_date: state.selectedDate,
        kind: state.sleepKind,
        bed_time: document.getElementById('sleepBed').value,
        wake_time: document.getElementById('sleepWake').value,
        note: document.getElementById('sleepNote').value,
      });
      state.sleepData = await apiGet(`/api/sleep/range?days=${state.sleepDays}&date=${encodeURIComponent(state.selectedDate)}`);
      showToast('Сон сохранён');
      await loadDashboard(false);
    });

    root.querySelectorAll('[data-pick-mood]').forEach((b) => {
      b.addEventListener('click', () => {
        const val = Number(b.dataset.pickMood);
        document.getElementById('moodScoreInput').value = String(val);
        root.querySelectorAll('[data-pick-mood]').forEach((x) => x.classList.toggle('active', Number(x.dataset.pickMood) === val));
      });
    });
    document.getElementById('moodForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await apiPost('/api/mood/save', {
        owl_date: state.selectedDate,
        score: Number(document.getElementById('moodScoreInput').value) || 7,
        note: document.getElementById('moodNoteInput').value,
      });
      showToast('Настроение сохранено');
      await loadDashboard(false);
    });

    // Chat
    document.getElementById('chatForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const inp = document.getElementById('chatInput');
      const txt = inp.value.trim();
      if (!txt) return;
      inp.value = '';
      inp.disabled = true;
      try {
        await apiPost('/api/chat/send', { text: txt });
        await loadDashboard(false);
        const box = document.getElementById('chatMessages');
        if (box) box.scrollTop = box.scrollHeight;
      } finally { inp.disabled = false; inp.focus(); }
    });
    document.getElementById('clearChatBtn')?.addEventListener('click', async () => {
      await apiPost('/api/chat/clear', {});
      await loadDashboard(false);
    });
  }

  // ================= GLOBAL SHELL BINDINGS =================

  function bindGlobalEvents() {
    // Menu & Top Nav
    const pop = document.getElementById('menuPopover');
    document.getElementById('menuTriggerBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      pop.classList.toggle('open');
    });
    document.addEventListener('click', (e) => {
      if (!pop.contains(e.target) && e.target.id !== 'menuTriggerBtn') pop.classList.remove('open');
    });

    document.querySelectorAll('#topNavPills .nav-pill, #menuPopover .menu-item').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });

    // Media controls
    document.querySelectorAll('[data-media-cmd]').forEach((btn) => {
      btn.addEventListener('click', () => apiPost('/api/media/control', { action: btn.dataset.mediaCmd }).catch(() => {}));
    });

    // Topbar right buttons
    document.getElementById('quickSearchBtn').addEventListener('click', openSearchModal);
    document.getElementById('quickAddBtn').addEventListener('click', openQuickAddModal);
    document.getElementById('openSettingsBtn').addEventListener('click', openSettingsModal);

    // Companion toggle & switcher
    const toggleComp = async () => {
      const cur = state.dashboard?.settings?.companion_enabled !== '0';
      await apiPost('/api/settings', { companion_enabled: cur ? '0' : '1' });
      await loadDashboard(false);
    };
    document.getElementById('toggleCompanionBtn').addEventListener('click', toggleComp);
    document.getElementById('hideCompanionBtn').addEventListener('click', toggleComp);
    document.getElementById('speechBubble').addEventListener('click', () => switchView('chat'));

    document.querySelectorAll('#companionSwitcher .char-chip[data-char]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await apiPost('/api/settings', { companion_id: btn.dataset.char, companion_enabled: '1' });
        await loadDashboard(false);
      });
    });

    document.getElementById('uploadVrmTrigger').addEventListener('click', () => {
      document.getElementById('vrmFileInput').click();
    });
    document.getElementById('vrmFileInput').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) window.v4CompanionStage?.uploadAndActivateModel(file);
      e.target.value = '';
    });

    // Modal backdrop close
    const bd = document.getElementById('modalBackdrop');
    bd.addEventListener('click', (e) => {
      if (e.target === bd || e.target.closest('[data-close-modal]')) closeModal();
    });

    // Keyboard shortcuts (Ctrl+K, Escape)
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openSearchModal();
      } else if (e.key === 'Escape') {
        closeModal();
        pop.classList.remove('open');
      }
    });

    // Ultra-light polling: ping every 5s, re-fetch dashboard ONLY when dataVersion changes
    setInterval(async () => {
      if (document.hidden) return;
      try {
        const ping = await apiGet('/api/ping');
        if (ping.dataVersion && ping.dataVersion !== state.lastDataVersion) {
          await loadDashboard(true);
        }
      } catch {}
    }, 5000);
  }

  // Boot
  bindGlobalEvents();
  loadDashboard(false);
})();
