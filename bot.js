const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { execFileSync, spawn } = require('node:child_process');

const {
  toDateStr,
  toTimeStr,
  addDaysStr,
  getIsoDayOfWeek,
  getOwlStartHour,
  getOwlDateStr,
  getOwlMinuteOfDay,
  owlMinToClockStr,
  getSetting,
  setSetting,
  getAllSettings,
  getAppRules,
  upsertAppRule,
  recordActivityPulse,
  getActivitySummaryForDate,
  saveBlackoutSchedule,
  getOwlDayBlackout,
  toggleBlackoutHalfHour,
  getTimeBlocksForDate,
  addTimeBlock,
  updateTimeBlock,
  deleteTimeBlock,
  snapTimeBlocksToLight,
  getProjectsWithDetails,
  addProject,
  updateProject,
  addProjectItem,
  toggleProjectItem,
  deleteProjectItem,
  addPlan,
  togglePlanDone,
  deletePlan,
  getPlansForOwlDate,
  getPlansInRange,
  getHabitsWeekView,
  addHabit,
  toggleHabit,
  deleteHabit,
  saveSleepLog,
  getSleepStats,
  saveMoodLog,
  getMoodForDate,
  addSphereLog,
  deleteSphereLog,
  getSphereRadarStats,
  recordMusicTrack,
  getMusicStats,
  getMediaItems,
  addMediaItem,
  updateMediaItem,
  deleteMediaItem,
  getChatMessages,
  addChatMessage,
  clearChatMessages,
} = require('./db');

const WEB_PORT = parseInt(process.env.WEB_PORT || '3847', 10);
const PID_FILE = path.join(__dirname, 'bot.pid');
const PUBLIC_DIR = path.join(__dirname, 'public');
const MODELS_DIR = path.join(PUBLIC_DIR, 'models');
const VRM_DIR = path.join(PUBLIC_DIR, 'vrm');
const WALLS_DIR = path.join(PUBLIC_DIR, 'custom-walls');
fs.mkdirSync(MODELS_DIR, { recursive: true });
fs.mkdirSync(VRM_DIR, { recursive: true });
fs.mkdirSync(WALLS_DIR, { recursive: true });

let trackerChild = null;
function startNativeWinTracker() {
  const trackerExe = path.join(__dirname, 'bin', 'win-tracker.exe');
  if (!fs.existsSync(trackerExe)) return;
  try {
    trackerChild = spawn(trackerExe, [], {
      cwd: __dirname,
      windowsHide: true,
      stdio: 'ignore',
      detached: false,
    });
    trackerChild.on('exit', () => {
      trackerChild = null;
    });
  } catch (err) {
    console.error('[win-tracker]', err.message);
  }
}

process.on('exit', () => {
  try { trackerChild?.kill(); } catch {}
});

let dataVersion = 1;
function bumpVersion() {
  dataVersion++;
}

// Состояние живого плеера Windows + очередь медиакоманд для Помощник.exe
let liveMediaState = {
  title: '',
  artist: '',
  app: '',
  status: 'Stopped', // Playing | Paused | Stopped
  cover_data: '',
  accent_hex: '#6d7c47',
  updatedAt: 0,
};
const pendingDesktopCommands = [];

function isLoopback(req) {
  const ip = String(req.socket?.remoteAddress || '');
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

function sendJson(res, code, data) {
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(data));
}

function readBody(req, maxBytes = 25 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (ch) => {
      total += ch.length;
      if (total > maxBytes) {
        reject(new Error('Слишком большой размер запроса'));
        req.destroy();
        return;
      }
      chunks.push(ch);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readJsonBody(req) {
  const buf = await readBody(req, 4 * 1024 * 1024);
  if (!buf.length) return {};
  return JSON.parse(buf.toString('utf8'));
}

// ================= АВТОЗАГРУЗКА ГРАФИКОВ ОТКЛЮЧЕНИЙ СВЕТА (КИЕВ 47.1) =================

let blackoutFetchBusy = false;

async function syncKyivBlackoutSchedule(force = false) {
  if (blackoutFetchBusy) return { ok: false, busy: true };
  blackoutFetchBusy = true;
  const group = String(getSetting('blackout_group', '47.1') || '47.1').trim();
  const results = { ok: false, source: '', group, updatedDates: [] };

  try {
    // 1. Официальный Yasno API (Киев: region=25, dso=902)
    try {
      const resp = await fetch(
        'https://app.yasno.ua/api/blackout-service/public/shutdowns/regions/25/dsos/902/planned-outages',
        { signal: AbortSignal.timeout(9000), headers: { 'User-Agent': 'HelpTool/4.0' } }
      );
      if (resp.ok) {
        const data = await resp.json();
        const grp = data && data[group];
        if (grp) {
          for (const dayKey of ['today', 'tomorrow']) {
            const dObj = grp[dayKey];
            if (!dObj || !dObj.date) continue;
            const dStr = String(dObj.date).slice(0, 10);
            if (!/^\d{4}-\d{2}-\d{2}$/.test(dStr)) continue;
            if (Array.isArray(dObj.slots) && dObj.slots.length > 0) {
              saveBlackoutSchedule({
                date_str: dStr,
                group_id: group,
                source: 'yasno',
                status: dObj.status || 'ScheduleApplies',
                updated_at: grp.updatedOn || new Date().toISOString(),
                slots: dObj.slots,
                manual_override: force ? 0 : 0,
              });
              results.updatedDates.push(dStr);
            }
          }
          if (results.updatedDates.length > 0) {
            results.ok = true;
            results.source = 'yasno';
            bumpVersion();
          }
        }
      }
    } catch (err) {
      console.error('[blackout yasno]', err.message);
    }

    // 2. Резервное открытое зеркало (Baskerville42/outage-data-ua) — подтягиваем, если Yasno не отдал данные ИЛИ не хватает вчерашних суток совы (00:00–05:59)
    const owlToday = getOwlDateStr();
    const needMirror = !results.ok || !results.updatedDates.includes(owlToday);
    if (needMirror) {
      try {
        const resp = await fetch(
          'https://raw.githubusercontent.com/Baskerville42/outage-data-ua/main/data/kyiv.json',
          { signal: AbortSignal.timeout(10000), headers: { 'User-Agent': 'HelpTool/4.0' } }
        );
        if (resp.ok) {
          const data = await resp.json();
          const factData = data?.fact?.data || {};
          const gKey = `GPV${group}`;
          for (const [tsKey, groupsObj] of Object.entries(factData)) {
            const gMap = groupsObj && groupsObj[gKey];
            if (!gMap) continue;
            const dt = new Date(Number(tsKey) * 1000);
            if (Number.isNaN(dt.getTime())) continue;
            const dStr = toDateStr(dt);
            // Не перезаписываем свежие данные Yasno для тех же дат
            if (results.updatedDates.includes(dStr)) continue;
            const halfArr = new Array(48).fill('light');
            for (let h = 1; h <= 24; h++) {
              const val = String(gMap[String(h)] || 'yes').toLowerCase();
              const i0 = (h - 1) * 2;
              if (val === 'no') { halfArr[i0] = 'off'; halfArr[i0 + 1] = 'off'; }
              else if (val === 'first') { halfArr[i0] = 'off'; halfArr[i0 + 1] = 'light'; }
              else if (val === 'second') { halfArr[i0] = 'light'; halfArr[i0 + 1] = 'off'; }
              else if (val === 'maybe' || val === 'mfirst' || val === 'msecond') {
                halfArr[i0] = val === 'msecond' ? 'light' : 'maybe';
                halfArr[i0 + 1] = val === 'mfirst' ? 'light' : 'maybe';
              }
            }
            const slots = [];
            let curT = halfArr[0];
            let curS = 0;
            for (let i = 1; i <= 48; i++) {
              if (i === 48 || halfArr[i] !== curT) {
                slots.push({
                  start: curS * 30,
                  end: i * 30,
                  type: curT === 'off' ? 'Definite' : curT === 'maybe' ? 'Possible' : 'NotPlanned',
                });
                curT = halfArr[i];
                curS = i;
              }
            }
            saveBlackoutSchedule({
              date_str: dStr,
              group_id: group,
              source: 'outage-data-ua',
              status: 'ScheduleApplies',
              updated_at: data?.lastUpdated || new Date().toISOString(),
              slots,
              manual_override: 0,
            });
            results.updatedDates.push(dStr);
          }
          if (results.updatedDates.length > 0) {
            results.ok = true;
            results.source = results.source ? `${results.source}+mirror` : 'outage-data-ua';
            bumpVersion();
          }
        }
      } catch (err) {
        console.error('[blackout mirror]', err.message);
      }
    }
  } finally {
    blackoutFetchBusy = false;
  }
  return results;
}

// Парсер экстренного текста графика света (например "00:30 - 10:00, 12:30 - 19:30")
function parseAndApplyBlackoutText(dateStr, rawText) {
  const txt = String(rawText || '').trim();
  const halfArr = new Array(48).fill('light');
  const rx = /(\d{1,2})[:.](\d{2})\s*[-–—до]+\s*(\d{1,2})[:.](\d{2})/gi;
  let match;
  let found = 0;
  while ((match = rx.exec(txt)) !== null) {
    const sMin = (parseInt(match[1], 10) % 24) * 60 + parseInt(match[2], 10);
    let eH = parseInt(match[3], 10);
    let eM = parseInt(match[4], 10);
    const eMin = eH === 24 ? 1440 : (eH % 24) * 60 + eM;
    const a = Math.max(0, Math.floor(sMin / 30));
    const b = Math.min(48, Math.ceil((eMin <= sMin ? 1440 : eMin) / 30));
    for (let i = a; i < b; i++) halfArr[i] = 'off';
    found++;
  }
  if (!found) return { ok: false, error: 'Не нашёл интервалы вида 12:30-19:30 в тексте' };

  const slots = [];
  let curT = halfArr[0];
  let curS = 0;
  for (let i = 1; i <= 48; i++) {
    if (i === 48 || halfArr[i] !== curT) {
      slots.push({ start: curS * 30, end: i * 30, type: curT === 'off' ? 'Definite' : 'NotPlanned' });
      curT = halfArr[i];
      curS = i;
    }
  }
  saveBlackoutSchedule({
    date_str: dateStr,
    group_id: getSetting('blackout_group', '47.1'),
    source: 'telegram-paste',
    status: 'ManualOverride',
    updated_at: new Date().toISOString(),
    slots,
    manual_override: 1,
  });
  bumpVersion();
  return { ok: true, intervals: found };
}

// ================= АВТОПОИСК ПОСТЕРОВ ДЛЯ МЕДИАТЕКИ (БЕЗ ПЛАТНЫХ КЛЮЧЕЙ) =================

async function searchMediaPosters(query, mediaType = 'movie') {
  const q = String(query || '').trim();
  if (!q) return [];
  const results = [];

  const fetchImdb = async () => {
    const r = await fetch(
      `https://v3.sg.media-imdb.com/suggestion/x/${encodeURIComponent(q)}.json`,
      { signal: AbortSignal.timeout(7000), headers: { 'User-Agent': 'HelpTool/4.0' } }
    );
    if (!r.ok) return [];
    const j = await r.json();
    const out = [];
    for (const m of j.d || []) {
      if (!m.l) continue;
      if (m.qid && !/movie|tvSeries|tvMiniSeries|tvMovie|short|video/i.test(m.qid)) continue;
      const rawImg = m.i?.imageUrl || '';
      const poster = rawImg ? rawImg.replace(/\._V1_.*\.jpg$/i, '._V1_UX420_.jpg') : '';
      out.push({
        title: m.l,
        subtitle: m.s || m.q || '',
        year: m.y ? String(m.y) : '',
        poster_url: poster,
        media_type: mediaType,
      });
    }
    return out.slice(0, 8);
  };

  try {
    if (mediaType === 'anime') {
      // AniList GraphQL (быстрый, без ключей) + IMDb fallback
      try {
        const r = await fetch('https://graphql.anilist.co', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          signal: AbortSignal.timeout(6500),
          body: JSON.stringify({
            query: 'query ($s: String) { Page(perPage: 8) { media(search: $s, type: ANIME) { title { romaji english } seasonYear episodes coverImage { large } } } }',
            variables: { s: q },
          }),
        });
        if (r.ok) {
          const j = await r.json();
          for (const a of j?.data?.Page?.media || []) {
            results.push({
              title: a.title?.english || a.title?.romaji || q,
              subtitle: a.episodes ? `${a.episodes} эп.` : 'Аниме',
              year: a.seasonYear ? String(a.seasonYear) : '',
              poster_url: a.coverImage?.large || '',
              media_type: 'anime',
            });
          }
        }
      } catch {}
      if (!results.length) results.push(...(await fetchImdb()));
    } else if (mediaType === 'book') {
      const r = await fetch(`https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=8`, { signal: AbortSignal.timeout(7000) });
      if (r.ok) {
        const j = await r.json();
        for (const b of j.docs || []) {
          const cover = b.cover_i ? `https://covers.openlibrary.org/b/id/${b.cover_i}-L.jpg` : '';
          results.push({
            title: b.title || q,
            subtitle: Array.isArray(b.author_name) ? b.author_name[0] : '',
            year: String(b.first_publish_year || ''),
            poster_url: cover,
            media_type: 'book',
          });
        }
      }
    } else if (mediaType === 'series') {
      results.push(...(await fetchImdb()));
      if (!results.length) {
        const r = await fetch(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(6500) });
        if (r.ok) {
          const arr = await r.json();
          for (const it of (arr || []).slice(0, 8)) {
            const s = it.show || {};
            results.push({
              title: s.name || q,
              subtitle: Array.isArray(s.genres) ? s.genres.slice(0, 2).join(', ') : '',
              year: String(s.premiered || '').slice(0, 4),
              poster_url: s.image?.original || s.image?.medium || '',
              media_type: 'series',
            });
          }
        }
      }
    } else {
      results.push(...(await fetchImdb()));
    }
  } catch (err) {
    console.error('[poster search]', err.message);
  }
  return results;
}

// ================= ЖИВЫЕ РЕПЛИКИ И ЧАТ С КОМПАНЬОНОМ (ШЭНЬ ХЭ / АЯКА / ХУ ТАО) =================

const COMPANION_PERSONAS = {
  shenhe: {
    id: 'shenhe',
    name: 'Шэнь Хэ',
    shortName: 'Шэнь Хэ',
    accent: '#7ee2d1',
    ambientHex: '#254a52',
    rimHex: '#7ee2d1',
    fallbackVrm: '/vrm/AvatarSample_A.vrm',
    getAnimateUrl: 'https://hub.vroid.com/en/search/%23Shenhe?is_downloadable=1',
    vroidUrl: 'https://hub.vroid.com/en/search/%23%E7%94%B3%E9%B6%B4?is_downloadable=1',
    image: '',
    stylePrompt:
      'Ты Шэнь Хэ — сдержанная, собранная и искренняя ученица Адептов. Общайся спокойно, кратко, на русском, на "ты", без лишней суеты и пафоса. Помогай сохранять концентрацию на работе, следить за сном и беречь силы.',
  },
  ayaka: {
    id: 'ayaka',
    name: 'Камисато Аяка',
    shortName: 'Аяка',
    accent: '#7cc4fa',
    ambientHex: '#284969',
    rimHex: '#7cc4fa',
    fallbackVrm: '/vrm/AvatarSample_A.vrm',
    getAnimateUrl: 'https://getanimate.app/models/genshin-impact/ayaka',
    vroidUrl: 'https://hub.vroid.com/en/characters/5655583429329289333/models/6815724219876931242',
    image: '/companions/ayaka.png',
    stylePrompt:
      'Ты Камисато Аяка — изящная, спокойная и внимательная компаньонка с мягкой поддержкой. Говори коротко, вежливо, на русском, на "ты", поддерживай дисциплину и бережное отношение к сну и свету.',
  },
  hutao: {
    id: 'hutao',
    name: 'Ху Тао',
    shortName: 'Ху Тао',
    accent: '#f58b5c',
    ambientHex: '#6b3224',
    rimHex: '#f58b5c',
    fallbackVrm: '/vrm/AvatarSample_A.vrm',
    getAnimateUrl: 'https://getanimate.app/models/genshin-impact/hu-tao',
    vroidUrl: 'https://hub.vroid.com/en/characters/3126394925091229470/models/2931226014120177416',
    image: '/companions/hutao.png',
    stylePrompt:
      'Ты Ху Тао — озорная, хитрющая и остроумная компаньонка. Говори коротко, игриво, на русском, на "ты", любишь подколоть за залипание в TikTok/YouTube и бодро зарядить на работу над сценариями.',
  },
};

function buildLiveCompanionBubble(companionId, tone, activity, blackout, sleepStats) {
  const workMin = Math.round((activity.byCategory.work || 0) / 60);
  const videoMin = Math.round((activity.byCategory.video || 0) / 60);
  const wh = Math.floor(workMin / 60);
  const wm = workMin % 60;
  const workTxt = wh > 0 ? `${wh} ч ${wm} мин` : `${wm} мин`;
  const calm = tone === 'calm';

  if (blackout.currentStatus === 'off' && blackout.nextChangeLabel) {
    if (calm) return `Сейчас отключение по группе ${blackout.group}. ${blackout.nextChangeLabel} — можно набросать идеи для сценариев офлайн.`;
    if (companionId === 'hutao') return `Хе-хе, свет выключили по ${blackout.group}! ${blackout.nextChangeLabel} — самое время придумать гениальный поворот сюжета в темноте.`;
    if (companionId === 'ayaka') return `Сейчас пауза по свету (${blackout.group}). ${blackout.nextChangeLabel} — береги заряд ноутбука и немного передохни.`;
    return `Сейчас тишина без света (${blackout.group}). ${blackout.nextChangeLabel}. Сохрани мысли на бумаге, остальное подождёт.`;
  }

  if (workMin >= 240) {
    if (calm) return `Уже ${workTxt} работы за день — дневная норма по видео и сценариям выполнена.`;
    if (companionId === 'hutao') return `${workTxt} работы?! Ого, кто-то сегодня в огне! Не забудь попить воды, герой.`;
    if (companionId === 'ayaka') return `${workTxt} сосредоточенной работы — это действительно достойный результат. Горжусь твоей выдержкой.`;
    return `Уже ${workTxt} собранной работы. Хороший темп — не забывай вовремя отдыхать.`;
  }

  if (videoMin >= 90 && videoMin > workMin) {
    const vh = Math.floor(videoMin / 60);
    const vm = videoMin % 60;
    const vTxt = vh > 0 ? `${vh} ч ${vm} мин` : `${vm} мин`;
    if (calm) return `На видео ушло уже ${vTxt}. Лучше переключиться на главный проект, пока есть свет.`;
    if (companionId === 'hutao') return `${vTxt} в видео, серьёзно? Сценарии сами себя не напишут, ай-ай-ай~`;
    if (companionId === 'ayaka') return `Видео отняли уже ${vTxt}. Может, вернёмся к сценариям, пока свет на месте?`;
    return `На видео ушло ${vTxt}. Лучше вернуть фокус на главный проект, пока есть свет.`;
  }

  if (blackout.nextChangeLabel && blackout.currentStatus === 'light') {
    if (calm) return `Свет сейчас есть (${blackout.group}). ${blackout.nextChangeLabel}. В работе: ${workTxt}.`;
    if (companionId === 'hutao') return `Свет горит! ${blackout.nextChangeLabel} — успеваем выжать максимум из смены!`;
    if (companionId === 'ayaka') return `Сейчас светлое окно. ${blackout.nextChangeLabel} — удачное время спокойно закрыть главный блок.`;
    return `Свет на месте. ${blackout.nextChangeLabel}. В работе уже ${workTxt} — продолжим спокойно.`;
  }

  if (sleepStats?.todayMain && !sleepStats.todayMain.confirmed) {
    return `Похоже, ты спал около ${Math.floor(sleepStats.todayMain.duration_min / 60)} ч ${sleepStats.todayMain.duration_min % 60} мин — загляни в «Дневник» подтвердить сон.`;
  }

  if (companionId === 'hutao') return `Йоу, сова! Смена открыта — какой проект сегодня прокачаем первым?`;
  if (companionId === 'ayaka') return `Рада тебя видеть. Посмотрим светлые окна на день и спокойно выстроим график.`;
  return `Я рядом. Светлые окна и твои пять проектов уже перед тобой.`;
}

async function replyFromCompanion(userMessage) {
  const companionId = getSetting('companion_id', 'shenhe') || 'shenhe';
  const persona = COMPANION_PERSONAS[companionId] || COMPANION_PERSONAS.shenhe;
  const owlDate = getOwlDateStr();
  const act = getActivitySummaryForDate(owlDate);
  const blackout = getOwlDayBlackout(owlDate);
  const projects = getProjectsWithDetails();
  const sleep = getSleepStats(owlDate, 7);

  addChatMessage('user', companionId, userMessage);

  const geminiKey = getSetting('gemini_api_key', '');
  const workMin = Math.round((act.byCategory.work || 0) / 60);
  const videoMin = Math.round((act.byCategory.video || 0) / 60);
  const totalMin = Math.round((act.totalSec || 0) / 60);

  let replyText = '';
  if (geminiKey) {
    try {
      const ctx = [
        `Сегодняшний день совы: ${owlDate}, текущее время: ${toTimeStr()}.`,
        `За ПК: ${Math.floor(totalMin / 60)}ч ${totalMin % 60}м (Работа: ${Math.floor(workMin / 60)}ч ${workMin % 60}м, Видео: ${videoMin}м).`,
        `Свет (Киев, группа ${blackout.group}): сейчас ${blackout.currentStatus === 'off' ? 'НЕТ СВЕТА' : 'СВЕТ ЕСТЬ'}. ${blackout.nextChangeLabel || ''}.`,
        `Светлые окна сегодня: ${blackout.lightWindows.map((w) => `${w.startClock}-${w.endClock}`).join(', ') || 'уточняется'}.`,
        `Проекты пользователя: ${projects.map((p) => `${p.title} (${p.status})`).join('; ')}.`,
        `Сон: ${sleep.todayMain ? `${Math.floor(sleep.todayMain.duration_min / 60)}ч ${sleep.todayMain.duration_min % 60}м` : 'не записан'}.`,
      ].join('\n');

      const recentHistory = getChatMessages(10).map((m) => ({
        role: m.role === 'user' ? 'user' : 'model',
        parts: [{ text: m.content }],
      }));

      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(20000),
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: `${persona.stylePrompt}\n\nАктуальные данные пользователя:\n${ctx}\nОтвечай по делу, живо, максимум 2–4 предложения.` }],
            },
            contents: recentHistory,
          }),
        }
      );
      if (resp.ok) {
        const j = await resp.json();
        replyText = j?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim() || '';
      }
    } catch (err) {
      console.error('[gemini chat]', err.message);
    }
  }

  if (!replyText) {
    const low = userMessage.toLowerCase();
    if (/свет|отключ|блек|блэк|47/.test(low)) {
      const wins = blackout.lightWindows.map((w) => `${w.startClock}–${w.endClock}`).join(', ');
      replyText = `По группе ${blackout.group} сейчас ${blackout.currentStatus === 'off' ? 'света нет' : 'свет есть'}. ${blackout.nextChangeLabel ? blackout.nextChangeLabel + '. ' : ''}Светлые окна на сегодня: ${wins || 'пока нет данных'}.`;
    } else if (/стат|работ|итог|скольк/.test(low)) {
      replyText = `За сегодня: за ПК ${Math.floor(totalMin / 60)} ч ${totalMin % 60} мин, из них в работе ${Math.floor(workMin / 60)} ч ${workMin % 60} мин и на видео ${videoMin} мин. Держи темп на сценариях!`;
    } else if (/проект|сценари|дизайн|мод/.test(low)) {
      const focusP = projects.find((p) => p.status === 'focus') || projects[0];
      replyText = `Главный фокус сейчас — «${focusP?.title || 'Видео и сценарии'}». Если хочешь разгрузить голову, загляни в карточку «Дизайн → Монетизация» и закрой один шаг для портфолио.`;
    } else {
      replyText = `${buildLiveCompanionBubble(companionId, getSetting('companion_tone', 'playful'), act, blackout, sleep)} (Подключи ключ Google Gemini в настройках, и я смогу болтать с тобой на любые темы и помогать со сценариями!)`;
    }
  }

  const saved = addChatMessage('assistant', companionId, replyText);
  bumpVersion();
  return saved;
}

// ================= СТАТИЧЕСКИЕ ФАЙЛЫ =================

const MIME_MAP = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.vrm': 'application/octet-stream',
  '.glb': 'model/gltf-binary',
};

function serveStaticFile(res, absPath, cacheHeader = 'no-cache') {
  if (!fs.existsSync(absPath)) return false;
  const stat = fs.statSync(absPath);
  if (stat.isDirectory()) return false;
  const ext = path.extname(absPath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME_MAP[ext] || 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': cacheHeader,
  });
  fs.createReadStream(absPath).pipe(res);
  return true;
}

// ================= ЕДИНЫЙ DASHBOARD SNAPSHOT =================

function buildDashboardPayload(selectedOwlDate) {
  const todayOwl = getOwlDateStr();
  const owlDate = selectedOwlDate && /^\d{4}-\d{2}-\d{2}$/.test(selectedOwlDate) ? selectedOwlDate : todayOwl;
  const settings = getAllSettings(false);
  const activity = getActivitySummaryForDate(owlDate);
  const blackout = getOwlDayBlackout(owlDate);
  const timeBlocks = getTimeBlocksForDate(owlDate);
  const plans = getPlansForOwlDate(owlDate);
  const habitsWeek = getHabitsWeekView(owlDate);
  const projects = getProjectsWithDetails();
  const sleep = getSleepStats(owlDate, 7);
  const mood = getMoodForDate(owlDate);
  const radarWeek = getSphereRadarStats(owlDate, 'week');
  const music = getMusicStats(owlDate);
  const media = getMediaItems();
  const sphereToday = require('./db').db
    .prepare(`SELECT * FROM sphere_logs WHERE owl_date = ? ORDER BY id DESC`)
    .all(owlDate);

  const rawActiveChar = settings.active_character || settings.companion_id || 'shenhe';
  const activeCharId = COMPANION_PERSONAS[rawActiveChar] ? rawActiveChar : 'shenhe';
  const persona = COMPANION_PERSONAS[activeCharId];
  const characters = ['shenhe', 'ayaka', 'hutao'].map((cid) => {
    const p = COMPANION_PERSONAS[cid];
    const customVrmUrl = settings[`vrm_url_${cid}`] || '';
    return {
      id: p.id,
      name: p.name,
      shortName: p.shortName,
      accent: p.accent,
      ambientHex: p.ambientHex,
      rimHex: p.rimHex,
      fallbackVrm: p.fallbackVrm,
      customVrmUrl,
      resolvedVrmUrl: customVrmUrl || p.fallbackVrm,
      hasCustomVrm: Boolean(customVrmUrl),
      getAnimateUrl: p.getAnimateUrl,
      vroidUrl: p.vroidUrl,
    };
  });
  const activeCharacter = characters.find((c) => c.id === activeCharId) || characters[0];
  const companionBubble = buildLiveCompanionBubble(
    activeCharId,
    settings.companion_tone || 'playful',
    activity,
    blackout,
    sleep
  );

  // Проверяем список загруженных пользователем .vrm / .glb файлов в public/models/
  let customModels = [];
  try {
    customModels = fs
      .readdirSync(MODELS_DIR)
      .filter((f) => /\.(vrm|glb)$/i.test(f))
      .map((f) => ({ name: f, url: `/models/${encodeURIComponent(f)}` }));
  } catch {}

  const builtinVrmModels = [];
  try {
    const vrmMeta = {
      'AvatarSample_A.vrm': { name: 'Аниме-тян (VRoid A)', desc: 'Современная 3D-модель VRoid Studio' },
      'AliciaSolid.vrm': { name: 'Алисия (3D Классика)', desc: 'Лёгкая 3D-модель (7.8 МБ)' },
    };
    for (const f of fs.readdirSync(VRM_DIR).filter((x) => /\.(vrm|glb)$/i.test(x))) {
      builtinVrmModels.push({
        file: f,
        name: vrmMeta[f]?.name || f.replace(/\.(vrm|glb)$/i, ''),
        desc: vrmMeta[f]?.desc || 'Встроенная 3D-модель',
        url: `/vrm/${encodeURIComponent(f)}`,
      });
    }
  } catch {}

  // Лента 7 дней вокруг выбранного дня для экрана «Сегодня» (как на видео!)
  const iso = getIsoDayOfWeek(owlDate);
  const mon = addDaysStr(owlDate, -(iso - 1));
  const DAY_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
  const weekRibbon = [];
  for (let i = 0; i < 7; i++) {
    const dStr = addDaysStr(mon, i);
    weekRibbon.push({
      date: dStr,
      dayShort: DAY_SHORT[i],
      dayNum: Number(dStr.slice(8, 10)),
      isToday: dStr === todayOwl,
      isSelected: dStr === owlDate,
    });
  }

  return {
    version: '4.0.0',
    dataVersion,
    todayOwl,
    owlDate,
    owlStartHour: getOwlStartHour(),
    nowOwlMin: getOwlMinuteOfDay(),
    nowClock: toTimeStr(),
    settings,
    weekRibbon,
    liveMedia: liveMediaState,
    music,
    activity,
    blackout,
    timeBlocks,
    plans,
    habitsWeek,
    projects,
    sleep,
    mood,
    sphereToday,
    radarWeek,
    media,
    companion: {
      ...persona,
      bubble: companionBubble,
      activeCharacter,
      characters,
      all: Object.values(COMPANION_PERSONAS),
      builtinVrmModels,
      customModels,
    },
    chat: getChatMessages(40),
  };
}

// ================= HTTP СЕРВЕР (СТРОГО 127.0.0.1) =================

function startServer() {
  const server = http.createServer(async (req, res) => {
    try {
      if (!isLoopback(req)) {
        sendJson(res, 403, { error: 'Доступ разрешён только локально с компьютера' });
        return;
      }

      const parsedUrl = new URL(req.url || '/', `http://127.0.0.1:${WEB_PORT}`);
      const pathname = decodeURIComponent(parsedUrl.pathname);

      // Главная страница и статика
      if (req.method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
        serveStaticFile(res, path.join(PUBLIC_DIR, 'index.html'), 'no-store, no-cache, must-revalidate');
        return;
      }

      if (req.method === 'GET' && (pathname.startsWith('/css/') || pathname.startsWith('/js/') || pathname.startsWith('/fonts/') || pathname.startsWith('/vendor/') || pathname.startsWith('/companions/') || pathname.startsWith('/gallery/') || pathname.startsWith('/models/') || pathname.startsWith('/vrm/') || pathname.startsWith('/custom-walls/'))) {
        const rel = pathname.replace(/^\/+/, '');
        const resolved = path.resolve(PUBLIC_DIR, rel);
        if (resolved.startsWith(path.resolve(PUBLIC_DIR) + path.sep)) {
          const cache = pathname.startsWith('/vendor/') || pathname.startsWith('/fonts/') || pathname.startsWith('/vrm/') || pathname.startsWith('/companions/') || pathname.startsWith('/gallery/')
            ? 'public, max-age=86400'
            : pathname.startsWith('/models/') || pathname.startsWith('/custom-walls/')
            ? 'public, max-age=3600'
            : 'no-store, no-cache, must-revalidate';
          if (serveStaticFile(res, resolved, cache)) return;
        }
      }

      if (req.method === 'GET' && (pathname === '/joker-noir-v2.ico' || pathname === '/favicon.ico')) {
        if (serveStaticFile(res, path.join(__dirname, 'joker-noir-v2.ico'), 'public, max-age=86400')) return;
      }

      // ===== API =====
      if (pathname === '/api/ping' && req.method === 'GET') {
        sendJson(res, 200, { ok: true, version: '4.1.0', dataVersion, liveMedia: liveMediaState });
        return;
      }

      if (pathname === '/api/dashboard' && req.method === 'GET') {
        const d = parsedUrl.searchParams.get('date') || '';
        sendJson(res, 200, buildDashboardPayload(d));
        return;
      }

      if (pathname === '/api/calendar' && req.method === 'GET') {
        const ym = parsedUrl.searchParams.get('ym') || getOwlDateStr().slice(0, 7);
        const m = ym.match(/^(\d{4})-(\d{2})$/);
        const y = m ? Number(m[1]) : new Date().getFullYear();
        const mo = m ? Number(m[2]) : new Date().getMonth() + 1;
        const startStr = `${y}-${String(mo).padStart(2, '0')}-01`;
        const lastD = new Date(y, mo, 0).getDate();
        const endStr = `${y}-${String(mo).padStart(2, '0')}-${String(lastD).padStart(2, '0')}`;
        const plans = getPlansInRange(startStr, endStr);
        const sleeps = require('./db').db.prepare(`SELECT owl_date, duration_min, kind FROM sleep_logs WHERE owl_date >= ? AND owl_date <= ?`).all(startStr, endStr);
        const moods = require('./db').db.prepare(`SELECT owl_date, score FROM mood_logs WHERE owl_date >= ? AND owl_date <= ?`).all(startStr, endStr);
        sendJson(res, 200, { ok: true, ym: `${y}-${String(mo).padStart(2, '0')}`, plans, sleeps, moods });
        return;
      }

      if (pathname === '/api/radar' && req.method === 'GET') {
        const period = parsedUrl.searchParams.get('period') === 'month' ? 'month' : 'week';
        const d = parsedUrl.searchParams.get('date') || getOwlDateStr();
        sendJson(res, 200, getSphereRadarStats(d, period));
        return;
      }

      if (pathname === '/api/sleep/range' && req.method === 'GET') {
        const days = Math.min(90, Math.max(7, parseInt(parsedUrl.searchParams.get('days') || '7', 10) || 7));
        const d = parsedUrl.searchParams.get('date') || getOwlDateStr();
        sendJson(res, 200, getSleepStats(d, days));
        return;
      }

      if (pathname === '/api/media/search-poster' && req.method === 'GET') {
        const q = parsedUrl.searchParams.get('q') || '';
        const mt = parsedUrl.searchParams.get('type') || 'movie';
        const items = await searchMediaPosters(q, mt);
        sendJson(res, 200, { ok: true, items });
        return;
      }

      // Нативный пулл команд от Помощник.exe (управление плеером)
      if (pathname === '/api/desktop/commands' && req.method === 'GET') {
        const cmds = pendingDesktopCommands.splice(0, pendingDesktopCommands.length);
        sendJson(res, 200, { commands: cmds });
        return;
      }

      // Загрузка пользовательской 3D-модели (.vrm / .glb) с привязкой к персонажу
      if (pathname === '/api/models/upload' && req.method === 'POST') {
        const rawName = String(parsedUrl.searchParams.get('name') || 'custom.vrm');
        const safeName = path.basename(rawName).replace(/[^a-zA-Z0-9._-]/g, '_');
        if (!/\.(vrm|glb)$/i.test(safeName)) {
          sendJson(res, 400, { ok: false, error: 'Поддерживаются только файлы .vrm и .glb' });
          return;
        }
        const buf = await readBody(req, 60 * 1024 * 1024);
        fs.writeFileSync(path.join(MODELS_DIR, safeName), buf);
        const url = `/models/${encodeURIComponent(safeName)}?t=${Date.now()}`;
        const charParam = String(parsedUrl.searchParams.get('character') || '').toLowerCase();
        if (['shenhe', 'ayaka', 'hutao'].includes(charParam)) {
          setSetting(`vrm_url_${charParam}`, url);
          setSetting('active_character', charParam);
          setSetting('companion_id', charParam);
        }
        setSetting('companion_vrm_file', url);
        setSetting('vrm_model_url', url);
        setSetting('vrm_enabled', '1');
        bumpVersion();
        sendJson(res, 200, { ok: true, url, name: safeName, character: charParam || '' });
        return;
      }

      // Загрузка своих обоев (.jpg / .png / .webp)
      if (pathname === '/api/wallpapers/upload' && req.method === 'POST') {
        const rawName = String(parsedUrl.searchParams.get('name') || 'wall.jpg');
        const safeName = `wall_${Date.now()}_${path.basename(rawName).replace(/[^a-zA-Z0-9._-]/g, '_')}`;
        if (!/\.(jpg|jpeg|png|webp)$/i.test(safeName)) {
          sendJson(res, 400, { ok: false, error: 'Поддерживаются только JPG, PNG и WebP' });
          return;
        }
        const buf = await readBody(req, 20 * 1024 * 1024);
        fs.writeFileSync(path.join(WALLS_DIR, safeName), buf);
        const url = `/custom-walls/${encodeURIComponent(safeName)}`;
        setSetting('custom_wallpaper_url', url);
        setSetting('theme_mode', 'custom_wallpaper');
        bumpVersion();
        sendJson(res, 200, { ok: true, url, name: safeName });
        return;
      }

      // ===== POST JSON API =====
      if (req.method === 'POST') {
        const body = await readJsonBody(req);

        // Пульс от нативного C# трекера (активное окно + АФК + системный плеер Windows / Spotify)
        if (pathname === '/api/system/pulse') {
          let shouldBump = false;
          if (body.app_name || body.is_afk) {
            recordActivityPulse({
              app_name: body.app_name || '',
              window_title: body.window_title || '',
              is_afk: Boolean(body.is_afk),
              idle_sec: Number(body.idle_sec) || 0,
              duration_sec: Number(body.duration_sec) || 5,
            });
            if (Math.floor(Date.now() / 1000) % 30 < 6) shouldBump = true;
          }
          const mediaSource = getSetting('media_source', 'spotify') || 'spotify';
          const chosen = mediaSource === 'spotify'
            ? (body.spotify || (body.media?.is_spotify ? body.media : null))
            : (body.media || body.spotify || null);

          if (chosen && typeof chosen === 'object') {
            const m = chosen;
            const prevSig = `${liveMediaState.title}::${liveMediaState.artist}::${liveMediaState.status}`;
            const nextTitle = String(m.title || '').trim();
            const nextArtist = String(m.artist || '').trim();
            const nextStatus = String(m.status || 'Stopped');
            liveMediaState = {
              title: nextTitle,
              artist: nextArtist,
              app: String(m.app || '').trim(),
              is_spotify: Boolean(m.is_spotify),
              status: nextStatus,
              cover_data: m.cover_data !== undefined ? String(m.cover_data) : (nextTitle === liveMediaState.title ? liveMediaState.cover_data : ''),
              accent_hex: m.accent_hex || (nextTitle === liveMediaState.title ? liveMediaState.accent_hex : '#4c5633'),
              updatedAt: Date.now(),
            };
            if (`${nextTitle}::${nextArtist}::${nextStatus}` !== prevSig) shouldBump = true;
            // Записываем в «Трек месяца» только музыку (не стримы Kick/Twitch и не видео)
            const isStreamLike = /live stream|watch live|twitch|kick|youtube/i.test(nextTitle);
            if (liveMediaState.status === 'Playing' && liveMediaState.title && !isStreamLike) {
              recordMusicTrack(liveMediaState);
            }
          } else if (mediaSource === 'spotify' && liveMediaState.title && !liveMediaState.is_spotify) {
            liveMediaState = { title: '', artist: '', app: 'Spotify', is_spotify: false, status: 'Stopped', cover_data: '', accent_hex: '#4c5633', updatedAt: Date.now() };
            shouldBump = true;
          }
          if (shouldBump) bumpVersion();
          const cmds = pendingDesktopCommands.splice(0, pendingDesktopCommands.length);
          sendJson(res, 200, { ok: true, commands: cmds, spotify_only: mediaSource === 'spotify' });
          return;
        }

        if (pathname === '/api/media/control') {
          const action = String(body.action || '');
          if (['prev', 'playpause', 'next'].includes(action)) {
            pendingDesktopCommands.push({ type: 'media', action });
          }
          sendJson(res, 200, { ok: true });
          return;
        }

        // Свет 47.1
        if (pathname === '/api/blackout/sync') {
          const resSync = await syncKyivBlackoutSchedule(true);
          sendJson(res, 200, { ...resSync, blackout: getOwlDayBlackout(body.owl_date || getOwlDateStr()) });
          return;
        }
        if (pathname === '/api/blackout/toggle-slot') {
          toggleBlackoutHalfHour(body.owl_date || getOwlDateStr(), Number(body.slotIdx));
          bumpVersion();
          sendJson(res, 200, { ok: true, blackout: getOwlDayBlackout(body.owl_date || getOwlDateStr()) });
          return;
        }
        if (pathname === '/api/blackout/paste') {
          const out = parseAndApplyBlackoutText(body.date_str || getOwlDateStr(), body.text || '');
          sendJson(res, 200, { ...out, blackout: getOwlDayBlackout(body.owl_date || getOwlDateStr()) });
          return;
        }

        // Почасовые блоки рабочего дня
        if (pathname === '/api/timeblocks/add') {
          const item = addTimeBlock(body);
          bumpVersion();
          sendJson(res, 200, { ok: true, item });
          return;
        }
        if (pathname === '/api/timeblocks/update') {
          const item = updateTimeBlock(Number(body.id), body);
          bumpVersion();
          sendJson(res, 200, { ok: true, item });
          return;
        }
        if (pathname === '/api/timeblocks/delete') {
          deleteTimeBlock(Number(body.id));
          bumpVersion();
          sendJson(res, 200, { ok: true });
          return;
        }
        if (pathname === '/api/timeblocks/snap-light') {
          const out = snapTimeBlocksToLight(body.owl_date || getOwlDateStr());
          bumpVersion();
          sendJson(res, 200, { ok: true, ...out });
          return;
        }

        // Правила категорий программ/сайтов (1 клик)
        if (pathname === '/api/activity/rule') {
          const rule = upsertAppRule(body);
          bumpVersion();
          sendJson(res, 200, { ok: true, rule });
          return;
        }

        // Проекты (5 главных + шаги / кейсы / заказы)
        if (pathname === '/api/projects/add') {
          const item = addProject(body);
          bumpVersion();
          sendJson(res, 200, { ok: true, item });
          return;
        }
        if (pathname === '/api/projects/update') {
          const item = updateProject(Number(body.id), body);
          bumpVersion();
          sendJson(res, 200, { ok: true, item });
          return;
        }
        if (pathname === '/api/projects/items/add') {
          const item = addProjectItem(body);
          bumpVersion();
          sendJson(res, 200, { ok: true, item });
          return;
        }
        if (pathname === '/api/projects/items/toggle') {
          const item = toggleProjectItem(Number(body.id));
          bumpVersion();
          sendJson(res, 200, { ok: true, item });
          return;
        }
        if (pathname === '/api/projects/items/delete') {
          deleteProjectItem(Number(body.id));
          bumpVersion();
          sendJson(res, 200, { ok: true });
          return;
        }

        // Планы
        if (pathname === '/api/plans/add') {
          const item = addPlan(body);
          bumpVersion();
          sendJson(res, 200, { ok: true, item });
          return;
        }
        if (pathname === '/api/plans/toggle') {
          const item = togglePlanDone(Number(body.id));
          bumpVersion();
          sendJson(res, 200, { ok: true, item });
          return;
        }
        if (pathname === '/api/plans/delete') {
          deletePlan(Number(body.id));
          bumpVersion();
          sendJson(res, 200, { ok: true });
          return;
        }

        // Привычки
        if (pathname === '/api/habits/add') {
          const item = addHabit(body);
          bumpVersion();
          sendJson(res, 200, { ok: true, item });
          return;
        }
        if (pathname === '/api/habits/toggle') {
          const out = toggleHabit(Number(body.id), body.date_str || getOwlDateStr());
          bumpVersion();
          sendJson(res, 200, { ok: true, ...out });
          return;
        }
        if (pathname === '/api/habits/delete') {
          deleteHabit(Number(body.id));
          bumpVersion();
          sendJson(res, 200, { ok: true });
          return;
        }

        // Сон, настроение, спорт/хобби
        if (pathname === '/api/sleep/save') {
          const item = saveSleepLog(body);
          bumpVersion();
          sendJson(res, 200, { ok: true, item });
          return;
        }
        if (pathname === '/api/mood/save') {
          const item = saveMoodLog(body);
          bumpVersion();
          sendJson(res, 200, { ok: true, item });
          return;
        }
        if (pathname === '/api/spheres/add') {
          const item = addSphereLog(body);
          bumpVersion();
          sendJson(res, 200, { ok: true, item });
          return;
        }
        if (pathname === '/api/spheres/delete') {
          deleteSphereLog(Number(body.id));
          bumpVersion();
          sendJson(res, 200, { ok: true });
          return;
        }

        // Медиатека / Фильмография + Тирлист S-D
        if (pathname === '/api/media/add') {
          const item = addMediaItem(body);
          bumpVersion();
          sendJson(res, 200, { ok: true, item });
          return;
        }
        if (pathname === '/api/media/update') {
          const item = updateMediaItem(Number(body.id), body);
          bumpVersion();
          sendJson(res, 200, { ok: true, item });
          return;
        }
        if (pathname === '/api/media/delete') {
          deleteMediaItem(Number(body.id));
          bumpVersion();
          sendJson(res, 200, { ok: true });
          return;
        }

        // Чат с компаньоном
        if (pathname === '/api/chat/send') {
          const msg = await replyFromCompanion(String(body.text || '').trim());
          sendJson(res, 200, { ok: true, reply: msg, messages: getChatMessages(40) });
          return;
        }
        if (pathname === '/api/chat/clear') {
          clearChatMessages();
          bumpVersion();
          sendJson(res, 200, { ok: true });
          return;
        }

        // Настройки
        if (pathname === '/api/settings') {
          const allowed = [
            'owl_day_start_hour', 'work_start_hour', 'blackout_group', 'blackout_address',
            'companion_enabled', 'companion_id', 'companion_tone', 'companion_vrm_file',
            'vrm_enabled', 'vrm_model_url',
            'color_source', 'active_character', 'vrm_url_shenhe', 'vrm_url_ayaka', 'vrm_url_hutao',
            'theme_mode', 'wallpaper_skin_id', 'wallpaper_opacity', 'custom_accent_hex', 'custom_wallpaper_url', 'media_adaptive_tint', 'media_source',
            'sound_enabled', 'eco_fps_30',
            'weekly_goal_sport_min', 'weekly_goal_work_tasks', 'weekly_goal_work_hours',
            'weekly_goal_hobby_min', 'weekly_goal_music_days', 'gemini_api_key',
          ];
          for (const k of allowed) {
            if (body[k] !== undefined) setSetting(k, body[k]);
          }
          bumpVersion();
          sendJson(res, 200, { ok: true, settings: getAllSettings(false) });
          return;
        }

        sendJson(res, 404, { error: 'Маршрут не найден' });
        return;
      }

      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
    } catch (err) {
      console.error('[server error]', err.message);
      sendJson(res, 500, { error: err.message });
    }
  });

  server.listen(WEB_PORT, '127.0.0.1', () => {
    try { fs.writeFileSync(PID_FILE, String(process.pid), 'utf8'); } catch {}
    console.log(`HelpTool v4.0 запущен локально: http://127.0.0.1:${WEB_PORT}/ (Telegram и туннель отключены)`);
    startNativeWinTracker();
    syncKyivBlackoutSchedule(false).catch(() => {});
    setInterval(() => {
      syncKyivBlackoutSchedule(false).catch(() => {});
    }, 15 * 60 * 1000);
  });
}

// Защита от двойного запуска процесса
try {
  if (fs.existsSync(PID_FILE)) {
    const oldPid = parseInt(fs.readFileSync(PID_FILE, 'utf8').trim(), 10);
    if (oldPid && oldPid !== process.pid) {
      try { process.kill(oldPid, 0); process.kill(oldPid); } catch {}
    }
  }
} catch {}

startServer();
