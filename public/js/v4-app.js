/* ==========================================================================
   Личный помощник 4.0 — Pure Video-Faithful Personal OS
   Monochrome SVG icons | Local Inter font | Zero AI-slop chrome
   ========================================================================== */

(function () {
  'use strict';

  const APP_VERSION = '4.1.0';
  let modalClearTimer = 0;
  let animateNextRender = true;
  let viewAnimTimer = 0;
  let lastCaptionText = '';

  const state = {
    view: 'today', // 'today' | 'plans' | 'projects' | 'media' | 'activity' | 'settings'
    settingsTab: 'themes', // 'themes' | 'vrm' | 'music' | 'schedule'
    themeCatFilter: 'all', // 'all' | 'anime' | 'games' | 'dark' | 'light'
    plansTab: 'list', // 'list' | 'calendar'
    activityTab: 'pc', // 'pc' | 'sleep' | 'habits'
    sleepKind: 'main', // 'main' | 'nap'
    sleepDays: 7,
    sleepFormOpen: false,
    mediaTypeFilter: 'all', // 'all' | 'movie' | 'series' | 'anime' | 'book'
    mediaStatusFilter: 'all', // 'all' | 'unwatched'
    mediaSearch: '',
    tierFilter: 'all', // 'all' | 'S' | 'A' | 'B' | 'C' | 'D' | 'none'
    selectedDate: '',
    calendarYm: '',
    dashboard: null,
    calendarData: null,
    sleepData: null,
    lastDataVersion: 0,
    posterResults: [],
  };

  const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const MONTHS_NOM = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
  const WEEKDAYS_LONG = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];
  const CAT_META = {
    work: { label: 'Работа', color: '#9bbd7d' },
    video: { label: 'Видео', color: '#b89ae0' },
    social: { label: 'Общение', color: '#8cb9e5' },
    gaming: { label: 'Игры', color: '#d98276' },
    other: { label: 'Другое', color: '#7a7d76' },
  };

  // Crisp monochrome Lucide-style SVG icons (ZERO OS emojis!)
  const IC = {
    plus: '<svg class="ic ic-sm" viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    x: '<svg class="ic ic-sm" viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    check: '<svg class="ic ic-sm" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>',
    chevL: '<svg class="ic ic-sm" viewBox="0 0 24 24"><polyline points="15 18 9 12 15 6"/></svg>',
    chevR: '<svg class="ic ic-sm" viewBox="0 0 24 24"><polyline points="9 18 15 12 9 6"/></svg>',
    chevD: '<svg class="ic ic-sm" viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"/></svg>',
    arrowUR: '<svg class="ic ic-sm" viewBox="0 0 24 24"><line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/></svg>',
    moon: '<svg class="ic ic-sm" viewBox="0 0 24 24"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
    sun: '<svg class="ic ic-sm" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>',
    smile: '<svg class="ic ic-sm" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>',
    monitor: '<svg class="ic ic-sm" viewBox="0 0 24 24"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>',
    headphones: '<svg class="ic ic-sm" viewBox="0 0 24 24"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>',
    bolt: '<svg class="ic ic-sm" viewBox="0 0 24 24"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    pulse: '<svg class="ic ic-sm" viewBox="0 0 24 24"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>',
    dumbbell: '<svg class="ic ic-sm" viewBox="0 0 24 24"><path d="M6.5 6.5l11 11M21 21l-1-1M3 3l1 1M18 22l4-4M2 6l4-4M3 10l7-7M14 21l7-7"/></svg>',
    briefcase: '<svg class="ic ic-sm" viewBox="0 0 24 24"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/></svg>',
    palette: '<svg class="ic ic-sm" viewBox="0 0 24 24"><circle cx="13.5" cy="6.5" r=".5"/><circle cx="17.5" cy="10.5" r=".5"/><circle cx="8.5" cy="7.5" r=".5"/><circle cx="6.5" cy="12.5" r=".5"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.65-.75 1.65-1.69 0-.44-.18-.84-.44-1.13-.29-.29-.44-.65-.44-1.13a1.64 1.64 0 0 1 1.67-1.67h2c3.05 0 5.55-2.5 5.55-5.55C21.97 6.01 17.46 2 12 2z"/></svg>',
    flame: '<svg class="ic ic-sm" viewBox="0 0 24 24"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>',
    trophy: '<svg class="ic ic-sm" viewBox="0 0 24 24"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>',
    search: '<svg class="ic ic-sm" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.65" y2="16.65"/></svg>',
    target: '<svg class="ic ic-sm" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></svg>',
    refresh: '<svg class="ic ic-sm" viewBox="0 0 24 24"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>',
    clock: '<svg class="ic ic-sm" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
    layers: '<svg class="ic ic-sm" viewBox="0 0 24 24"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',
    music: '<svg class="ic ic-sm" viewBox="0 0 24 24"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
    edit: '<svg class="ic ic-sm" viewBox="0 0 24 24"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>',
    pause: '<svg class="ic ic-sm" viewBox="0 0 24 24"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>',
    play: '<svg class="ic ic-sm" viewBox="0 0 24 24"><polygon points="6 4 20 12 6 20 6 4"/></svg>',
  };

  // ================= HELPERS =================

  function esc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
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

  function fmtDateFullRu(dateStr) {
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || '';
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return `${WEEKDAYS_LONG[dt.getDay()]}, ${d} ${MONTHS_GEN[m - 1]}`;
  }

  function fmtDateShortRu(dateStr) {
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || '';
    const [y, m, d] = dateStr.split('-').map(Number);
    return `${d} ${MONTHS_GEN[m - 1]} ${y}`;
  }

  function shiftDateStr(dateStr, deltaDays) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d + deltaDays);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }

  function owlSlotToClock(slotIdx, owlStart) {
    const total = ((slotIdx * 30) + owlStart * 60) % 1440;
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  }

  let toastTimer = 0;
  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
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

  function syncSlidingPills(scope = document) {
    if (!scope || !scope.querySelectorAll) return;
    const groups = scope.querySelectorAll('.pill-group, #alcoveCharTabs, #mainNavTabs');
    groups.forEach((group) => {
      const activeBtn = group.querySelector('.pill-tab.active, .alcove-tab.active, .top-nav-tab.active');
      let thumb = group.querySelector(':scope > .ios-seg-thumb');
      const created = !thumb;
      if (!activeBtn) {
        if (thumb) thumb.style.width = '0px';
        return;
      }
      if (!thumb) {
        thumb = document.createElement('span');
        thumb.className = 'ios-seg-thumb no-anim';
        thumb.setAttribute('aria-hidden', 'true');
        group.insertBefore(thumb, group.firstChild);
        group.classList.add('has-seg-thumb');
      }
      const x = activeBtn.offsetLeft;
      const w = activeBtn.offsetWidth;
      thumb.style.width = `${w}px`;
      thumb.style.transform = `translate3d(${x}px, 0, 0)`;
      if (created) {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => thumb?.classList.remove('no-anim'));
        });
      }
    });
  }

  function popCaption(el, text) {
    if (!el) return;
    const next = text || '';
    if (next && next !== lastCaptionText) {
      el.classList.remove('speech-pop');
      void el.offsetWidth;
      el.classList.add('speech-pop');
    }
    lastCaptionText = next;
  }
  window.v4PopSpeech = popCaption;

  function openModal(html, extraClass = '') {
    clearTimeout(modalClearTimer);
    const bd = document.getElementById('modalBackdrop');
    const card = document.getElementById('modalCard');
    card.className = `modal-card ${extraClass}`.trim();
    card.innerHTML = html;
    bd.classList.add('open');
  }

  function closeModal() {
    const bd = document.getElementById('modalBackdrop');
    const card = document.getElementById('modalCard');
    bd.classList.remove('open');
    clearTimeout(modalClearTimer);
    modalClearTimer = setTimeout(() => {
      if (!bd.classList.contains('open')) card.innerHTML = '';
    }, 240);
  }

  // ================= AMBIENT THEME, LIVE SPOTIFY & 3D VRM SYNC =================

  function applyThemeAndMedia(d) {
    const s = d.settings || {};
    const m = d.liveMedia || {};

    const titleEl = document.getElementById('mediaTitle');
    const artistEl = document.getElementById('mediaArtist');
    const coverEl = document.getElementById('mediaCover');
    const playBtn = document.getElementById('mediaPlayBtn');
    const eqEl = document.getElementById('mediaEq');

    if (m.title) {
      titleEl.textContent = m.title;
      const appSub = m.app ? ` · ${m.app}` : '';
      artistEl.textContent = (m.artist || 'Сейчас играет') + appSub;
      playBtn.innerHTML = m.status === 'Playing' ? IC.pause : IC.play;
      coverEl.innerHTML = m.cover_data ? `<img src="${esc(m.cover_data)}" alt="" />` : IC.music;
      eqEl?.classList.toggle('playing', m.status === 'Playing');
    } else {
      titleEl.textContent = d.music?.topTrack ? d.music.topTrack.title : 'Музыка на паузе';
      artistEl.textContent = d.music?.topTrack ? (d.music.topTrack.artist || 'Трек месяца') : 'Подключено к Spotify';
      playBtn.innerHTML = IC.play;
      coverEl.innerHTML = d.music?.topTrack?.cover_data ? `<img src="${esc(d.music.topTrack.cover_data)}" alt="" />` : IC.music;
      eqEl?.classList.remove('playing');
    }

    const chars = d.companion?.characters || [];
    const activeCharId = s.active_character || d.companion?.activeCharacter?.id || 'shenhe';
    const charObj = chars.find((c) => c.id === activeCharId) || d.companion?.activeCharacter || {
      id: 'shenhe', name: 'Шэнь Хэ', shortName: 'Шэнь Хэ',
      ambientHex: '#254a52', rimHex: '#7ee2d1', resolvedVrmUrl: s.vrm_model_url || '/vrm/AvatarSample_A.vrm', hasCustomVrm: false,
    };

    const wallEl = document.getElementById('wallpaperLayer');
    const op = Math.max(0.12, Math.min(0.72, parseFloat(s.wallpaper_opacity || '0.32') || 0.32));
    document.documentElement.style.setProperty('--wallpaper-opacity', String(op));

    const colorSource = s.color_source || 'character'; // 'character' | 'spotify' | 'custom'
    const adaptToMusic = s.media_adaptive_tint !== '0';
    let resolvedAccent = charObj.ambientHex || '#254a52';

    if (colorSource === 'spotify') {
      resolvedAccent = (m.title && m.accent_hex) ? m.accent_hex : (charObj.ambientHex || '#4c5633');
    } else if (colorSource === 'custom') {
      resolvedAccent = s.custom_accent_hex || '#4c5633';
    } else {
      resolvedAccent = charObj.ambientHex || '#254a52';
    }

    if (s.theme_mode === 'custom_wallpaper' && s.custom_wallpaper_url) {
      document.body.classList.add('wallpaper-mode');
      wallEl.style.backgroundImage = `url('${s.custom_wallpaper_url}')`;
      if (colorSource === 'spotify' && adaptToMusic && m.title && m.accent_hex) resolvedAccent = m.accent_hex;
    } else if (s.theme_mode === 'wallpaper' && Array.isArray(window.V4_WALLPAPER_SKINS)) {
      const skin = window.V4_WALLPAPER_SKINS.find((x) => x.id === s.wallpaper_skin_id) || window.V4_WALLPAPER_SKINS[0];
      if (skin) {
        document.body.classList.add('wallpaper-mode');
        wallEl.style.backgroundImage = `url('${skin.img}')`;
        if (colorSource === 'spotify' && adaptToMusic && m.title && m.accent_hex) {
          resolvedAccent = m.accent_hex;
        } else if (colorSource === 'custom') {
          resolvedAccent = s.custom_accent_hex || skin.colors?.pink || '#4c5633';
        }
      }
    } else {
      document.body.classList.remove('wallpaper-mode');
      wallEl.style.backgroundImage = '';
    }
    document.documentElement.style.setProperty('--accent-tint', resolvedAccent);

    // Sync dedicated 3D Studio Alcove & character tabs
    const vrmEnabled = s.vrm_enabled !== '0';
    document.body.classList.toggle('vrm-active', vrmEnabled);
    const topVrmBtn = document.getElementById('toggleVrmTopBtn');
    topVrmBtn?.classList.toggle('active', vrmEnabled);

    document.querySelectorAll('#alcoveCharTabs [data-char]').forEach((el) => {
      el.classList.toggle('active', el.dataset.char === charObj.id);
    });
    const tabsEl = document.getElementById('alcoveCharTabs');
    if (tabsEl?.parentElement) syncSlidingPills(tabsEl.parentElement);

    const hintEl = document.getElementById('alcoveModelHint');
    if (hintEl) {
      hintEl.textContent = charObj.hasCustomVrm ? `${charObj.name} · 3D` : `${charObj.shortName} · базовая 3D (перетащи .vrm)`;
    }

    if (window.v4VrmStage) {
      const bubbleTxt = d.companion?.bubble || '';
      window.v4VrmStage.setCaption(bubbleTxt);
      popCaption(document.getElementById('vrmFloatCaption'), bubbleTxt);
      window.v4VrmStage.configure({
        enabled: vrmEnabled,
        url: charObj.resolvedVrmUrl || s.vrm_model_url || '/vrm/AvatarSample_A.vrm',
        characterId: charObj.id,
        eco30: s.eco_fps_30 !== '0',
        accentHex: resolvedAccent,
        rimHex: colorSource === 'character' ? charObj.rimHex : resolvedAccent,
      });
    }
  }

  // ================= DATA LOADING & NAVIGATION =================

  async function loadDashboard(silent = false) {
    let d;
    try {
      const q = state.selectedDate ? `?date=${encodeURIComponent(state.selectedDate)}` : '';
      d = await apiGet(`/api/dashboard${q}`);
    } catch (err) {
      if (!silent) {
        document.getElementById('viewRoot').innerHTML = `<div class="card">Нет связи с локальным сервисом: ${esc(err.message)}</div>`;
      }
      return;
    }

    state.dashboard = d;
    state.lastDataVersion = d.dataVersion || 0;
    if (!state.selectedDate) state.selectedDate = d.owlDate;
    if (!state.calendarYm) state.calendarYm = d.owlDate.slice(0, 7);

    applyThemeAndMedia(d);
    if (!silent) {
      renderView();
    } else {
      const tag = document.activeElement?.tagName;
      const modalOpen = document.getElementById('modalBackdrop').classList.contains('open');
      if (!modalOpen && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
        renderView();
      }
    }
  }

  async function switchView(viewName) {
    const legacyMap = { stats: 'activity', diary: 'activity', calendar: 'plans' };
    if (viewName === 'diary') state.activityTab = 'sleep';
    if (viewName === 'calendar') state.plansTab = 'calendar';
    const nextView = legacyMap[viewName] || viewName;
    state.view = nextView;
    animateNextRender = true;

    document.querySelectorAll('#mainNavTabs [data-view]').forEach((el) => {
      el.classList.toggle('active', el.dataset.view === nextView);
    });
    const navTabs = document.getElementById('mainNavTabs');
    if (navTabs?.parentElement) syncSlidingPills(navTabs.parentElement);
    document.getElementById('openSettingsBtn')?.classList.toggle('active', nextView === 'settings');

    if (nextView === 'plans' && state.plansTab === 'calendar') {
      state.calendarData = await apiGet(`/api/calendar?ym=${encodeURIComponent(state.calendarYm || state.selectedDate.slice(0, 7))}`);
    } else if (nextView === 'activity' && state.activityTab === 'sleep') {
      state.sleepData = await apiGet(`/api/sleep/range?days=${state.sleepDays}&date=${encodeURIComponent(state.selectedDate)}`);
    }
    renderView();
    document.getElementById('appViewport').scrollTop = 0;
  }

  function renderView() {
    const d = state.dashboard;
    if (!d) return;
    const root = document.getElementById('viewRoot');
    try {
      if (state.view === 'today') root.innerHTML = renderToday(d);
      else if (state.view === 'plans') root.innerHTML = renderPlans(d);
      else if (state.view === 'projects') root.innerHTML = renderProjects(d);
      else if (state.view === 'media') root.innerHTML = renderMedia(d);
      else if (state.view === 'activity') root.innerHTML = renderActivity(d);
      else if (state.view === 'settings') root.innerHTML = renderSettings(d);
      bindViewEvents();
      syncSlidingPills(document);
      if (animateNextRender) {
        animateNextRender = false;
        clearTimeout(viewAnimTimer);
        root.classList.remove('view-animating');
        void root.offsetWidth;
        root.classList.add('view-animating');
        viewAnimTimer = setTimeout(() => root.classList.remove('view-animating'), 520);
      }
    } catch (err) {
      console.error('[renderView error]', err);
      showToast('Ошибка экрана: ' + err.message);
    }
  }
  window.v4RefreshDashboard = () => loadDashboard(false);

  // ================= SCREEN 1: СЕГОДНЯ (CALM 3-BLOCK DESIGN) =================

  function hasBlockConflict(block, blackout) {
    if (!blackout?.halfHours) return false;
    const a = Math.max(0, Math.floor(block.start_min / 30));
    const b = Math.min(48, Math.ceil(block.end_min / 30));
    for (let i = a; i < b; i++) {
      if (blackout.halfHours[i] === 'off') return true;
    }
    return false;
  }

  function renderToday(d) {
    const bo = d.blackout || {};
    const owlStart = d.owlStartHour ?? 6;
    const blocks = d.timeBlocks || [];
    const conflicts = blocks.filter((b) => !b.is_done && hasBlockConflict(b, bo)).length;
    const isToday = d.owlDate === d.todayOwl;

    // Unified task list (today + overdue, NO Personal/Work clutter)
    const allDayPlans = [...(d.plans?.today || []), ...(d.plans?.overdue || [])];
    const plansHtml = allDayPlans.length
      ? allDayPlans.map((p) => `
          <div class="plan-row ${p.is_done ? 'done' : ''}">
            <button class="check-dot ${p.is_done ? 'checked' : ''}" data-toggle-plan="${p.id}">${IC.check}</button>
            <span class="plan-text">${esc(p.title)}</span>
            ${p.plan_date && p.plan_date < d.owlDate && !p.is_done ? `<span class="subtle tabular">${esc(p.plan_date.slice(5))}</span>` : ''}
            ${p.remind_time ? `<span class="subtle tabular">${esc(p.remind_time)}</span>` : ''}
            <button class="row-del" data-del-plan="${p.id}" title="Удалить">${IC.x}</button>
          </div>
        `).join('')
      : `<div class="muted" style="padding:8px 2px;">На сегодня задач нет</div>`;

    // Blackout 48 half-hour slots
    let hourTicks = '';
    for (let i = 0; i < 12; i++) {
      const h = (owlStart + i * 2) % 24;
      hourTicks += `<span class="tabular">${String(h).padStart(2, '0')}</span>`;
    }
    const boSlots = (bo.halfHours || new Array(48).fill('unknown')).map((st, idx) => {
      const c1 = owlSlotToClock(idx, owlStart);
      const c2 = owlSlotToClock(idx + 1, owlStart);
      const lbl = st === 'off' ? 'Отключение' : st === 'light' ? 'Свет есть' : st === 'maybe' ? 'Возможно' : 'Нет данных';
      return `<div class="bo-slot ${st}" data-toggle-bo="${idx}" title="${c1}–${c2} · ${lbl}"></div>`;
    }).join('');
    const nowPct = isToday ? ((d.nowOwlMin / 1440) * 100).toFixed(2) : -1;

    let lightWinsText = '';
    if ((bo.lightWindows || []).length) {
      lightWinsText = bo.lightWindows.map((w) => `${w.startClock}–${w.endClock}`).join(' · ');
    } else if (bo.rawTomorrow?.slots?.length) {
      const tw = bo.rawTomorrow.slots
        .filter((s) => s.type === 'NotPlanned' && (Number(s.end) - Number(s.start)) >= 60)
        .map((s) => {
          const f = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
          return `${f(Number(s.start))}–${Number(s.end) === 1440 ? '00:00' : f(Number(s.end))}`;
        });
      if (tw.length) lightWinsText = `завтра ${tw.join(' · ')}`;
    }

    const blocksHtml = blocks.length
      ? blocks.map((b) => {
          const conf = !b.is_done && hasBlockConflict(b, bo);
          return `
            <div class="block-row ${conf ? 'conflict' : ''} ${b.is_done ? 'done' : ''}">
              <button class="check-dot ${b.is_done ? 'checked' : ''}" data-toggle-block="${b.id}">${IC.check}</button>
              <span class="tabular" style="font-weight:600; min-width:92px;">${b.start_clock}–${b.end_clock}</span>
              <span style="flex:1; min-width:0;">${esc(b.title)}</span>
              ${conf ? `<span class="status-tag off">Без света</span>` : ''}
              <button class="row-del" data-del-block="${b.id}">${IC.x}</button>
            </div>
          `;
        }).join('')
      : `<button class="soft-pill" id="quickOwlShiftBtn" style="align-self:flex-start;">${IC.plus}<span>Поставить смену: 16:00–21:00 Видео и сценарии</span></button>`;

    const sleepMain = d.sleep?.todayMain;
    const act = d.activity || {};
    const boDotCls = bo.currentStatus === 'off' ? 'off' : bo.currentStatus === 'light' ? 'ok' : 'neutral';
    const boSummaryVal = bo.currentStatus === 'off' ? 'Отключение' : bo.currentStatus === 'light' ? 'Есть свет' : 'Нет данных';
    const boStatusTag = bo.currentStatus === 'off'
      ? `<span class="status-tag off">Нет света · ${esc(bo.group || '47.1')}</span>`
      : bo.currentStatus === 'light'
      ? `<span class="status-tag ok">Свет есть · ${esc(bo.group || '47.1')}</span>`
      : `<span class="status-tag">Группа ${esc(bo.group || '47.1')}</span>`;

    const sleepMoodTxt = (sleepMain || d.mood)
      ? `${sleepMain ? fmtDurMin(sleepMain.duration_min) : '—'}${d.mood ? ` · ${d.mood.score}/10` : ''}`
      : 'Отметить';

    return `
      <header class="page-header">
        <div>
          <h1 class="page-title">${isToday ? 'Сегодня' : fmtDateShortRu(d.owlDate)}</h1>
          <div class="page-sub">${fmtDateFullRu(d.owlDate)}</div>
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <button class="circle-btn" data-shift-day="-1" title="Вчера">${IC.chevL}</button>
          <button class="soft-pill" id="jumpTodayBtn" ${isToday ? 'style="opacity:0.55;"' : ''}>Сегодня</button>
          <button class="circle-btn" data-shift-day="1" title="Завтра">${IC.chevR}</button>
        </div>
      </header>

      <div class="today-clean-stack">
        <!-- Block 1: 3 Compact KPI Chips -->
        <section class="day-kpi-strip">
          <button class="day-kpi-card" id="kpiPcBtn">
            <span class="day-kpi-lbl">${IC.monitor}<span>Активен за ПК</span></span>
            <span class="day-kpi-val tabular">${fmtDurSec(act.activeSec || 0)}</span>
          </button>
          <button class="day-kpi-card" id="kpiLightBtn">
            <span class="day-kpi-lbl">${IC.bolt}<span>Свет (${esc(bo.group || '47.1')})</span></span>
            <span class="day-kpi-val"><span class="status-dot ${boDotCls}"></span><span>${esc(boSummaryVal)}</span></span>
          </button>
          <button class="day-kpi-card" id="kpiSleepBtn">
            <span class="day-kpi-lbl">${IC.moon}<span>Сон и настроение</span></span>
            <span class="day-kpi-val tabular">${esc(sleepMoodTxt)}</span>
          </button>
        </section>

        <!-- Block 2: Full-width Schedule & Blackout Card -->
        <section class="card" id="todayScheduleCard">
          <div class="card-head" style="margin-bottom:14px;">
            <div style="display:flex; align-items:center; gap:10px; flex-wrap:nowrap;">
              <div class="card-title">График дня</div>
              ${boStatusTag}
            </div>
            <div class="card-actions-inline">
              <button class="soft-pill" id="addBlockBtn">${IC.plus}<span>Блок</span></button>
              ${conflicts > 0
                ? `<button class="soft-pill accent" id="snapLightBtn">Подстроить (${conflicts})</button>`
                : `<button class="soft-pill" id="snapLightBtn">Подстроить</button>`}
            </div>
          </div>

          <div class="blackout-capsule-wrap">
            <div class="capsule-hours">${hourTicks}</div>
            <div class="blackout-capsule">
              ${boSlots}
              ${nowPct >= 0 ? `<div class="capsule-now" style="left:${nowPct}%;" title="Сейчас ${d.nowClock}"></div>` : ''}
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
              <span class="subtle tabular">
                ${lightWinsText ? `Светлые окна: ${esc(lightWinsText)}` : 'Нажми на слот, чтобы переключить свет вручную'}
              </span>
              <div style="display:inline-flex; align-items:center; gap:10px;">
                <button class="quiet-link" id="pasteBlackoutBtn">Вставить текстом</button>
                <span class="subtle">·</span>
                <button class="quiet-link" id="syncBlackoutBtn">Обновить</button>
                <span class="subtle">·</span>
                <button class="quiet-link" data-shift-day="1">Завтра →</button>
              </div>
            </div>
          </div>

          <div style="display:flex; flex-direction:column; gap:7px;">
            ${blocksHtml}
          </div>
        </section>

        <!-- Block 3: Clean Unified Task Checklist -->
        <section class="card">
          <div class="card-head" style="margin-bottom:12px;">
            <div class="card-title">Задачи на сегодня</div>
            <button class="circle-btn" id="openPlanAddBtn" title="Добавить задачу">${IC.plus}</button>
          </div>
          <div class="plan-rows">${plansHtml}</div>
        </section>
      </div>
    `;
  }

  // ================= SCREEN 2: АКТИВНОСТЬ (ПК / СОН / ПРИВЫЧКИ — NO RADAR!) =================

  function renderActivity(d) {
    const [yy, mm] = d.owlDate.split('-').map(Number);
    let body = '';

    if (state.activityTab === 'sleep') {
      const sl = state.sleepData || d.sleep || {};
      const todayMain = sl.todayMain;
      const mood = d.mood;

      body = `
        <div class="sub-toolbar">
          <div class="date-pager">
            <button class="circle-btn" data-shift-day="-1">${IC.chevL}</button>
            <span>${fmtDateShortRu(d.owlDate)}</span>
            <button class="circle-btn" data-shift-day="1">${IC.chevR}</button>
          </div>
          <div class="pill-group">
            <button class="pill-tab ${state.sleepDays === 7 ? 'active' : ''}" data-sleep-days="7">7 дней</button>
            <button class="pill-tab ${state.sleepDays === 30 ? 'active' : ''}" data-sleep-days="30">30 дней</button>
          </div>
        </div>

        <section class="diary-grid">
          <div class="card">
            <div class="card-head">
              <div>
                <div class="card-title">Сон</div>
                <div class="subtle" style="margin-top:4px;">Последние ${state.sleepDays} дней</div>
              </div>
              <div class="pill-group">
                <button class="pill-tab ${state.sleepKind === 'main' ? 'active' : ''}" data-sleep-kind="main">Основной</button>
                <button class="pill-tab ${state.sleepKind === 'nap' ? 'active' : ''}" data-sleep-kind="nap">Дневной</button>
              </div>
            </div>

            <div class="sleep-2x2">
              <div>
                <div class="summary-metric-lbl">${IC.moon}<span>В среднем спал</span></div>
                <div class="summary-metric-val tabular">${sl.avgMainMin ? fmtDurMin(sl.avgMainMin) : 'Нет данных'}</div>
                <div class="subtle" style="margin-top:4px;">${sl.mainDaysCount || 0} из ${state.sleepDays} ночей</div>
              </div>
              <div>
                <div class="summary-metric-lbl">${IC.clock}<span>Сегодня</span></div>
                <div class="summary-metric-val tabular">${todayMain ? fmtDurMin(todayMain.duration_min) : 'Нет данных'}</div>
                <div class="subtle" style="margin-top:4px;">${todayMain?.note ? esc(todayMain.note) : 'Без комментария'}</div>
              </div>
              <div>
                <div class="summary-metric-lbl">${IC.moon}<span>Ложился</span></div>
                <div class="summary-metric-val tabular">${todayMain?.bed_time || 'Нет данных'}</div>
              </div>
              <div>
                <div class="summary-metric-lbl">${IC.sun}<span>Вставал</span></div>
                <div class="summary-metric-val tabular">${todayMain?.wake_time || 'Нет данных'}</div>
              </div>
            </div>

            <div style="display:flex; justify-content:space-between; align-items:center; padding:16px 0;">
              <div>
                <div style="font-weight:500;">Дневной сон</div>
                <div class="subtle">Отдельно от основного</div>
              </div>
              <div class="tabular" style="font-weight:600;">${sl.totalNapMin ? fmtDurMin(sl.totalNapMin) : '0 мин'}</div>
            </div>

            <button class="soft-pill" id="toggleSleepFormBtn">${state.sleepFormOpen ? 'Скрыть форму' : 'Записать сон'}</button>

            ${state.sleepFormOpen ? `
              <form id="sleepForm" style="display:flex; flex-direction:column; gap:10px; margin-top:14px; padding-top:14px; border-top:1px solid var(--border-subtle);">
                <div class="form-grid">
                  <div class="form-row"><label class="form-label">Лёг спать</label><input class="input-field tabular" type="time" id="sleepBed" value="${esc(todayMain?.bed_time || '05:30')}" /></div>
                  <div class="form-row"><label class="form-label">Проснулся</label><input class="input-field tabular" type="time" id="sleepWake" value="${esc(todayMain?.wake_time || '13:30')}" /></div>
                </div>
                <input class="input-field" id="sleepNote" placeholder="Комментарий ко сну" value="${esc(todayMain?.note || '')}" />
                <button class="btn-white" type="submit">Сохранить</button>
              </form>
            ` : ''}
          </div>

          <div class="card">
            <div class="card-head">
              <div class="card-title">Самочувствие</div>
              <button class="circle-btn" id="focusMoodBtn">${IC.plus}</button>
            </div>
            ${mood ? `<div class="summary-metric-val tabular" style="margin-bottom:8px;">${mood.score} / 10</div>` : `<div class="muted" style="margin-bottom:10px;">За этот день нет записи</div>`}
            <div class="mood-scale">
              ${[1,2,3,4,5,6,7,8,9,10].map((n) => `
                <button class="mood-dot tabular ${mood?.score === n ? 'active' : ''}" data-pick-mood="${n}">${n}</button>
              `).join('')}
            </div>
            <form id="moodForm" style="display:flex; flex-direction:column; gap:10px; margin-top:12px;">
              <input type="hidden" id="moodScoreInput" value="${mood?.score || 7}" />
              <textarea class="input-field" id="moodNoteInput" placeholder="Короткая заметка о состоянии">${esc(mood?.note || '')}</textarea>
              <button class="btn-white" type="submit">Сохранить</button>
            </form>
          </div>
        </section>
      `;
    } else if (state.activityTab === 'habits') {
      const habits = d.habitsWeek?.habits || [];
      body = `
        <div class="sub-toolbar">
          <span class="muted">Отметки за неделю</span>
          <button class="soft-pill" id="openHabitAddBtn">${IC.plus}<span>Новая привычка</span></button>
        </div>
        <div class="card">
          ${habits.length
            ? `<div class="habits-grid">
                ${habits.map((h) => `
                  <div class="habit-box">
                    <div class="habit-top">
                      <div><div class="habit-title">${esc(h.title)}</div></div>
                      <button class="row-del" data-del-habit="${h.id}">${IC.x}</button>
                    </div>
                    <div class="habit-week-row">
                      ${h.days.map((day) => `
                        <button class="hday-cell ${day.isToday ? 'today' : ''} ${day.done ? 'done' : ''}" data-toggle-habit="${h.id}" data-habit-date="${day.date}">
                          ${day.done ? IC.flame : day.label}
                        </button>
                      `).join('')}
                    </div>
                  </div>
                `).join('')}
              </div>`
            : `<div class="muted" style="padding:12px 2px;">Привычек пока нет. Нажми «Новая привычка», чтобы добавить первую.</div>`}
        </div>
      `;
    } else {
      // ПК (March 7th clean style — default)
      const act = d.activity || {};
      const cats = act.byCategory || {};
      const owlStart = d.owlStartHour ?? 6;
      const delta = Number(act.deltaMinVsYesterday) || 0;
      const deltaTxt = delta === 0 ? 'как вчера' : delta > 0 ? `+${delta} мин к вчера` : `${delta} мин к вчера`;
      const tlSlots = (act.timelineSlots || new Array(96).fill(null)).map((c, idx) => {
        const ms = (owlStart * 60 + idx * 15) % 1440;
        const hh = String(Math.floor(ms / 60)).padStart(2, '0');
        const mm = String(ms % 60).padStart(2, '0');
        return `<div class="tl-seg ${c || ''}" title="${hh}:${mm} · ${c === 'afk' ? 'АФК' : (CAT_META[c]?.label || 'Нет активности')}"></div>`;
      }).join('');

      const projects = d.projects || [];
      const topApps = (act.topApps || []).length
        ? act.topApps.map((a) => `
            <div class="sphere-line" style="padding:10px 2px; flex-direction:column; align-items:stretch; gap:7px;">
              <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; min-width:0;">
                <span style="display:inline-flex; align-items:center; gap:9px; min-width:0;">
                  <span style="width:8px; height:8px; border-radius:50%; background:${CAT_META[a.category]?.color || '#7a7d76'}; flex-shrink:0;"></span>
                  <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-weight:500;">${esc(a.app_name)}</span>
                </span>
                <strong class="tabular" style="flex-shrink:0; font-size:13px;">${fmtDurSec(a.duration_sec)}</strong>
              </div>
              <div style="display:flex; align-items:center; gap:6px; padding-left:17px;">
                <select class="input-field" style="height:26px; width:auto; font-size:11.5px; padding:0 8px;" data-rule-app="${esc(a.domain || a.app_name)}" data-rule-disp="${esc(a.app_name)}" data-rule-field="category">
                  ${Object.entries(CAT_META).map(([k, v]) => `<option value="${k}" ${a.category === k ? 'selected' : ''}>${v.label}</option>`).join('')}
                </select>
                <select class="input-field" style="height:26px; width:auto; max-width:155px; font-size:11.5px; padding:0 8px;" data-rule-app="${esc(a.domain || a.app_name)}" data-rule-disp="${esc(a.app_name)}" data-rule-field="project">
                  <option value="0">Без проекта</option>
                  ${projects.map((p) => `<option value="${p.id}" ${a.project_id === p.id ? 'selected' : ''}>${esc(p.title)}</option>`).join('')}
                </select>
              </div>
            </div>
          `).join('')
        : `<div class="muted" style="padding:12px 0;">Трекер записывает активные программы и сайты автоматически, пока запущен «Помощник.exe».</div>`;

      const weekDays = act.weekDays || [];
      const maxSec = Math.max(3600, ...weekDays.map((w) => w.totalSec || 0));
      const weekBars = weekDays.map((w) => {
        const h = Math.max(4, Math.round(((w.totalSec || 0) / maxSec) * 150));
        const segs = ['work', 'social', 'video', 'gaming', 'other'].map((k) => {
          if (!w[k] || !w.totalSec) return '';
          return `<div style="height:${((w[k] / w.totalSec) * 100).toFixed(1)}%; background:${CAT_META[k].color};"></div>`;
        }).join('');
        return `
          <div class="wbar-col" title="${w.date} · ${fmtDurSec(w.totalSec)}">
            <div class="wbar-stack" style="height:${h}px;">${segs}</div>
            <span class="subtle">${w.label}</span>
          </div>
        `;
      }).join('');

      body = `
        <div class="sub-toolbar">
          <div class="date-pager">
            <button class="circle-btn" data-shift-day="-1">${IC.chevL}</button>
            <span>${d.owlDate === d.todayOwl ? `${MONTHS_NOM[mm - 1]} ${yy}` : fmtDateShortRu(d.owlDate)}</span>
            <button class="circle-btn" data-shift-day="1">${IC.chevR}</button>
          </div>
        </div>

        <section class="kpi-3col">
          <div class="card"><div class="muted">За ПК</div><div class="summary-metric-val tabular" style="margin-top:6px;">${fmtDurSec(act.totalSec || 0)}</div><div class="subtle" style="margin-top:4px;">${deltaTxt}</div></div>
          <div class="card"><div class="muted">Активен</div><div class="summary-metric-val tabular" style="margin-top:6px;">${fmtDurSec(act.activeSec || 0)}</div><div class="subtle" style="margin-top:4px;">Работа: ${fmtDurSec(cats.work || 0)}</div></div>
          <div class="card"><div class="muted">АФК</div><div class="summary-metric-val tabular" style="margin-top:6px;">${fmtDurSec(act.afkSec || 0)}</div><div class="subtle" style="margin-top:4px;">Простой от 5 мин</div></div>
        </section>

        <section class="card">
          <div class="card-head" style="margin-bottom:12px;">
            <div class="card-title">Лента дня</div>
            <span class="subtle">Сутки совы · интервал 15 мин</span>
          </div>
          <div class="tl-bar">${tlSlots}</div>
          <div style="display:flex; gap:16px; flex-wrap:wrap; margin-top:12px; font-size:12.5px; color:var(--text-2);">
            ${Object.entries(CAT_META).map(([k, v]) => `
              <span style="display:inline-flex; align-items:center; gap:6px;">
                <span style="width:7px; height:7px; border-radius:50%; background:${v.color};"></span>
                <span>${v.label}</span>
                <strong class="tabular" style="color:var(--text-1);">${fmtDurSec(cats[k] || 0)}</strong>
              </span>
            `).join('')}
          </div>
        </section>

        <section class="stats-2col">
          <div class="card">
            <div class="card-head" style="margin-bottom:8px;">
              <div class="card-title">Топ за сегодня</div>
              <span class="subtle">Категория и проект</span>
            </div>
            <div>${topApps}</div>
          </div>
          <div class="card">
            <div class="card-head">
              <div class="card-title">Неделя</div>
              <span class="subtle">По категориям</span>
            </div>
            <div class="week-bars">${weekBars}</div>
          </div>
        </section>
      `;
    }

    return `
      <header class="page-header">
        <h1 class="page-title">Активность</h1>
        <div class="pill-group">
          <button class="pill-tab ${state.activityTab === 'pc' ? 'active' : ''}" data-activity-tab="pc">ПК</button>
          <button class="pill-tab ${state.activityTab === 'sleep' ? 'active' : ''}" data-activity-tab="sleep">Сон</button>
          <button class="pill-tab ${state.activityTab === 'habits' ? 'active' : ''}" data-activity-tab="habits">Привычки</button>
        </div>
      </header>
      ${body}
    `;
  }

  // ================= SCREEN 3: ПРОЕКТЫ =================

  function renderProjects(d) {
    const projects = d.projects || [];
    const cards = projects.map((p) => {
      const targetMin = Number(p.daily_target_min) || 0;
      const todayMin = Math.round((p.todaySec || 0) / 60);
      const pct = targetMin > 0 ? Math.min(100, Math.round((todayMin / targetMin) * 100)) : 0;

      const itemsHtml = (p.items || []).map((it) => `
        <div class="proj-step ${it.is_done ? 'done' : ''}">
          <button class="check-dot ${it.is_done ? 'checked' : ''}" data-toggle-pitem="${it.id}">${IC.check}</button>
          <span class="step-txt" style="flex:1; min-width:0;">${esc(it.title)}</span>
          ${it.kind === 'order' ? `<span class="tabular" style="font-weight:600; color:var(--tone-sage);">$${it.amount_usd}</span>` : `<span class="subtle">${it.kind === 'case' ? 'Кейс' : it.kind === 'idea' ? 'Идея' : 'Шаг'}</span>`}
          <button class="row-del" data-del-pitem="${it.id}">${IC.x}</button>
        </div>
      `).join('');

      return `
        <article class="card project-card">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px;">
            <div style="min-width:0;">
              <div class="card-title" style="font-size:18px;">${esc(p.title)}</div>
              <div class="subtle" style="margin-top:3px;">${esc(p.subtitle || '')}</div>
            </div>
            <select class="input-field" style="width:auto; height:30px; font-size:12px; padding:0 10px;" data-proj-status="${p.id}">
              <option value="focus" ${p.status === 'focus' ? 'selected' : ''}>В фокусе</option>
              <option value="active" ${p.status === 'active' ? 'selected' : ''}>Активный</option>
              <option value="backlog" ${p.status === 'backlog' ? 'selected' : ''}>В очереди</option>
              <option value="done" ${p.status === 'done' ? 'selected' : ''}>Готово</option>
            </select>
          </div>

          <div style="display:flex; justify-content:space-between; font-size:12.5px; color:var(--text-2);">
            <span>Сегодня: <strong class="tabular" style="color:var(--text-1);">${fmtDurSec(p.todaySec)}</strong>${targetMin ? ` / ${fmtDurMin(targetMin)}` : ''}</span>
            <span>Всего: <strong class="tabular" style="color:var(--text-1);">${fmtDurSec(p.totalSec)}</strong></span>
          </div>

          ${targetMin > 0 ? `<div class="progress-line"><div class="progress-fill" style="width:${pct}%;"></div></div>` : ''}

          ${p.is_monetized ? `
            <div class="income-strip">
              <div><div class="subtle">Заработано</div><div class="tabular" style="font-size:18px; font-weight:700; margin-top:2px;">$${p.totalIncome || 0}</div></div>
              <div><div class="subtle">В работе / заказы</div><div class="tabular" style="font-size:18px; font-weight:700; margin-top:2px;">$${p.pipelineIncome || 0}</div></div>
            </div>
          ` : ''}

          <div style="display:flex; flex-direction:column; gap:6px;">
            ${itemsHtml || `<div class="subtle">Шагов пока нет</div>`}
          </div>

          <div style="display:flex; justify-content:space-between; align-items:center; margin-top:auto; padding-top:4px;">
            <button class="soft-pill" data-add-pitem="${p.id}" data-is-money="${p.is_monetized ? '1' : '0'}">
              ${IC.plus}<span>${p.is_monetized ? 'Кейс или заказ' : 'Добавить шаг'}</span>
            </button>
            <button class="circle-btn" data-edit-proj="${p.id}" title="Заметки и цель">${IC.edit}</button>
          </div>
        </article>
      `;
    }).join('');

    return `
      <header class="page-header">
        <div>
          <h1 class="page-title">Проекты</h1>
          <div class="page-sub">Реальные часы подтягиваются автоматически из активности ПК</div>
        </div>
        <button class="soft-pill" id="addProjectBtn">${IC.plus}<span>Новый проект</span></button>
      </header>
      <section class="projects-grid">${cards}</section>
    `;
  }

  // ================= SCREEN 4: ПЛАНЫ (СПИСОК / КАЛЕНДАРЬ) =================

  function renderPlans(d) {
    const selPlans = [...(d.plans?.today || []), ...(d.plans?.overdue || [])];
    const undated = d.plans?.undated || [];
    const isToday = d.owlDate === d.todayOwl;

    let body = '';
    if (state.plansTab === 'calendar') {
      const ym = state.calendarYm || d.owlDate.slice(0, 7);
      const [y, m] = ym.split('-').map(Number);
      const firstDt = new Date(y, m - 1, 1);
      const firstIso = firstDt.getDay() === 0 ? 7 : firstDt.getDay();
      const daysInMonth = new Date(y, m, 0).getDate();

      const cal = state.calendarData || { plans: [], sleeps: [], moods: [] };
      const plansByDay = {};
      for (const p of cal.plans || []) {
        if (!plansByDay[p.plan_date]) plansByDay[p.plan_date] = [];
        plansByDay[p.plan_date].push(p);
      }
      const sleepDays = new Set((cal.sleeps || []).map((x) => x.owl_date));

      const offset = firstIso - 1;
      const totalCells = Math.ceil((offset + daysInMonth) / 7) * 7;
      let cells = '';
      for (let i = 0; i < totalCells; i++) {
        const dt = new Date(y, m - 1, i - offset + 1);
        const cStr = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
        const isOther = dt.getMonth() !== m - 1;
        const isTd = cStr === d.todayOwl;
        const isSel = cStr === d.owlDate;
        const dayPlans = plansByDay[cStr] || [];

        cells += `
          <button class="cal-cell ${isOther ? 'other' : ''} ${isTd ? 'today' : ''} ${isSel ? 'selected' : ''}" data-cal-pick="${cStr}">
            <div style="display:flex; justify-content:space-between; align-items:center; width:100%;">
              <span class="cal-day-pill tabular">${dt.getDate()}</span>
              ${sleepDays.has(cStr) ? `<span class="subtle">${IC.moon}</span>` : ''}
            </div>
            <div style="width:100%; overflow:hidden;">
              ${isTd ? `<div class="subtle" style="color:var(--text-1);">Сегодня</div>` : ''}
              ${dayPlans[0] ? `<div class="subtle" style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(dayPlans[0].title)}</div>` : ''}
            </div>
          </button>
        `;
      }

      body = `
        <div class="sub-toolbar">
          <div class="date-pager">
            <button class="circle-btn" data-cal-shift="-1">${IC.chevL}</button>
            <span>${MONTHS_NOM[m - 1]} ${y}</span>
            <button class="circle-btn" data-cal-shift="1">${IC.chevR}</button>
          </div>
          <button class="soft-pill" data-cal-shift="0">К сегодня</button>
        </div>

        <section class="card cal-card">
          <div class="cal-grid">
            ${['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((w) => `<div class="cal-dow">${w}</div>`).join('')}
            ${cells}
          </div>
          <div class="cal-footer">
            <span class="muted">${fmtDateShortRu(d.owlDate)}</span>
            <button class="soft-pill" data-cal-shift="0">К сегодня</button>
          </div>
        </section>

        <section class="card">
          <div class="card-head" style="margin-bottom:12px;">
            <div class="card-title">На ${fmtDateShortRu(d.owlDate)}</div>
            <button class="circle-btn" id="openPlanAddBtn" title="Добавить задачу">${IC.plus}</button>
          </div>
          <div class="plan-rows">
            ${selPlans.length
              ? selPlans.map((p) => `
                  <div class="plan-row ${p.is_done ? 'done' : ''}">
                    <button class="check-dot ${p.is_done ? 'checked' : ''}" data-toggle-plan="${p.id}">${IC.check}</button>
                    <span class="plan-text">${esc(p.title)}</span>
                    <button class="row-del" data-del-plan="${p.id}">${IC.x}</button>
                  </div>
                `).join('')
              : `<div class="muted">На выбранный день задач нет</div>`}
          </div>
        </section>
      `;
    } else {
      body = `
        <div class="sub-toolbar">
          <div class="date-pager">
            <button class="circle-btn" data-shift-day="-1">${IC.chevL}</button>
            <span>${fmtDateShortRu(d.owlDate)}</span>
            <button class="circle-btn" data-shift-day="1">${IC.chevR}</button>
          </div>
          <button class="soft-pill" id="jumpTodayBtn" ${isToday ? 'style="opacity:0.55;"' : ''}>Сегодня</button>
        </div>

        <section class="stats-2col">
          <div class="card">
            <div class="card-head" style="margin-bottom:12px;">
              <div class="card-title">На день</div>
              <button class="circle-btn" id="openPlanAddBtn" title="Добавить задачу">${IC.plus}</button>
            </div>
            <div class="plan-rows">
              ${selPlans.length
                ? selPlans.map((p) => `
                    <div class="plan-row ${p.is_done ? 'done' : ''}">
                      <button class="check-dot ${p.is_done ? 'checked' : ''}" data-toggle-plan="${p.id}">${IC.check}</button>
                      <span class="plan-text">${esc(p.title)}</span>
                      ${p.plan_date && p.plan_date < d.owlDate && !p.is_done ? `<span class="subtle tabular">${esc(p.plan_date.slice(5))}</span>` : ''}
                      ${p.remind_time ? `<span class="subtle tabular">${esc(p.remind_time)}</span>` : ''}
                      <button class="row-del" data-del-plan="${p.id}">${IC.x}</button>
                    </div>
                  `).join('')
                : `<div class="muted">На этот день задач нет</div>`}
            </div>
          </div>

          <div class="card">
            <div class="card-head" style="margin-bottom:12px;">
              <div class="card-title">Без даты</div>
              <button class="circle-btn" id="openUndatedAddBtn" title="Добавить задачу без даты">${IC.plus}</button>
            </div>
            <div class="plan-rows">
              ${undated.length
                ? undated.map((p) => `
                    <div class="plan-row ${p.is_done ? 'done' : ''}">
                      <button class="check-dot ${p.is_done ? 'checked' : ''}" data-toggle-plan="${p.id}">${IC.check}</button>
                      <span class="plan-text">${esc(p.title)}</span>
                      <button class="row-del" data-del-plan="${p.id}">${IC.x}</button>
                    </div>
                  `).join('')
                : `<div class="muted">Список пуст</div>`}
            </div>
          </div>
        </section>
      `;
    }

    return `
      <header class="page-header">
        <h1 class="page-title">Планы</h1>
        <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
          <div class="pill-group">
            <button class="pill-tab ${state.plansTab === 'list' ? 'active' : ''}" data-plans-tab="list">Список</button>
            <button class="pill-tab ${state.plansTab === 'calendar' ? 'active' : ''}" data-plans-tab="calendar">Календарь</button>
          </div>
          <button class="soft-pill" id="openPlanAddTopBtn">${IC.plus}<span>Задача</span></button>
        </div>
      </header>
      ${body}
    `;
  }

  // ================= SCREEN 5: ФИЛЬМОГРАФИЯ (EXACT VIDEO FRAMES 00:03 & 00:05) =================

  function renderMedia(d) {
    const all = d.media || [];
    const unwatchedCount = all.filter((x) => x.status !== 'done').length;
    const filtered = all.filter((x) => {
      if (state.mediaTypeFilter !== 'all' && x.media_type !== state.mediaTypeFilter) return false;
      if (state.mediaStatusFilter === 'unwatched' && x.status === 'done') return false;
      if (state.mediaSearch) {
        return `${x.title} ${x.subtitle} ${x.year}`.toLowerCase().includes(state.mediaSearch.toLowerCase());
      }
      return true;
    });

    return `
      <header class="page-header">
        <h1 class="page-title">Смотрю</h1>
      </header>

      <div class="sub-toolbar">
        <div class="media-search-wrap">
          ${IC.search}
          <input id="mediaSearchInput" placeholder="Поиск" value="${esc(state.mediaSearch)}" />
        </div>
        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
          <button class="soft-pill ${state.mediaStatusFilter === 'all' ? 'accent' : ''}" data-mstatus="all">Все <span class="tabular" style="opacity:0.7;">${all.length}</span></button>
          <button class="soft-pill ${state.mediaStatusFilter === 'unwatched' ? 'accent' : ''}" data-mstatus="unwatched">Не просмотрено <span class="tabular" style="opacity:0.7;">${unwatchedCount}</span></button>
          <select class="input-field" id="mediaTypeSel" style="width:auto; height:32px; line-height:1; border-radius:999px; font-size:12.5px; padding:0 12px; background-color:rgba(255,255,255,0.068);">
            <option value="all" ${state.mediaTypeFilter === 'all' ? 'selected' : ''}>Все типы</option>
            <option value="movie" ${state.mediaTypeFilter === 'movie' ? 'selected' : ''}>Фильмы</option>
            <option value="series" ${state.mediaTypeFilter === 'series' ? 'selected' : ''}>Сериалы</option>
            <option value="anime" ${state.mediaTypeFilter === 'anime' ? 'selected' : ''}>Аниме</option>
            <option value="book" ${state.mediaTypeFilter === 'book' ? 'selected' : ''}>Книги</option>
          </select>
          <button class="soft-pill" id="openTierlistBtn">${IC.trophy}<span>Тирлист</span></button>
          <button class="soft-pill" id="addMediaBtn">${IC.plus}<span>Добавить</span></button>
        </div>
      </div>

      ${filtered.length
        ? `<section class="poster-grid">
            ${filtered.map((it) => `
              <button class="poster-tile" data-open-media="${it.id}">
                <div class="poster-frame">
                  ${it.poster_url
                    ? `<img src="${esc(it.poster_url)}" alt="${esc(it.title)}" loading="lazy" />`
                    : `<div style="height:100%; display:flex; align-items:center; justify-content:center; padding:16px; text-align:center; color:var(--text-3); font-size:13px;">${esc(it.title)}</div>`}
                </div>
                <div class="poster-name">${esc(it.title)}</div>
              </button>
            `).join('')}
          </section>`
        : `<div class="card" style="padding:46px 24px; text-align:center;">
             <div style="font-size:15px; font-weight:500;">Коллекция пока пуста</div>
             <div class="muted" style="margin-top:6px;">Нажми «Добавить» — постеры фильмов, сериалов, аниме и книг подтянутся автоматически</div>
           </div>`}
    `;
  }

  function openTierlistOverlay() {
    const items = state.dashboard?.media || [];
    const tiers = ['S', 'A', 'B', 'C', 'D'];
    const showTiers = state.tierFilter === 'all'
      ? [...tiers, '']
      : state.tierFilter === 'none'
      ? ['']
      : [state.tierFilter];

    const sections = showTiers.map((t) => {
      const list = items.filter((x) => (x.tier || '') === t);
      if (state.tierFilter === 'all' && !list.length && t === '') return '';
      return `
        <div class="tier-section">
          <div class="tier-sec-head">
            ${t ? `<span class="tier-badge tier-${t}">${t}</span>` : `<span class="muted">Без оценки</span>`}
            <span class="subtle tabular">${list.length}</span>
          </div>
          ${list.length
            ? `<div class="tier-posters">
                ${list.map((it) => `
                  <button class="tier-mini" data-tier-pick="${it.id}">
                    <div class="tier-mini-img">
                      ${it.poster_url ? `<img src="${esc(it.poster_url)}" alt="" />` : `<div style="padding:6px; font-size:10px; color:var(--text-3);">${esc(it.title)}</div>`}
                    </div>
                    <div class="tier-mini-lbl">${esc(it.title)}</div>
                  </button>
                `).join('')}
              </div>`
            : `<div class="subtle">Пока пусто</div>`}
        </div>
      `;
    }).join('');

    openModal(`
      <div class="modal-head">
        <h3>Тирлист фильмов</h3>
        <button class="circle-btn" data-close-modal>${IC.x}</button>
      </div>
      <div style="display:flex; gap:6px; flex-wrap:wrap;">
        <button class="soft-pill ${state.tierFilter === 'all' ? 'accent' : ''}" data-tfilter="all">Все</button>
        ${tiers.map((t) => `<button class="soft-pill ${state.tierFilter === t ? 'accent' : ''}" data-tfilter="${t}">${t}</button>`).join('')}
        <button class="soft-pill ${state.tierFilter === 'none' ? 'accent' : ''}" data-tfilter="none">Без оценки</button>
      </div>
      ${sections}
    `, 'tier-sheet');

    document.querySelectorAll('[data-tfilter]').forEach((b) => {
      b.addEventListener('click', () => {
        state.tierFilter = b.dataset.tfilter;
        openTierlistOverlay();
      });
    });
    document.querySelectorAll('[data-tier-pick]').forEach((b) => {
      b.addEventListener('click', () => {
        const it = (state.dashboard?.media || []).find((x) => x.id === Number(b.dataset.tierPick));
        if (it) openMediaDetailModal(it);
      });
    });
  }

  // ================= MODALS =================

  function openAddPlanModal(isGlobal = false) {
    openModal(`
      <div class="modal-head"><h3>${isGlobal ? 'Задача без даты' : 'Новая задача'}</h3><button class="circle-btn" data-close-modal>${IC.x}</button></div>
      <form id="mPlanForm" style="display:flex; flex-direction:column; gap:12px;">
        <input class="input-field" id="mpTitle" placeholder="Название задачи" required autofocus />
        ${isGlobal ? '' : `<input class="input-field tabular" type="time" id="mpTime" placeholder="Напоминание (необязательно)" />`}
        <button class="btn-white" type="submit">Добавить</button>
      </form>
    `);
    document.getElementById('mPlanForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      await apiPost('/api/plans/add', {
        title: document.getElementById('mpTitle').value,
        list_type: isGlobal ? 'global' : 'dated',
        plan_date: state.selectedDate,
        scope: 'personal',
        remind_time: document.getElementById('mpTime')?.value || '',
      });
      closeModal();
      await loadDashboard(false);
    });
  }

  function openAddHabitModal() {
    openModal(`
      <div class="modal-head"><h3>Новая привычка</h3><button class="circle-btn" data-close-modal>${IC.x}</button></div>
      <form id="mHabitForm" style="display:flex; flex-direction:column; gap:12px;">
        <input class="input-field" id="mhTitle" placeholder="Например: Спорт, Прогулка, Чтение" required autofocus />
        <button class="btn-white" type="submit">Создать</button>
      </form>
    `);
    document.getElementById('mHabitForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      await apiPost('/api/habits/add', { title: document.getElementById('mhTitle').value });
      closeModal();
      await loadDashboard(false);
    });
  }

  function openAddBlockModal() {
    const projects = state.dashboard?.projects || [];
    openModal(`
      <div class="modal-head"><h3>Блок рабочего дня</h3><button class="circle-btn" data-close-modal>${IC.x}</button></div>
      <form id="mBlockForm" style="display:flex; flex-direction:column; gap:12px;">
        <input class="input-field" id="mbTitle" value="Видео и сценарии" required />
        <div class="form-grid">
          <div class="form-row"><label class="form-label">Начало</label><input class="input-field tabular" type="time" id="mbStart" value="16:00" required /></div>
          <div class="form-row"><label class="form-label">Конец</label><input class="input-field tabular" type="time" id="mbEnd" value="21:00" required /></div>
        </div>
        <select class="input-field" id="mbProj">
          <option value="0">Без привязки к проекту</option>
          ${projects.map((p) => `<option value="${p.id}">${esc(p.title)}</option>`).join('')}
        </select>
        <button class="btn-white" type="submit">Добавить блок</button>
      </form>
    `);
    document.getElementById('mbProj').addEventListener('change', (e) => {
      const opt = e.target.selectedOptions[0];
      if (opt && Number(opt.value) > 0) document.getElementById('mbTitle').value = opt.textContent;
    });
    document.getElementById('mBlockForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      await apiPost('/api/timeblocks/add', {
        owl_date: state.selectedDate,
        title: document.getElementById('mbTitle').value,
        start_clock: document.getElementById('mbStart').value,
        end_clock: document.getElementById('mbEnd').value,
        project_id: Number(document.getElementById('mbProj').value) || 0,
      });
      closeModal();
      await loadDashboard(false);
    });
  }

  function openPasteBlackoutModal() {
    openModal(`
      <div class="modal-head"><h3>Вставить график света текстом</h3><button class="circle-btn" data-close-modal>${IC.x}</button></div>
      <div class="muted">Вставь интервалы отключений (например: 02:00-08:30, 12:30-19:30).</div>
      <form id="mBoForm" style="display:flex; flex-direction:column; gap:12px;">
        <textarea class="input-field" id="mboTxt" placeholder="02:00 - 08:30, 12:30 - 19:30" required></textarea>
        <button class="btn-white" type="submit">Применить</button>
      </form>
    `);
    document.getElementById('mBoForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const r = await apiPost('/api/blackout/paste', { date_str: state.selectedDate, owl_date: state.selectedDate, text: document.getElementById('mboTxt').value });
        closeModal();
        showToast(`Применено интервалов: ${r.intervals}`);
        await loadDashboard(false);
      } catch (err) { showToast(err.message); }
    });
  }

  function openAddMediaModal() {
    state.posterResults = [];
    openModal(`
      <div class="modal-head"><h3>Добавить в фильмографию</h3><button class="circle-btn" data-close-modal>${IC.x}</button></div>
      <form id="mMediaForm" style="display:flex; flex-direction:column; gap:12px;">
        <div class="form-grid">
          <select class="input-field" id="mmType">
            <option value="movie">Фильм</option>
            <option value="series">Сериал</option>
            <option value="anime">Аниме</option>
            <option value="book">Книга</option>
          </select>
          <select class="input-field" id="mmStatus">
            <option value="done">Просмотрено</option>
            <option value="watching">Смотрю</option>
            <option value="planned">В планах</option>
          </select>
        </div>
        <div style="display:flex; gap:8px;">
          <input class="input-field" id="mmTitle" placeholder="Название (например, Interstellar)" required />
          <button class="soft-pill" type="button" id="mmSearchBtn" style="height:38px; border-radius:11px;">Найти постер</button>
        </div>
        <div id="mmPosterRes" class="poster-results"></div>
        <div class="form-grid">
          <select class="input-field" id="mmTier">
            <option value="">Без оценки</option>
            <option value="S">S</option><option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="D">D</option>
          </select>
          <input class="input-field tabular" id="mmYear" placeholder="Год" />
        </div>
        <input type="hidden" id="mmPosterUrl" value="" />
        <input type="hidden" id="mmSub" value="" />
        <button class="btn-white" type="submit">Добавить</button>
      </form>
    `);

    document.getElementById('mmSearchBtn').addEventListener('click', async () => {
      const q = document.getElementById('mmTitle').value.trim();
      const t = document.getElementById('mmType').value;
      if (!q) return;
      const box = document.getElementById('mmPosterRes');
      box.innerHTML = `<div class="subtle">Ищу постеры…</div>`;
      try {
        const r = await apiGet(`/api/media/search-poster?q=${encodeURIComponent(q)}&type=${encodeURIComponent(t)}`);
        state.posterResults = r.items || [];
        if (!state.posterResults.length) { box.innerHTML = `<div class="subtle">Ничего не найдено</div>`; return; }
        box.innerHTML = state.posterResults.map((p, idx) => `
          <button type="button" class="poster-res-item" data-pick-p="${idx}">
            ${p.poster_url ? `<img src="${esc(p.poster_url)}" alt="" />` : ''}
            <div style="min-width:0;">
              <div style="font-size:12.5px; font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(p.title)}</div>
              <div class="subtle">${esc(p.year || '')}</div>
            </div>
          </button>
        `).join('');
        box.querySelectorAll('[data-pick-p]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const p = state.posterResults[Number(btn.dataset.pickP)];
            box.querySelectorAll('.poster-res-item').forEach((x) => x.classList.remove('picked'));
            btn.classList.add('picked');
            document.getElementById('mmTitle').value = p.title;
            document.getElementById('mmYear').value = p.year || '';
            document.getElementById('mmPosterUrl').value = p.poster_url || '';
            document.getElementById('mmSub').value = p.subtitle || '';
          });
        });
      } catch { box.innerHTML = `<div class="subtle">Ошибка поиска</div>`; }
    });

    document.getElementById('mMediaForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      await apiPost('/api/media/add', {
        media_type: document.getElementById('mmType').value,
        title: document.getElementById('mmTitle').value,
        subtitle: document.getElementById('mmSub').value,
        year: document.getElementById('mmYear').value,
        poster_url: document.getElementById('mmPosterUrl').value,
        status: document.getElementById('mmStatus').value,
        tier: document.getElementById('mmTier').value,
      });
      closeModal();
      showToast('Добавлено в фильмографию');
      await loadDashboard(false);
    });
  }

  function openMediaDetailModal(it) {
    let pickedTier = it.tier || '';
    openModal(`
      <div class="modal-head"><h3>${esc(it.title)}</h3><button class="circle-btn" data-close-modal>${IC.x}</button></div>
      <div style="display:flex; gap:16px;">
        ${it.poster_url ? `<img src="${esc(it.poster_url)}" style="width:112px; height:168px; border-radius:11px; object-fit:cover;" />` : ''}
        <div style="flex:1; display:flex; flex-direction:column; gap:12px;">
          <div class="subtle">${esc(it.subtitle || '')} ${it.year ? '· ' + esc(it.year) : ''}</div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            ${['S', 'A', 'B', 'C', 'D', ''].map((t) => `<button class="soft-pill ${pickedTier === t ? 'accent' : ''}" data-set-t="${t}">${t || 'Снять'}</button>`).join('')}
          </div>
          <select class="input-field" id="mdSt">
            <option value="planned" ${it.status === 'planned' ? 'selected' : ''}>В планах</option>
            <option value="watching" ${it.status === 'watching' ? 'selected' : ''}>Смотрю</option>
            <option value="done" ${it.status === 'done' ? 'selected' : ''}>Просмотрено</option>
          </select>
          <textarea class="input-field" id="mdNt" placeholder="Заметка">${esc(it.note || '')}</textarea>
          <div style="display:flex; justify-content:space-between;">
            <button class="soft-pill" style="color:var(--tone-coral);" id="mdDel">Удалить</button>
            <button class="btn-white" id="mdSave">Сохранить</button>
          </div>
        </div>
      </div>
    `);
    document.querySelectorAll('[data-set-t]').forEach((b) => {
      b.addEventListener('click', () => {
        pickedTier = b.dataset.setT;
        document.querySelectorAll('[data-set-t]').forEach((x) => x.classList.toggle('accent', x === b));
      });
    });
    document.getElementById('mdSave').addEventListener('click', async () => {
      await apiPost('/api/media/update', { id: it.id, tier: pickedTier, status: document.getElementById('mdSt').value, note: document.getElementById('mdNt').value });
      closeModal();
      await loadDashboard(false);
    });
    document.getElementById('mdDel').addEventListener('click', async () => {
      await apiPost('/api/media/delete', { id: it.id });
      closeModal();
      await loadDashboard(false);
    });
  }

  function openQuickAddModal() {
    openModal(`
      <div class="modal-head"><h3>Добавить</h3><button class="circle-btn" data-close-modal>${IC.x}</button></div>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
        <button class="soft-pill" style="height:42px; justify-content:center;" id="qaPlan">Задача на день</button>
        <button class="soft-pill" style="height:42px; justify-content:center;" id="qaBlock">Блок часов в график</button>
        <button class="soft-pill" style="height:42px; justify-content:center;" id="qaMedia">Фильм / Аниме / Книга</button>
        <button class="soft-pill" style="height:42px; justify-content:center;" id="qaHabit">Новая привычка</button>
      </div>
    `);
    document.getElementById('qaPlan').addEventListener('click', () => openAddPlanModal(false));
    document.getElementById('qaBlock').addEventListener('click', openAddBlockModal);
    document.getElementById('qaMedia').addEventListener('click', openAddMediaModal);
    document.getElementById('qaHabit').addEventListener('click', openAddHabitModal);
  }

  function openSearchModal() {
    const d = state.dashboard;
    openModal(`
      <div class="modal-head"><h3>Быстрый поиск</h3><button class="circle-btn" data-close-modal>${IC.x}</button></div>
      <input class="input-field" id="cmdSearch" placeholder="Раздел, проект, задача или фильм…" autofocus />
      <div id="cmdList" style="display:flex; flex-direction:column; gap:3px; max-height:280px; overflow-y:auto;"></div>
    `);
    const render = (q) => {
      const low = q.trim().toLowerCase();
      const rows = [
        ['today', 'Сегодня'], ['plans', 'Планы и календарь'], ['projects', 'Проекты'],
        ['media', 'Смотрю и тирлист'], ['activity', 'Активность (ПК, сон, привычки)'], ['settings', 'Настройки и темы'],
      ].filter(([, l]) => !low || l.toLowerCase().includes(low))
        .map(([v, l]) => `<button class="menu-item" data-cv="${v}"><span>${l}</span><span class="subtle">Раздел</span></button>`);
      if (low) {
        for (const p of d.projects || []) if (p.title.toLowerCase().includes(low)) rows.push(`<button class="menu-item" data-cv="projects"><span>${esc(p.title)}</span><span class="subtle">Проект</span></button>`);
        for (const m of d.media || []) if (m.title.toLowerCase().includes(low)) rows.push(`<button class="menu-item" data-cv="media"><span>${esc(m.title)}</span><span class="subtle">Смотрю</span></button>`);
      }
      const list = document.getElementById('cmdList');
      list.innerHTML = rows.join('') || `<div class="subtle">Ничего не найдено</div>`;
      list.querySelectorAll('[data-cv]').forEach((b) => b.addEventListener('click', () => { closeModal(); switchView(b.dataset.cv); }));
    };
    const inp = document.getElementById('cmdSearch');
    inp.addEventListener('input', () => render(inp.value));
    render('');
    setTimeout(() => inp.focus(), 20);
  }

  // ================= SCREEN 7: ПОЛНОЦЕННЫЕ НАСТРОЙКИ, 25 АНИМЕ-ТЕМ, SPOTIFY И 3D =================

  function renderSettings(d) {
    const s = d.settings || {};
    const skins = window.V4_WALLPAPER_SKINS || [];
    const m = d.liveMedia || {};
    const builtinVrms = d.companion?.builtinVrmModels || [];
    const customVrms = d.companion?.customModels || [];
    const curVrmUrl = s.vrm_model_url || '/vrm/AvatarSample_A.vrm';

    const baseSwatches = [
      { hex: '#4c5633', name: 'Оливковый' },
      { hex: '#2f455e', name: 'Ночной синий' },
      { hex: '#3d3e42', name: 'Графит' },
      { hex: '#5b4b38', name: 'Тёплый песок' },
      { hex: '#58343c', name: 'Бордо' },
      { hex: '#493b5c', name: 'Лаванда' },
    ];

    let tabBody = '';
    if (state.settingsTab === 'themes') {
      const filteredSkins = skins.filter((sk) => {
        if (state.themeCatFilter === 'all') return true;
        if (state.themeCatFilter === 'light') return sk.mode === 'light';
        if (state.themeCatFilter === 'dark') return sk.mode !== 'light';
        return Array.isArray(sk.category) && sk.category.includes(state.themeCatFilter);
      });
      const opPct = Math.round((parseFloat(s.wallpaper_opacity || '0.32') || 0.32) * 100);

      tabBody = `
        <section class="card" style="display:flex; flex-direction:column; gap:18px;">
          <div class="card-head" style="margin-bottom:0;">
            <div>
              <div class="card-title">Режим фона</div>
              <div class="subtle" style="margin-top:3px;">Выбери чистый адаптивный фон как в ролике или одну из 25 аниме-тем</div>
            </div>
            <div class="pill-group">
              <button class="pill-tab ${s.theme_mode !== 'wallpaper' && s.theme_mode !== 'custom_wallpaper' ? 'active' : ''}" data-set-theme-mode="adaptive">Адаптивный</button>
              <button class="pill-tab ${s.theme_mode === 'wallpaper' ? 'active' : ''}" data-set-theme-mode="wallpaper">Аниме-темы (${skins.length})</button>
              ${s.custom_wallpaper_url ? `<button class="pill-tab ${s.theme_mode === 'custom_wallpaper' ? 'active' : ''}" data-set-theme-mode="custom_wallpaper">Свои обои</button>` : ''}
            </div>
          </div>

          <div style="display:flex; flex-direction:column; gap:10px;">
            <div class="form-label">Источник цвета заднего фона и активных кнопок</div>
            <div class="pill-group" style="align-self:flex-start;">
              <button class="pill-tab ${(s.color_source || 'character') === 'character' ? 'active' : ''}" data-color-src="character">Под цвет 3D-персонажа</button>
              <button class="pill-tab ${s.color_source === 'spotify' ? 'active' : ''}" data-color-src="spotify">Под обложку Spotify</button>
              <button class="pill-tab ${s.color_source === 'custom' ? 'active' : ''}" data-color-src="custom">Свой оттенок</button>
            </div>
          </div>

          <div style="display:flex; flex-direction:column; gap:10px;">
            <div class="form-label">Свой базовый оттенок</div>
            <div class="swatch-row">
              ${baseSwatches.map((sw) => `
                <button class="swatch-btn ${s.color_source === 'custom' && (s.custom_accent_hex || '#4c5633').toLowerCase() === sw.hex ? 'active' : ''}" data-pick-accent="${sw.hex}">
                  <span class="swatch-dot" style="background:${sw.hex};"></span>
                  <span>${sw.name}</span>
                </button>
              `).join('')}
            </div>
          </div>

          <div style="display:flex; align-items:center; justify-content:space-between; gap:16px; flex-wrap:wrap; padding-top:12px; border-top:1px solid var(--border-subtle);">
            <div style="flex:1; min-width:220px;">
              <div class="form-label" style="margin-bottom:6px;">Яркость обоев: <strong class="tabular" id="wallOpVal">${opPct}%</strong></div>
              <input class="range-slider" type="range" id="wallOpacitySlider" min="15" max="65" value="${opPct}" />
            </div>
            <div>
              <button class="soft-pill" id="uploadCustomWallBtn">${IC.plus}<span>Загрузить свои обои</span></button>
              <input type="file" id="customWallInput" accept=".jpg,.jpeg,.png,.webp" hidden />
            </div>
          </div>
        </section>

        <section class="card" style="display:flex; flex-direction:column; gap:16px;">
          <div class="card-head" style="margin-bottom:0; flex-wrap:wrap;">
            <div class="card-title">Коллекция аниме-тем (${filteredSkins.length})</div>
            <div class="pill-group">
              <button class="pill-tab ${state.themeCatFilter === 'all' ? 'active' : ''}" data-tcat="all">Все</button>
              <button class="pill-tab ${state.themeCatFilter === 'anime' ? 'active' : ''}" data-tcat="anime">Аниме</button>
              <button class="pill-tab ${state.themeCatFilter === 'games' ? 'active' : ''}" data-tcat="games">Игры</button>
              <button class="pill-tab ${state.themeCatFilter === 'dark' ? 'active' : ''}" data-tcat="dark">Тёмные</button>
              <button class="pill-tab ${state.themeCatFilter === 'light' ? 'active' : ''}" data-tcat="light">Светлые</button>
            </div>
          </div>

          <div class="theme-gallery-grid">
            ${filteredSkins.map((sk) => `
              <button class="theme-card ${s.theme_mode === 'wallpaper' && s.wallpaper_skin_id === sk.id ? 'active' : ''}" data-apply-skin="${esc(sk.id)}">
                <div class="theme-card-img">
                  <img src="${esc(sk.img)}" alt="${esc(sk.name)}" loading="lazy" />
                  <span class="theme-card-dot" style="background:${esc(sk.colors?.pink || '#9bbd7d')};"></span>
                </div>
                <div class="theme-card-body">
                  <div class="theme-card-name">${esc(sk.name)}</div>
                  <div class="theme-card-sub">${esc(sk.sub || '')}</div>
                </div>
              </button>
            `).join('')}
          </div>
        </section>
      `;
    } else if (state.settingsTab === 'vrm') {
      const vrmOn = s.vrm_enabled !== '0';
      const chars = d.companion?.characters || [];
      const activeCharId = s.active_character || d.companion?.activeCharacter?.id || 'shenhe';
      tabBody = `
        <section class="card" style="display:flex; flex-direction:column; gap:18px;">
          <div class="card-head" style="margin-bottom:0; flex-wrap:wrap;">
            <div>
              <div class="card-title">3D-сцена и твои персонажи</div>
              <div class="subtle" style="margin-top:3px;">Выбери Шэнь Хэ, Аяку или Ху Тао — фон, активные кнопки и 3D-подсветка подстроятся под неё автоматически</div>
            </div>
            <button class="soft-pill ${vrmOn ? 'accent' : ''}" id="stToggleVrmBtn">${vrmOn ? 'Сцена включена' : 'Сцена скрыта'}</button>
          </div>

          <div class="char-slot-grid">
            ${chars.map((ch) => {
              const isAct = ch.id === activeCharId;
              const isShenhe = ch.id === 'shenhe';
              return `
                <article class="char-slot-card ${isAct ? 'active' : ''}">
                  <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
                    <div style="display:flex; align-items:center; gap:9px; min-width:0;">
                      <span class="char-slot-dot" style="background:${esc(ch.rimHex)};"></span>
                      <div style="font-weight:600; font-size:15px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(ch.name)}</div>
                    </div>
                    <span class="status-tag ${isAct ? 'ok' : ''}">${isAct ? 'Активна' : 'Выбрать'}</span>
                  </div>

                  <div class="subtle">${ch.hasCustomVrm ? 'Привязана своя .vrm-модель' : 'Стоит базовая 3D-заглушка — подгрузи файл .vrm'}</div>

                  <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    <button class="soft-pill ${isAct ? 'accent' : ''}" data-pick-char="${esc(ch.id)}">${isAct ? 'Выбрана' : 'Выбрать'}</button>
                    <button class="soft-pill" data-upload-char-vrm="${esc(ch.id)}">${IC.plus}<span>Загрузить .vrm</span></button>
                  </div>

                  <div style="display:flex; flex-direction:column; gap:5px; padding-top:8px; border-top:1px solid var(--border-subtle);">
                    <a class="char-slot-link" href="${esc(ch.getAnimateUrl)}" target="_blank" rel="noopener">
                      <span>${isShenhe ? 'VRoid Hub (Shenhe · скачиваемые)' : 'Скачать с getanimate.app'}</span>${IC.arrowUR}
                    </a>
                    <a class="char-slot-link" href="${esc(ch.vroidUrl)}" target="_blank" rel="noopener">
                      <span>${isShenhe ? 'VRoid Hub (申鶴 · японский тег)' : 'Открыть на VRoid Hub'}</span>${IC.arrowUR}
                    </a>
                  </div>
                </article>
              `;
            }).join('')}
          </div>

          <div class="muted" style="padding:14px 16px; border-radius:14px; background:var(--card-inner); line-height:1.5;">
            Все ссылки для <strong>Шэнь Хэ, Аяки и Ху Тао</strong> ведут на VRoid Hub (для скачивания <code>.vrm</code> нужен вход в Pixiv). Как скачаешь файл, нажми <strong>«Загрузить .vrm»</strong> на карточке персонажа или перетащи его прямо на 3D-сцену справа — он сохранится локально навсегда.
          </div>

          <div style="display:flex; align-items:center; justify-content:space-between; padding-top:10px; border-top:1px solid var(--border-subtle);">
            <div>
              <div style="font-weight:500;">Бережный режим для слабого ноутбука</div>
              <div class="subtle">Ограничение 30 кадров/с и полная заморозка 3D (0% нагрузки), когда окно не в фокусе</div>
            </div>
            <button class="soft-pill ${s.eco_fps_30 !== '0' ? 'accent' : ''}" id="stEcoToggleBtn">${s.eco_fps_30 !== '0' ? '30 FPS · Эко' : '60 FPS'}</button>
          </div>
        </section>
      `;
    } else if (state.settingsTab === 'music') {
      const adaptOn = s.media_adaptive_tint !== '0';
      const srcMode = s.media_source || 'spotify';
      tabBody = `
        <section class="card" style="display:flex; flex-direction:column; gap:18px;">
          <div class="card-head" style="margin-bottom:0; flex-wrap:wrap;">
            <div>
              <div class="card-title">Spotify и музыка с ноутбука</div>
              <div class="subtle" style="margin-top:3px;">Подключается автоматически к Spotify и плеерам Windows — без паролей и API-ключей</div>
            </div>
            <div class="pill-group">
              <button class="pill-tab ${srcMode === 'spotify' ? 'active' : ''}" data-media-src="spotify">Только Spotify</button>
              <button class="pill-tab ${srcMode === 'all' ? 'active' : ''}" data-media-src="all">Все плееры и браузер</button>
            </div>
          </div>

          <div class="spotify-live-card">
            <div class="spotify-live-art">
              ${m.cover_data ? `<img src="${esc(m.cover_data)}" alt="" />` : IC.music}
            </div>
            <div style="flex:1; min-width:0;">
              <div style="display:flex; align-items:center; gap:8px; margin-bottom:3px;">
                <span class="status-tag ${m.status === 'Playing' ? 'ok' : ''}">${m.status === 'Playing' ? `Играет · ${esc(m.app || 'Spotify')}` : m.title ? `На паузе · ${esc(m.app || 'Spotify')}` : 'Ждёт воспроизведения в Spotify'}</span>
              </div>
              <div style="font-weight:600; font-size:15.5px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${m.title ? esc(m.title) : 'Включи любой трек в Spotify на ноутбуке'}</div>
              <div class="muted" style="margin-top:2px;">${m.artist ? esc(m.artist) : 'Название, обложка и оттенок фона подхватятся сами за пару секунд'}</div>
            </div>
            <div style="display:flex; align-items:center; gap:6px;">
              <button class="circle-btn" data-media-cmd="prev" title="Предыдущий">${IC.chevL}</button>
              <button class="circle-btn" data-media-cmd="playpause" title="Пауза / Старт">${m.status === 'Playing' ? IC.pause : IC.play}</button>
              <button class="circle-btn" data-media-cmd="next" title="Следующий">${IC.chevR}</button>
            </div>
          </div>

          <div style="display:flex; align-items:center; justify-content:space-between; padding-top:8px; border-top:1px solid var(--border-subtle);">
            <div>
              <div style="font-weight:500;">Адаптировать цвет интерфейса под обложку трека</div>
              <div class="subtle">Верхнее свечение, активные кнопки и мягкая подсветка 3D-модели подстраиваются под играющий трек</div>
            </div>
            <button class="soft-pill ${adaptOn ? 'accent' : ''}" id="stAdaptMusicBtn">${adaptOn ? 'Включено' : 'Выключено'}</button>
          </div>
        </section>
      `;
    } else {
      tabBody = `
        <section class="card">
          <div class="card-head">
            <div class="card-title">Режим совы и график света</div>
          </div>
          <form id="stScheduleForm" style="display:flex; flex-direction:column; gap:14px; max-width:540px;">
            <div class="form-grid">
              <div class="form-row">
                <label class="form-label">Граница суток совы (час)</label>
                <input class="input-field tabular" type="number" id="stOwl" min="0" max="12" value="${esc(s.owl_day_start_hour || '6')}" />
              </div>
              <div class="form-row">
                <label class="form-label">Группа отключений (Киев)</label>
                <input class="input-field tabular" id="stGrp" value="${esc(s.blackout_group || '1.1')}" />
              </div>
            </div>
            <div class="form-row">
              <label class="form-label">Адрес (хранится только локально у тебя)</label>
              <input class="input-field" id="stAddr" value="${esc(s.blackout_address || 'Київ')}" />
            </div>
            <div style="display:flex; gap:10px;">
              <button class="btn-white" type="submit">Сохранить</button>
              <button class="soft-pill" type="button" id="stSyncBoBtn">${IC.refresh}<span>Обновить график света</span></button>
            </div>
          </form>
        </section>
      `;
    }

    return `
      <header class="page-header">
        <h1 class="page-title">Настройки</h1>
      </header>
      <div class="sub-toolbar">
        <div class="pill-group">
          <button class="pill-tab ${state.settingsTab === 'themes' ? 'active' : ''}" data-st-tab="themes">Оформление и темы</button>
          <button class="pill-tab ${state.settingsTab === 'vrm' ? 'active' : ''}" data-st-tab="vrm">3D-тянка</button>
          <button class="pill-tab ${state.settingsTab === 'music' ? 'active' : ''}" data-st-tab="music">Spotify и музыка</button>
          <button class="pill-tab ${state.settingsTab === 'schedule' ? 'active' : ''}" data-st-tab="schedule">Сова и свет</button>
        </div>
      </div>
      ${tabBody}
    `;
  }

  function openSettingsModal() {
    switchView('settings');
  }

  // ================= VIEW EVENT BINDING =================

  function bindViewEvents() {
    const root = document.getElementById('viewRoot');

    // Today 3-KPI quick jumps
    document.getElementById('kpiPcBtn')?.addEventListener('click', () => { state.activityTab = 'pc'; switchView('activity'); });
    document.getElementById('kpiLightBtn')?.addEventListener('click', () => {
      document.getElementById('todayScheduleCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    document.getElementById('kpiSleepBtn')?.addEventListener('click', () => { state.activityTab = 'sleep'; switchView('activity'); });
    document.getElementById('jumpTodayBtn')?.addEventListener('click', async () => {
      if (state.dashboard?.todayOwl) {
        state.selectedDate = state.dashboard.todayOwl;
        await loadDashboard(false);
      }
    });

    root.querySelectorAll('[data-jump]').forEach((el) => el.addEventListener('click', () => switchView(el.dataset.jump)));
    root.querySelectorAll('[data-pick-date]').forEach((b) => b.addEventListener('click', () => { state.selectedDate = b.dataset.pickDate; loadDashboard(false); }));
    root.querySelectorAll('[data-shift-day]').forEach((b) => b.addEventListener('click', async () => {
      state.selectedDate = shiftDateStr(state.selectedDate || state.dashboard.owlDate, Number(b.dataset.shiftDay));
      if (state.view === 'activity' && state.activityTab === 'sleep') {
        state.sleepData = await apiGet(`/api/sleep/range?days=${state.sleepDays}&date=${encodeURIComponent(state.selectedDate)}`);
      }
      await loadDashboard(false);
    }));

    // Plans
    root.querySelectorAll('[data-plans-tab]').forEach((b) => b.addEventListener('click', async () => {
      state.plansTab = b.dataset.plansTab;
      if (state.plansTab === 'calendar') {
        state.calendarData = await apiGet(`/api/calendar?ym=${encodeURIComponent(state.calendarYm || state.selectedDate.slice(0, 7))}`);
      }
      renderView();
    }));
    document.getElementById('openPlanAddBtn')?.addEventListener('click', () => openAddPlanModal(false));
    document.getElementById('openPlanAddTopBtn')?.addEventListener('click', () => openAddPlanModal(false));
    document.getElementById('openUndatedAddBtn')?.addEventListener('click', () => openAddPlanModal(true));
    root.querySelectorAll('[data-toggle-plan]').forEach((b) => b.addEventListener('click', async () => { await apiPost('/api/plans/toggle', { id: Number(b.dataset.togglePlan) }); await loadDashboard(false); }));
    root.querySelectorAll('[data-del-plan]').forEach((b) => b.addEventListener('click', async () => { await apiPost('/api/plans/delete', { id: Number(b.dataset.delPlan) }); await loadDashboard(false); }));

    // Habits
    document.getElementById('openHabitAddBtn')?.addEventListener('click', openAddHabitModal);
    root.querySelectorAll('[data-toggle-habit]').forEach((b) => b.addEventListener('click', async () => { await apiPost('/api/habits/toggle', { id: Number(b.dataset.toggleHabit), date_str: b.dataset.habitDate }); await loadDashboard(false); }));
    root.querySelectorAll('[data-del-habit]').forEach((b) => b.addEventListener('click', async () => { await apiPost('/api/habits/delete', { id: Number(b.dataset.delHabit) }); await loadDashboard(false); }));

    // Blackout + Hourly blocks
    root.querySelectorAll('[data-toggle-bo]').forEach((el) => el.addEventListener('click', async () => { await apiPost('/api/blackout/toggle-slot', { owl_date: state.selectedDate, slotIdx: Number(el.dataset.toggleBo) }); await loadDashboard(false); }));
    document.getElementById('addBlockBtn')?.addEventListener('click', openAddBlockModal);
    document.getElementById('pasteBlackoutBtn')?.addEventListener('click', openPasteBlackoutModal);
    document.getElementById('syncBlackoutBtn')?.addEventListener('click', async () => {
      showToast('Обновляю график света…');
      const r = await apiPost('/api/blackout/sync', { owl_date: state.selectedDate });
      showToast(r.ok ? 'График света обновлён' : 'Не удалось обновить график');
      await loadDashboard(false);
    });
    document.getElementById('snapLightBtn')?.addEventListener('click', async () => {
      const r = await apiPost('/api/timeblocks/snap-light', { owl_date: state.selectedDate });
      showToast(r.moved > 0 ? `Перенесено блоков: ${r.moved}` : 'Все блоки уже в светлых окнах');
      await loadDashboard(false);
    });
    document.getElementById('quickOwlShiftBtn')?.addEventListener('click', async () => {
      const p1 = state.dashboard?.projects?.[0];
      await apiPost('/api/timeblocks/add', { owl_date: state.selectedDate, start_clock: '16:00', end_clock: '21:00', title: p1 ? p1.title : 'Видео и сценарии', project_id: p1 ? p1.id : 0 });
      await loadDashboard(false);
    });
    root.querySelectorAll('[data-toggle-block]').forEach((b) => b.addEventListener('click', async () => {
      const blk = (state.dashboard?.timeBlocks || []).find((x) => x.id === Number(b.dataset.toggleBlock));
      if (!blk) return;
      await apiPost('/api/timeblocks/update', { id: blk.id, is_done: !blk.is_done });
      await loadDashboard(false);
    }));
    root.querySelectorAll('[data-del-block]').forEach((b) => b.addEventListener('click', async () => { await apiPost('/api/timeblocks/delete', { id: Number(b.dataset.delBlock) }); await loadDashboard(false); }));

    // Activity tabs (ПК / Сон / Привычки)
    root.querySelectorAll('[data-activity-tab]').forEach((b) => b.addEventListener('click', async () => {
      state.activityTab = b.dataset.activityTab;
      if (state.activityTab === 'sleep') {
        state.sleepData = await apiGet(`/api/sleep/range?days=${state.sleepDays}&date=${encodeURIComponent(state.selectedDate)}`);
      }
      renderView();
    }));

    // Activity 1-click rules
    root.querySelectorAll('[data-rule-app]').forEach((sel) => sel.addEventListener('change', async () => {
      const row = sel.closest('.sphere-line');
      const catSel = row.querySelector('[data-rule-field="category"]');
      const projSel = row.querySelector('[data-rule-field="project"]');
      await apiPost('/api/activity/rule', { pattern: sel.dataset.ruleApp, display_name: sel.dataset.ruleDisp, category: catSel.value, project_id: Number(projSel.value) || 0 });
      showToast('Правило обновлено');
      await loadDashboard(false);
    }));

    // Projects
    document.getElementById('addProjectBtn')?.addEventListener('click', () => {
      openModal(`
        <div class="modal-head"><h3>Новый проект</h3><button class="circle-btn" data-close-modal>${IC.x}</button></div>
        <form id="npForm" style="display:flex; flex-direction:column; gap:12px;">
          <input class="input-field" id="npT" placeholder="Название" required />
          <input class="input-field" id="npS" placeholder="Короткое описание" />
          <button class="btn-white" type="submit">Создать</button>
        </form>
      `);
      document.getElementById('npForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        await apiPost('/api/projects/add', { title: document.getElementById('npT').value, subtitle: document.getElementById('npS').value });
        closeModal();
        await loadDashboard(false);
      });
    });
    root.querySelectorAll('[data-proj-status]').forEach((sel) => sel.addEventListener('change', async () => { await apiPost('/api/projects/update', { id: Number(sel.dataset.projStatus), status: sel.value }); await loadDashboard(false); }));
    root.querySelectorAll('[data-add-pitem]').forEach((b) => b.addEventListener('click', () => {
      const pid = Number(b.dataset.addPitem);
      const isMoney = b.dataset.isMoney === '1';
      openModal(`
        <div class="modal-head"><h3>Добавить в проект</h3><button class="circle-btn" data-close-modal>${IC.x}</button></div>
        <form id="piForm" style="display:flex; flex-direction:column; gap:12px;">
          <select class="input-field" id="piK">
            ${isMoney ? '<option value="order">Заказ ($)</option><option value="case">Кейс в портфолио</option>' : ''}
            <option value="task">Шаг</option><option value="idea">Идея</option>
          </select>
          <input class="input-field" id="piT" placeholder="Описание" required />
          ${isMoney ? '<input class="input-field tabular" type="number" id="piU" placeholder="Сумма $" value="0" min="0" />' : ''}
          <button class="btn-white" type="submit">Добавить</button>
        </form>
      `);
      document.getElementById('piForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        await apiPost('/api/projects/items/add', { project_id: pid, kind: document.getElementById('piK').value, title: document.getElementById('piT').value, amount_usd: Number(document.getElementById('piU')?.value || 0) });
        closeModal();
        await loadDashboard(false);
      });
    }));
    root.querySelectorAll('[data-edit-proj]').forEach((b) => b.addEventListener('click', () => {
      const p = (state.dashboard?.projects || []).find((x) => x.id === Number(b.dataset.editProj));
      if (!p) return;
      openModal(`
        <div class="modal-head"><h3>${esc(p.title)}</h3><button class="circle-btn" data-close-modal>${IC.x}</button></div>
        <form id="epF" style="display:flex; flex-direction:column; gap:12px;">
          <div class="form-row"><label class="form-label">Дневная цель (минут)</label><input class="input-field tabular" type="number" id="epT" value="${p.daily_target_min || 0}" /></div>
          <div class="form-row"><label class="form-label">Заметки</label><textarea class="input-field" id="epN">${esc(p.notes || '')}</textarea></div>
          <button class="btn-white" type="submit">Сохранить</button>
        </form>
      `);
      document.getElementById('epF').addEventListener('submit', async (e) => {
        e.preventDefault();
        await apiPost('/api/projects/update', { id: p.id, daily_target_min: Number(document.getElementById('epT').value) || 0, notes: document.getElementById('epN').value });
        closeModal();
        await loadDashboard(false);
      });
    }));
    root.querySelectorAll('[data-toggle-pitem]').forEach((b) => b.addEventListener('click', async () => { await apiPost('/api/projects/items/toggle', { id: Number(b.dataset.togglePitem) }); await loadDashboard(false); }));
    root.querySelectorAll('[data-del-pitem]').forEach((b) => b.addEventListener('click', async () => { await apiPost('/api/projects/items/delete', { id: Number(b.dataset.delPitem) }); await loadDashboard(false); }));

    // Calendar
    root.querySelectorAll('[data-cal-shift]').forEach((b) => b.addEventListener('click', async () => {
      const sh = Number(b.dataset.calShift);
      if (sh === 0) { state.selectedDate = state.dashboard.todayOwl; state.calendarYm = state.selectedDate.slice(0, 7); }
      else {
        const [y, m] = (state.calendarYm || state.selectedDate.slice(0, 7)).split('-').map(Number);
        const dt = new Date(y, m - 1 + sh, 1);
        state.calendarYm = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      }
      state.calendarData = await apiGet(`/api/calendar?ym=${encodeURIComponent(state.calendarYm)}`);
      renderView();
    }));
    root.querySelectorAll('[data-cal-pick]').forEach((b) => b.addEventListener('click', async () => { state.selectedDate = b.dataset.calPick; await loadDashboard(false); }));

    // Media
    document.getElementById('addMediaBtn')?.addEventListener('click', openAddMediaModal);
    document.getElementById('openTierlistBtn')?.addEventListener('click', () => { state.tierFilter = 'all'; openTierlistOverlay(); });
    root.querySelectorAll('[data-mstatus]').forEach((b) => b.addEventListener('click', () => { state.mediaStatusFilter = b.dataset.mstatus; renderView(); }));
    document.getElementById('mediaTypeSel')?.addEventListener('change', (e) => { state.mediaTypeFilter = e.target.value; renderView(); });
    document.getElementById('mediaSearchInput')?.addEventListener('input', (e) => { state.mediaSearch = e.target.value; renderView(); });
    root.querySelectorAll('[data-open-media]').forEach((b) => b.addEventListener('click', () => {
      const it = (state.dashboard?.media || []).find((x) => x.id === Number(b.dataset.openMedia));
      if (it) openMediaDetailModal(it);
    }));

    // Sleep & Mood (inside Activity)
    root.querySelectorAll('[data-sleep-kind]').forEach((b) => b.addEventListener('click', () => { state.sleepKind = b.dataset.sleepKind; renderView(); }));
    root.querySelectorAll('[data-sleep-days]').forEach((b) => b.addEventListener('click', async () => {
      state.sleepDays = Number(b.dataset.sleepDays);
      state.sleepData = await apiGet(`/api/sleep/range?days=${state.sleepDays}&date=${encodeURIComponent(state.selectedDate)}`);
      renderView();
    }));
    document.getElementById('toggleSleepFormBtn')?.addEventListener('click', () => { state.sleepFormOpen = !state.sleepFormOpen; renderView(); });
    document.getElementById('sleepForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await apiPost('/api/sleep/save', { owl_date: state.selectedDate, kind: state.sleepKind, bed_time: document.getElementById('sleepBed').value, wake_time: document.getElementById('sleepWake').value, note: document.getElementById('sleepNote').value });
      state.sleepFormOpen = false;
      state.sleepData = await apiGet(`/api/sleep/range?days=${state.sleepDays}&date=${encodeURIComponent(state.selectedDate)}`);
      showToast('Сон сохранён');
      await loadDashboard(false);
    });
    document.getElementById('focusMoodBtn')?.addEventListener('click', () => document.getElementById('moodNoteInput')?.focus());
    root.querySelectorAll('[data-pick-mood]').forEach((b) => b.addEventListener('click', () => {
      const v = Number(b.dataset.pickMood);
      document.getElementById('moodScoreInput').value = String(v);
      root.querySelectorAll('[data-pick-mood]').forEach((x) => x.classList.toggle('active', Number(x.dataset.pickMood) === v));
    }));
    document.getElementById('moodForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await apiPost('/api/mood/save', { owl_date: state.selectedDate, score: Number(document.getElementById('moodScoreInput').value) || 7, note: document.getElementById('moodNoteInput').value });
      showToast('Самочувствие сохранено');
      await loadDashboard(false);
    });

    // Settings view handlers
    root.querySelectorAll('[data-st-tab]').forEach((b) => b.addEventListener('click', () => { state.settingsTab = b.dataset.stTab; renderView(); }));
    root.querySelectorAll('[data-tcat]').forEach((b) => b.addEventListener('click', () => { state.themeCatFilter = b.dataset.tcat; renderView(); }));
    root.querySelectorAll('[data-set-theme-mode]').forEach((b) => b.addEventListener('click', async () => {
      await apiPost('/api/settings', { theme_mode: b.dataset.setThemeMode });
      await loadDashboard(false);
    }));
    root.querySelectorAll('[data-color-src]').forEach((b) => b.addEventListener('click', async () => {
      await apiPost('/api/settings', { color_source: b.dataset.colorSrc });
      await loadDashboard(false);
    }));
    root.querySelectorAll('[data-pick-accent]').forEach((b) => b.addEventListener('click', async () => {
      await apiPost('/api/settings', { color_source: 'custom', custom_accent_hex: b.dataset.pickAccent });
      await loadDashboard(false);
    }));
    root.querySelectorAll('[data-apply-skin]').forEach((b) => b.addEventListener('click', async () => {
      await apiPost('/api/settings', { theme_mode: 'wallpaper', wallpaper_skin_id: b.dataset.applySkin });
      showToast('Тема применена');
      await loadDashboard(false);
    }));
    const wallSlider = document.getElementById('wallOpacitySlider');
    if (wallSlider) {
      wallSlider.addEventListener('input', () => {
        const v = Number(wallSlider.value) / 100;
        document.getElementById('wallOpVal').textContent = `${wallSlider.value}%`;
        document.documentElement.style.setProperty('--wallpaper-opacity', String(v));
      });
      wallSlider.addEventListener('change', async () => {
        await apiPost('/api/settings', { wallpaper_opacity: (Number(wallSlider.value) / 100).toFixed(2) });
        await loadDashboard(true);
      });
    }
    document.getElementById('uploadCustomWallBtn')?.addEventListener('click', () => document.getElementById('customWallInput')?.click());
    document.getElementById('customWallInput')?.addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const r = await fetch(`/api/wallpapers/upload?name=${encodeURIComponent(f.name)}`, { method: 'POST', body: f });
      const j = await r.json();
      if (j.ok) { showToast('Свои обои установлены'); await loadDashboard(false); }
      else showToast(j.error || 'Ошибка загрузки');
    });
    document.getElementById('stToggleVrmBtn')?.addEventListener('click', async () => {
      const cur = state.dashboard?.settings?.vrm_enabled !== '0';
      await apiPost('/api/settings', { vrm_enabled: cur ? '0' : '1' });
      await loadDashboard(false);
    });
    root.querySelectorAll('[data-pick-char]').forEach((b) => b.addEventListener('click', async () => {
      const cid = b.dataset.pickChar;
      await apiPost('/api/settings', { active_character: cid, companion_id: cid, vrm_enabled: '1' });
      showToast('Персонаж переключён');
      await loadDashboard(false);
    }));
    root.querySelectorAll('[data-upload-char-vrm]').forEach((b) => b.addEventListener('click', () => {
      state.pendingVrmChar = b.dataset.uploadCharVrm;
      document.getElementById('vrmFileInput')?.click();
    }));
    document.getElementById('stEcoToggleBtn')?.addEventListener('click', async () => {
      const cur = state.dashboard?.settings?.eco_fps_30 !== '0';
      await apiPost('/api/settings', { eco_fps_30: cur ? '0' : '1' });
      await loadDashboard(false);
    });
    document.getElementById('stAdaptMusicBtn')?.addEventListener('click', async () => {
      const cur = state.dashboard?.settings?.media_adaptive_tint !== '0';
      await apiPost('/api/settings', { media_adaptive_tint: cur ? '0' : '1' });
      await loadDashboard(false);
    });
    root.querySelectorAll('[data-media-src]').forEach((b) => b.addEventListener('click', async () => {
      await apiPost('/api/settings', { media_source: b.dataset.mediaSrc });
      showToast(b.dataset.mediaSrc === 'spotify' ? 'Источник: только Spotify' : 'Источник: все плееры и браузер');
      await loadDashboard(false);
    }));
    root.querySelectorAll('[data-media-cmd]').forEach((b) => b.addEventListener('click', () => apiPost('/api/media/control', { action: b.dataset.mediaCmd }).catch(() => {})));
    document.getElementById('stScheduleForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await apiPost('/api/settings', {
        owl_day_start_hour: document.getElementById('stOwl').value,
        blackout_group: document.getElementById('stGrp').value.trim() || '1.1',
        blackout_address: document.getElementById('stAddr').value.trim(),
      });
      showToast('Настройки сохранены');
      await loadDashboard(false);
    });
    document.getElementById('stSyncBoBtn')?.addEventListener('click', async () => {
      showToast('Обновляю график света…');
      await apiPost('/api/blackout/sync', { owl_date: state.selectedDate });
      await loadDashboard(false);
    });
  }

  // ================= GLOBAL BINDINGS =================

  function bindGlobal() {
    document.querySelectorAll('#mainNavTabs [data-view]').forEach((el) => el.addEventListener('click', () => {
      const targetView = el.dataset.view;
      document.querySelectorAll('#mainNavTabs [data-view]').forEach((x) => x.classList.toggle('active', x.dataset.view === targetView));
      const navTabs = document.getElementById('mainNavTabs');
      if (navTabs?.parentElement) syncSlidingPills(navTabs.parentElement);
      switchView(targetView);
    }));

    document.querySelectorAll('[data-media-cmd]').forEach((b) => b.addEventListener('click', () => apiPost('/api/media/control', { action: b.dataset.mediaCmd }).catch(() => {})));
    document.getElementById('openSettingsBtn')?.addEventListener('click', () => switchView('settings'));
    document.getElementById('quickAddBtn')?.addEventListener('click', openQuickAddModal);

    // 3D Studio Alcove controls & character tabs (Teto / Ayaka / Hu Tao)
    const toggleVrm = async () => {
      const cur = state.dashboard?.settings?.vrm_enabled !== '0';
      await apiPost('/api/settings', { vrm_enabled: cur ? '0' : '1' });
      await loadDashboard(false);
    };
    document.getElementById('toggleVrmTopBtn')?.addEventListener('click', toggleVrm);
    document.getElementById('vrmHideBtn')?.addEventListener('click', toggleVrm);
    document.getElementById('vrmResetBtn')?.addEventListener('click', () => window.v4VrmStage?.resetView());
    document.querySelectorAll('#alcoveCharTabs [data-char]').forEach((b) => b.addEventListener('click', async () => {
      const cid = b.dataset.char;
      document.querySelectorAll('#alcoveCharTabs [data-char]').forEach((el) => {
        el.classList.toggle('active', el.dataset.char === cid);
      });
      const tabsEl = document.getElementById('alcoveCharTabs');
      if (tabsEl?.parentElement) syncSlidingPills(tabsEl.parentElement);
      await apiPost('/api/settings', { active_character: cid, companion_id: cid, vrm_enabled: '1' });
      await loadDashboard(false);
    }));
    document.getElementById('vrmUploadBtn')?.addEventListener('click', () => {
      state.pendingVrmChar = state.dashboard?.settings?.active_character || 'shenhe';
      document.getElementById('vrmFileInput')?.click();
    });
    document.getElementById('vrmFileInput')?.addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      const targetChar = state.pendingVrmChar || state.dashboard?.settings?.active_character || 'shenhe';
      state.pendingVrmChar = '';
      if (f) window.v4VrmStage?.uploadModelFile(f, targetChar);
      e.target.value = '';
    });

    const bd = document.getElementById('modalBackdrop');
    bd.addEventListener('click', (e) => { if (e.target === bd || e.target.closest('[data-close-modal]')) closeModal(); });

    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearchModal(); }
      else if (e.key === 'Escape') { closeModal(); }
    });

    let resizeTimer = 0;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => syncSlidingPills(document), 120);
    }, { passive: true });

    // Live 2.5s Spotify & background state sync without full page re-renders
    let lastMediaSig = '';
    setInterval(async () => {
      if (document.hidden) return;
      try {
        const ping = await apiGet('/api/ping');
        if (ping.version && ping.version !== APP_VERSION) {
          window.location.reload();
          return;
        }
        if (ping.liveMedia && state.dashboard) {
          const m = ping.liveMedia;
          const sig = `${m.title}|${m.artist}|${m.status}|${m.accent_hex}|${(m.cover_data || '').length}`;
          if (sig !== lastMediaSig) {
            lastMediaSig = sig;
            state.dashboard.liveMedia = m;
            applyThemeAndMedia(state.dashboard);
            if (state.view === 'settings' && state.settingsTab === 'music') renderView();
          }
        }
        if (ping.dataVersion && ping.dataVersion !== state.lastDataVersion) await loadDashboard(true);
      } catch {}
    }, 2500);
  }

  bindGlobal();
  loadDashboard(false);
})();
