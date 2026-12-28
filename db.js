const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');

const DB_PATH = path.join(__dirname, 'assistant.db');
const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL DEFAULT ''
  );

  -- Старые таблицы сохраняются без потерь
  CREATE TABLE IF NOT EXISTS habits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'check',
    unit TEXT NOT NULL DEFAULT '',
    target_value TEXT NOT NULL DEFAULT '',
    days_mask TEXT NOT NULL DEFAULT '1,2,3,4,5,6,7',
    is_active INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS habit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    habit_id INTEGER NOT NULL,
    date_str TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'done',
    value_text TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    UNIQUE(habit_id, date_str)
  );

  CREATE TABLE IF NOT EXISTS plans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    list_type TEXT NOT NULL DEFAULT 'dated',
    plan_date TEXT NOT NULL DEFAULT '',
    remind_time TEXT NOT NULL DEFAULT '',
    reminded INTEGER NOT NULL DEFAULT 0,
    is_done INTEGER NOT NULL DEFAULT 0,
    category TEXT NOT NULL DEFAULT '',
    is_priority INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS books (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    author TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'planned',
    note TEXT NOT NULL DEFAULT '',
    rating INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS frozen_days (
    date_str TEXT PRIMARY KEY,
    reason TEXT NOT NULL DEFAULT 'pause'
  );

  -- ================= НОВЫЕ ТАБЛИЦЫ v4.0 =================

  CREATE TABLE IF NOT EXISTS projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL DEFAULT '',
    icon TEXT NOT NULL DEFAULT '✦',
    color TEXT NOT NULL DEFAULT '#22c55e',
    status TEXT NOT NULL DEFAULT 'active', -- focus | active | backlog | done
    daily_target_min INTEGER NOT NULL DEFAULT 0,
    is_monetized INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS project_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL,
    kind TEXT NOT NULL DEFAULT 'task', -- task | idea | case | order
    title TEXT NOT NULL,
    stage TEXT NOT NULL DEFAULT 'todo', -- todo | doing | done
    amount_usd REAL NOT NULL DEFAULT 0,
    note TEXT NOT NULL DEFAULT '',
    is_done INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY(project_id) REFERENCES projects(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS time_blocks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owl_date TEXT NOT NULL,
    start_min INTEGER NOT NULL, -- минуты от начала дня совы (0..1440)
    end_min INTEGER NOT NULL,
    title TEXT NOT NULL,
    project_id INTEGER NOT NULL DEFAULT 0,
    scope TEXT NOT NULL DEFAULT 'work', -- work | personal
    color TEXT NOT NULL DEFAULT '#22c55e',
    is_done INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS blackout_schedules (
    date_str TEXT PRIMARY KEY,
    group_id TEXT NOT NULL DEFAULT '47.1',
    source TEXT NOT NULL DEFAULT 'yasno',
    status TEXT NOT NULL DEFAULT 'ScheduleApplies',
    updated_at TEXT NOT NULL DEFAULT '',
    slots_json TEXT NOT NULL DEFAULT '[]',
    manual_override INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS activity_segments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owl_date TEXT NOT NULL,
    start_ts INTEGER NOT NULL,
    end_ts INTEGER NOT NULL,
    duration_sec INTEGER NOT NULL DEFAULT 0,
    app_name TEXT NOT NULL DEFAULT '',
    window_title TEXT NOT NULL DEFAULT '',
    domain TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'other', -- work | video | social | gaming | other | afk
    project_id INTEGER NOT NULL DEFAULT 0,
    is_afk INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS app_rules (
    pattern TEXT PRIMARY KEY,
    display_name TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'other',
    project_id INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS sleep_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owl_date TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'main', -- main | nap
    bed_time TEXT NOT NULL DEFAULT '',
    wake_time TEXT NOT NULL DEFAULT '',
    duration_min INTEGER NOT NULL DEFAULT 0,
    quality INTEGER NOT NULL DEFAULT 0,
    is_auto INTEGER NOT NULL DEFAULT 0,
    confirmed INTEGER NOT NULL DEFAULT 1,
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS mood_logs (
    owl_date TEXT PRIMARY KEY,
    score INTEGER NOT NULL DEFAULT 7,
    tags TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS sphere_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owl_date TEXT NOT NULL,
    sphere TEXT NOT NULL DEFAULT 'sport', -- sport | hobby | games
    title TEXT NOT NULL DEFAULT '',
    minutes INTEGER NOT NULL DEFAULT 30,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS music_plays (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owl_date TEXT NOT NULL,
    month_key TEXT NOT NULL,
    title TEXT NOT NULL,
    artist TEXT NOT NULL DEFAULT '',
    cover_data TEXT NOT NULL DEFAULT '',
    accent_hex TEXT NOT NULL DEFAULT '',
    played_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS media_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    media_type TEXT NOT NULL DEFAULT 'movie', -- movie | series | anime | book
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL DEFAULT '',
    year TEXT NOT NULL DEFAULT '',
    poster_url TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'planned', -- planned | watching | done
    tier TEXT NOT NULL DEFAULT '', -- '' | S | A | B | C | D
    rating INTEGER NOT NULL DEFAULT 0,
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    role TEXT NOT NULL, -- user | assistant
    companion_id TEXT NOT NULL DEFAULT 'teto',
    content TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE INDEX IF NOT EXISTS idx_plans_date ON plans(list_type, plan_date, is_done);
  CREATE INDEX IF NOT EXISTS idx_activity_owl ON activity_segments(owl_date, start_ts);
  CREATE INDEX IF NOT EXISTS idx_timeblocks_owl ON time_blocks(owl_date, start_min);
  CREATE INDEX IF NOT EXISTS idx_sleep_owl ON sleep_logs(owl_date, kind);
  CREATE INDEX IF NOT EXISTS idx_sphere_owl ON sphere_logs(owl_date, sphere);
  CREATE INDEX IF NOT EXISTS idx_music_month ON music_plays(month_key, title, artist);
  CREATE INDEX IF NOT EXISTS idx_music_owl ON music_plays(owl_date);
  CREATE INDEX IF NOT EXISTS idx_media_type ON media_items(media_type, status, tier);
`);

// Мягкая миграция дополнительных колонок plans (scope, project_id, completed_at)
try {
  const planCols = db.prepare(`PRAGMA table_info(plans)`).all().map((c) => c.name);
  if (!planCols.includes('category')) db.exec(`ALTER TABLE plans ADD COLUMN category TEXT NOT NULL DEFAULT ''`);
  if (!planCols.includes('is_priority')) db.exec(`ALTER TABLE plans ADD COLUMN is_priority INTEGER NOT NULL DEFAULT 0`);
  if (!planCols.includes('scope')) db.exec(`ALTER TABLE plans ADD COLUMN scope TEXT NOT NULL DEFAULT 'personal'`);
  if (!planCols.includes('project_id')) db.exec(`ALTER TABLE plans ADD COLUMN project_id INTEGER NOT NULL DEFAULT 0`);
  if (!planCols.includes('completed_at')) db.exec(`ALTER TABLE plans ADD COLUMN completed_at TEXT NOT NULL DEFAULT ''`);
} catch (err) {
  console.error('[db migrate plans]', err.message);
}

const DEFAULT_SETTINGS = {
  owl_day_start_hour: '6',        // Сутки совы: 06:00 → 06:00 следующего дня
  work_start_hour: '16',          // Обычный старт смены: 16:00–17:00
  blackout_city: 'kyiv',
  blackout_group: '1.1',
  blackout_address: 'Київ',
  companion_enabled: '1',
  companion_id: 'shenhe',         // shenhe | ayaka | hutao | custom_vrm
  companion_tone: 'playful',      // playful | calm
  companion_vrm_file: '',
  theme_mode: 'adaptive',         // adaptive (цвет от трека) | wallpaper (25 прошлых тем) | custom_wallpaper
  wallpaper_skin_id: 'rize-purple-mist',
  wallpaper_opacity: '0.32',
  custom_accent_hex: '#4c5633',
  custom_wallpaper_url: '',
  media_adaptive_tint: '1',
  media_source: 'spotify',
  color_source: 'character',
  active_character: 'shenhe',
  vrm_url_shenhe: '',
  vrm_url_ayaka: '',
  vrm_url_hutao: '',
  vrm_enabled: '1',
  vrm_model_url: '/vrm/AvatarSample_A.vrm',
  sound_enabled: '1',
  eco_fps_30: '1',
  telegram_enabled: '0',          // Отключено по умолчанию ради лёгкости ноута
  weekly_goal_sport_min: '210',
  weekly_goal_work_tasks: '25',
  weekly_goal_work_hours: '28',
  weekly_goal_hobby_min: '120',
  weekly_goal_music_days: '7',
  gemini_api_key: '',
  bot_token: '',
};

const initSettingStmt = db.prepare(`INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)`);
for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
  initSettingStmt.run(k, v);
}

// Защита чувствительных настроек через Windows DPAPI
const SENSITIVE_KEYS = new Set(['bot_token', 'gemini_api_key']);
const DPAPI_EXE = path.join(__dirname, 'bin', 'dpapi.exe');
const decryptedCache = new Map();

function encryptSecret(plain) {
  const str = String(plain ?? '');
  if (!str) return '';
  if (str.startsWith('dpapi:')) return str;
  if (!fs.existsSync(DPAPI_EXE)) return str;
  try {
    const b64 = Buffer.from(str, 'utf8').toString('base64');
    const out = execFileSync(DPAPI_EXE, ['encrypt'], { input: b64, encoding: 'utf8', windowsHide: true }).trim();
    if (out.startsWith('dpapi:')) {
      decryptedCache.set(out, str);
      return out;
    }
  } catch (err) {
    console.error('[dpapi encrypt]', err.message);
  }
  return str;
}

function decryptSecret(stored) {
  const str = String(stored ?? '');
  if (!str) return '';
  if (!str.startsWith('dpapi:')) return str;
  if (decryptedCache.has(str)) return decryptedCache.get(str);
  if (!fs.existsSync(DPAPI_EXE)) return '';
  try {
    const outB64 = execFileSync(DPAPI_EXE, ['decrypt'], { input: str, encoding: 'utf8', windowsHide: true }).trim();
    const plain = outB64 ? Buffer.from(outB64, 'base64').toString('utf8') : '';
    decryptedCache.set(str, plain);
    return plain;
  } catch {
    return '';
  }
}

const getSettingStmt = db.prepare(`SELECT value FROM settings WHERE key = ?`);
const setSettingStmt = db.prepare(`
  INSERT INTO settings (key, value) VALUES (?, ?)
  ON CONFLICT(key) DO UPDATE SET value = excluded.value
`);

function getSetting(key, fallback = '') {
  const row = getSettingStmt.get(key);
  const val = row ? row.value : fallback;
  return SENSITIVE_KEYS.has(key) ? decryptSecret(val) : val;
}

function setSetting(key, value) {
  let stored = String(value ?? '');
  if (SENSITIVE_KEYS.has(key) && stored) stored = encryptSecret(stored);
  setSettingStmt.run(key, stored);
}

function getAllSettings(includeSecrets = false) {
  const rows = db.prepare(`SELECT key, value FROM settings`).all();
  const out = { ...DEFAULT_SETTINGS };
  for (const r of rows) {
    if (SENSITIVE_KEYS.has(r.key)) {
      if (includeSecrets) out[r.key] = decryptSecret(r.value);
      else out[`has_${r.key}`] = Boolean(decryptSecret(r.value));
    } else {
      out[r.key] = r.value;
    }
  }
  if (!includeSecrets) {
    delete out.gemini_api_key;
    delete out.bot_token;
  }
  return out;
}

// ================= ДАТЫ И СУТКИ СОВЫ =================

function toDateStr(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function toTimeStr(d = new Date()) {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function addDaysStr(dateStr, delta) {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  const dt = new Date(y, m - 1, d + delta);
  return toDateStr(dt);
}

function getIsoDayOfWeek(dateStrOrDate = new Date()) {
  let dt;
  if (typeof dateStrOrDate === 'string') {
    const [y, m, d] = dateStrOrDate.split('-').map(Number);
    dt = new Date(y, m - 1, d);
  } else {
    dt = dateStrOrDate;
  }
  const day = dt.getDay();
  return day === 0 ? 7 : day;
}

function getOwlStartHour() {
  const h = parseInt(getSetting('owl_day_start_hour', '6'), 10);
  return Number.isNaN(h) ? 6 : Math.max(0, Math.min(12, h));
}

// Если сейчас 01:30 ночи и граница суток совы = 06:00, это всё ещё вчерашний рабочий день совы
function getOwlDateStr(d = new Date()) {
  const startH = getOwlStartHour();
  if (d.getHours() < startH) {
    const prev = new Date(d.getTime());
    prev.setDate(prev.getDate() - 1);
    return toDateStr(prev);
  }
  return toDateStr(d);
}

// Минуты от начала дня совы (0..1439)
function getOwlMinuteOfDay(d = new Date()) {
  const startMin = getOwlStartHour() * 60;
  const rawMin = d.getHours() * 60 + d.getMinutes();
  return (rawMin - startMin + 1440) % 1440;
}

function owlMinToClockStr(owlMin) {
  const total = ((Math.round(owlMin) + getOwlStartHour() * 60) % 1440 + 1440) % 1440;
  const hh = Math.floor(total / 60);
  const mm = total % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function clockStrToOwlMin(clockStr) {
  const m = String(clockStr || '').trim().match(/^(\d{1,2})[:.](\d{2})$/);
  if (!m) return 0;
  const raw = (parseInt(m[1], 10) % 24) * 60 + (parseInt(m[2], 10) % 60);
  return (raw - getOwlStartHour() * 60 + 1440) % 1440;
}

// ================= ПРЕДЗАПОЛНЕНИЕ 5 ПРОЕКТОВ И ПРАВИЛ ПРИЛОЖЕНИЙ =================

function seedInitialV4Data() {
  const projCount = db.prepare(`SELECT COUNT(*) AS n FROM projects`).get().n;
  if (projCount === 0) {
    const insP = db.prepare(`
      INSERT INTO projects (slug, title, subtitle, icon, color, status, daily_target_min, is_monetized, sort_order, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const p1 = insP.run(
      'video-scripts',
      'Видео и сценарии',
      'Главный фокус: 4–5 часов в день со старта в 16:00–17:00',
      '🎬',
      '#22c55e',
      'focus',
      270,
      0,
      1,
      'Основная работа на каждый день: концепции, сценарии, монтаж и публикация.'
    ).lastInsertRowid;

    const p2 = insP.run(
      'news-platform',
      'Новостная платформа',
      'Персональная лента новостей под выбранную специализацию человека',
      '📰',
      '#38bdf8',
      'active',
      60,
      0,
      2,
      'Платформа, где пользователь выбирает профессию/интересы и получает чистую сводку без мусора и случайных поисков.'
    ).lastInsertRowid;

    insP.run(
      'hoi4-mod',
      'Мод Hearts of Iron IV',
      'Масштабный мод для HOI4 (в очереди)',
      '🎖',
      '#f59e0b',
      'backlog',
      0,
      0,
      3,
      'Глобальные механики, фокусы, карта и события для Hearts of Iron IV.'
    );

    insP.run(
      'minecraft-mod',
      'Мод Minecraft',
      'Масштабный мод для Minecraft (в очереди)',
      '⛏',
      '#10b981',
      'backlog',
      0,
      0,
      4,
      'Крупный контент-мод для Minecraft: дизайн систем, механики, текстуры.'
    );

    const p5 = insP.run(
      'design-money',
      'Дизайн → Монетизация',
      'Упаковка портфолио, прайс и выход на стабильные заказы',
      '🎨',
      '#ec4899',
      'active',
      60,
      1,
      5,
      'Превращаем дизайн для себя в реальный доход: лучшие работы в кейсы → оформление профиля/площадок → первые коммерческие заказы.'
    ).lastInsertRowid;

    // Стартовые практичные шаги для Дизайна и Видео
    const insItem = db.prepare(`
      INSERT INTO project_items (project_id, kind, title, stage, amount_usd, note)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insItem.run(p1, 'task', 'Сценарий текущего ролика (черновик + структура)', 'doing', 0, '4–5 часов в светлое окно');
    insItem.run(p2, 'idea', 'Список первых 10 специализаций и источников новостей', 'todo', 0, '');
    insItem.run(p5, 'case', 'Собрать 3 сильные работы для портфолио (Behance / Telegram)', 'doing', 0, 'Упаковать с до/после и задачей');
    insItem.run(p5, 'task', 'Составить короткий прайс-лист на 3 понятные услуги (превью / UI / оформление)', 'todo', 0, '');
  }

  // Миграция старых книг из `books` в `media_items` (один раз)
  if (getSetting('migrated_v4_books_to_media', '0') !== '1') {
    try {
      const oldBooks = db.prepare(`SELECT * FROM books ORDER BY id ASC`).all();
      const insM = db.prepare(`
        INSERT INTO media_items (media_type, title, subtitle, status, rating, note)
        VALUES ('book', ?, ?, ?, ?, ?)
      `);
      for (const b of oldBooks) {
        const st = b.status === 'reading' ? 'watching' : b.status === 'done' ? 'done' : 'planned';
        insM.run(b.title, b.author || '', st, b.rating || 0, b.note || '');
      }
      setSetting('migrated_v4_books_to_media', '1');
    } catch {}
  }

  // Преднастроенные умные правила приложений/сайтов
  const ruleCnt = db.prepare(`SELECT COUNT(*) AS n FROM app_rules`).get().n;
  if (ruleCnt === 0) {
    const projs = db.prepare(`SELECT id, slug FROM projects`).all();
    const bySlug = Object.fromEntries(projs.map((p) => [p.slug, p.id]));
    const defaults = [
      ['premiere', 'Premiere Pro', 'work', bySlug['video-scripts'] || 0],
      ['resolve', 'DaVinci Resolve', 'work', bySlug['video-scripts'] || 0],
      ['afterfx', 'After Effects', 'work', bySlug['video-scripts'] || 0],
      ['capcut', 'CapCut', 'work', bySlug['video-scripts'] || 0],
      ['vegas', 'VEGAS Pro', 'work', bySlug['video-scripts'] || 0],
      ['obsidian', 'Obsidian', 'work', bySlug['video-scripts'] || 0],
      ['notion', 'Notion', 'work', bySlug['video-scripts'] || 0],
      ['docs.google', 'Google Docs', 'work', bySlug['video-scripts'] || 0],
      ['figma', 'Figma', 'work', bySlug['design-money'] || 0],
      ['photoshop', 'Photoshop', 'work', bySlug['design-money'] || 0],
      ['illustrator', 'Illustrator', 'work', bySlug['design-money'] || 0],
      ['blender', 'Blender', 'work', bySlug['design-money'] || 0],
      ['claude', 'Claude', 'work', bySlug['video-scripts'] || 0],
      ['chatgpt', 'ChatGPT', 'work', bySlug['video-scripts'] || 0],
      ['gemini', 'Gemini', 'work', bySlug['video-scripts'] || 0],
      ['antigravity', 'Antigravity', 'work', bySlug['news-platform'] || 0],
      ['code', 'VS Code', 'work', bySlug['news-platform'] || 0],
      ['cursor', 'Cursor', 'work', bySlug['news-platform'] || 0],
      ['idea64', 'IntelliJ IDEA', 'work', bySlug['minecraft-mod'] || 0],
      ['github', 'GitHub', 'work', bySlug['news-platform'] || 0],
      ['telegram', 'Telegram', 'social', 0],
      ['discord', 'Discord', 'social', 0],
      ['viber', 'Viber', 'social', 0],
      ['whatsapp', 'WhatsApp', 'social', 0],
      ['youtube', 'YouTube', 'video', 0],
      ['tiktok', 'TikTok', 'video', 0],
      ['twitch', 'Twitch', 'video', 0],
      ['netflix', 'Netflix', 'video', 0],
      ['kinopoisk', 'Кинопоиск', 'video', 0],
      ['rezka', 'HDRezka', 'video', 0],
      ['hoi4', 'Hearts of Iron IV', 'gaming', bySlug['hoi4-mod'] || 0],
      ['javaw', 'Minecraft', 'gaming', bySlug['minecraft-mod'] || 0],
      ['minecraft', 'Minecraft', 'gaming', bySlug['minecraft-mod'] || 0],
      ['steam', 'Steam', 'gaming', 0],
      ['cs2', 'CS2', 'gaming', 0],
      ['dota2', 'Dota 2', 'gaming', 0],
      ['spotify', 'Spotify', 'other', 0],
    ];
    const insR = db.prepare(`INSERT OR IGNORE INTO app_rules (pattern, display_name, category, project_id) VALUES (?, ?, ?, ?)`);
    for (const [pat, disp, cat, pid] of defaults) {
      insR.run(pat, disp, cat, pid);
    }
  }
}

seedInitialV4Data();

// ================= АКТИВНОСТЬ ПК И АВТО-ОПРЕДЕЛЕНИЕ СНА =================

let appRulesCache = null;

function getAppRules() {
  if (!appRulesCache) {
    appRulesCache = db.prepare(`SELECT * FROM app_rules ORDER BY length(pattern) DESC`).all();
  }
  return appRulesCache;
}

function upsertAppRule({ pattern, display_name = '', category = 'other', project_id = 0 }) {
  const cleanPat = String(pattern || '').trim().toLowerCase();
  if (!cleanPat) return null;
  const cat = ['work', 'video', 'social', 'gaming', 'other'].includes(category) ? category : 'other';
  db.prepare(`
    INSERT INTO app_rules (pattern, display_name, category, project_id)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(pattern) DO UPDATE SET
      display_name = CASE WHEN excluded.display_name != '' THEN excluded.display_name ELSE app_rules.display_name END,
      category = excluded.category,
      project_id = excluded.project_id
  `).run(cleanPat, String(display_name || cleanPat).trim(), cat, Number(project_id) || 0);
  appRulesCache = null;

  // Заодно обновим сегодняшние сегменты для этого приложения/домена, чтобы эффект был виден мгновенно!
  const todayOwl = getOwlDateStr();
  db.prepare(`
    UPDATE activity_segments
    SET category = ?, project_id = ?
    WHERE owl_date = ? AND is_afk = 0 AND (lower(app_name) LIKE ? OR lower(domain) LIKE ? OR lower(window_title) LIKE ?)
  `).run(cat, Number(project_id) || 0, todayOwl, `%${cleanPat}%`, `%${cleanPat}%`, `%${cleanPat}%`);

  return { pattern: cleanPat, display_name, category: cat, project_id: Number(project_id) || 0 };
}

function extractSiteFromWindowTitle(appName, windowTitle) {
  const lowApp = String(appName || '').toLowerCase();
  const isBrowser = /chrome|msedge|firefox|opera|brave|vivaldi|yandex|zen|arc/.test(lowApp);
  const title = String(windowTitle || '');
  const lowTitle = title.toLowerCase();

  if (isBrowser) {
    const knownSites = [
      ['youtube', 'youtube.com'],
      ['tiktok', 'tiktok.com'],
      ['twitch', 'twitch.tv'],
      ['claude', 'claude.ai'],
      ['chatgpt', 'chatgpt.com'],
      ['gemini', 'gemini.google.com'],
      ['figma', 'figma.com'],
      ['github', 'github.com'],
      ['google docs', 'docs.google.com'],
      ['google документы', 'docs.google.com'],
      ['notion', 'notion.so'],
      ['netflix', 'netflix.com'],
      ['telegram', 'web.telegram.org'],
      ['discord', 'discord.com'],
      ['spotify', 'open.spotify.com'],
      ['behance', 'behance.net'],
      ['dribbble', 'dribbble.com'],
      ['pinterest', 'pinterest.com'],
      ['reddit', 'reddit.com'],
      ['wikipedia', 'wikipedia.org'],
      ['википедия', 'wikipedia.org'],
      ['hdrezka', 'hdrezka.ag'],
      ['google', 'google.com'],
    ];
    for (const [needle, dom] of knownSites) {
      if (lowTitle.includes(needle)) return dom;
    }
    // Попробуем вытащить явный домен вида site.com из заголовка
    const domMatch = title.match(/\b([a-z0-9-]+\.(?:com|ua|org|net|io|ai|tv|gg|me|app|dev))\b/i);
    if (domMatch) return domMatch[1].toLowerCase();
  }
  return '';
}

function classifyActivity(appName, windowTitle, isAfk) {
  if (isAfk) {
    return { displayName: 'АФК', domain: '', category: 'afk', project_id: 0 };
  }
  const cleanApp = String(appName || '').replace(/\.exe$/i, '').trim() || 'Система';
  const domain = extractSiteFromWindowTitle(cleanApp, windowTitle);
  const haystack = `${cleanApp} ${domain} ${windowTitle || ''}`.toLowerCase();

  for (const r of getAppRules()) {
    if (haystack.includes(r.pattern)) {
      return {
        displayName: domain || r.display_name || cleanApp,
        domain,
        category: r.category,
        project_id: r.project_id || 0,
      };
    }
  }
  return {
    displayName: domain || cleanApp,
    domain,
    category: 'other',
    project_id: 0,
  };
}

let lastActivityTs = 0;

function recordActivityPulse({ app_name = '', window_title = '', is_afk = false, idle_sec = 0, duration_sec = 5 }) {
  const now = new Date();
  const nowSec = Math.floor(now.getTime() / 1000);
  const owlDate = getOwlDateStr(now);
  const dur = Math.max(1, Math.min(60, Math.round(Number(duration_sec) || 5)));

  // Полуавтоматическая оценка сна: если ПК спал/простаивал >= 3.5 часа (12600 сек) между прошлым активным пульсом и текущим пробуждением
  if (!is_afk && lastActivityTs > 0) {
    const gapSec = nowSec - lastActivityTs;
    if (gapSec >= 12600 && gapSec <= 57600) {
      const existingSleep = db.prepare(`SELECT id FROM sleep_logs WHERE owl_date = ? AND kind = 'main' LIMIT 1`).get(owlDate);
      if (!existingSleep) {
        const bedDt = new Date(lastActivityTs * 1000);
        const wakeDt = now;
        const durMin = Math.round(gapSec / 60);
        db.prepare(`
          INSERT INTO sleep_logs (owl_date, kind, bed_time, wake_time, duration_min, is_auto, confirmed, note)
          VALUES (?, 'main', ?, ?, ?, 1, 0, 'Определено по перерыву активности ПК')
        `).run(owlDate, toTimeStr(bedDt), toTimeStr(wakeDt), durMin);
      }
    }
  }
  if (!is_afk) lastActivityTs = nowSec;

  // Игнорируем сам Помощник в топе приложений, но считаем его как активное время в категории other/work
  const cls = classifyActivity(app_name, window_title, Boolean(is_afk));
  const lastSeg = db
    .prepare(`SELECT * FROM activity_segments WHERE owl_date = ? ORDER BY id DESC LIMIT 1`)
    .get(owlDate);

  const sameKey =
    lastSeg &&
    lastSeg.is_afk === (is_afk ? 1 : 0) &&
    lastSeg.app_name === cls.displayName &&
    lastSeg.category === cls.category &&
    nowSec - lastSeg.end_ts <= 35;

  if (sameKey) {
    const newEnd = nowSec;
    const newDur = Math.max(lastSeg.duration_sec + dur, newEnd - lastSeg.start_ts);
    db.prepare(`UPDATE activity_segments SET end_ts = ?, duration_sec = ?, window_title = ? WHERE id = ?`).run(
      newEnd,
      newDur,
      String(window_title || '').slice(0, 180),
      lastSeg.id
    );
  } else {
    db.prepare(`
      INSERT INTO activity_segments (owl_date, start_ts, end_ts, duration_sec, app_name, window_title, domain, category, project_id, is_afk)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      owlDate,
      nowSec - dur,
      nowSec,
      dur,
      cls.displayName,
      String(window_title || '').slice(0, 180),
      cls.domain,
      cls.category,
      cls.project_id,
      is_afk ? 1 : 0
    );
  }
  return cls;
}

function getActivitySummaryForDate(owlDate = getOwlDateStr()) {
  const segs = db
    .prepare(`SELECT * FROM activity_segments WHERE owl_date = ? ORDER BY start_ts ASC`)
    .all(owlDate);

  let activeSec = 0;
  let afkSec = 0;
  const byCategory = { work: 0, video: 0, social: 0, gaming: 0, other: 0 };
  const byApp = new Map();
  const byProject = {};

  // 96 слотов по 15 минут для цветной ленты дня совы (24ч)
  const timelineSlots = new Array(96).fill(null);
  const startHour = getOwlStartHour();

  for (const s of segs) {
    const dur = Number(s.duration_sec) || 0;
    if (s.is_afk) {
      afkSec += dur;
    } else {
      activeSec += dur;
      const cat = byCategory[s.category] !== undefined ? s.category : 'other';
      byCategory[cat] += dur;
      if (s.project_id) {
        byProject[s.project_id] = (byProject[s.project_id] || 0) + dur;
      }
      const key = s.app_name || 'Другое';
      const prev = byApp.get(key) || { app_name: key, category: cat, project_id: s.project_id || 0, duration_sec: 0, domain: s.domain || '' };
      prev.duration_sec += dur;
      prev.category = cat;
      if (s.project_id) prev.project_id = s.project_id;
      byApp.set(key, prev);
    }

    // Размечаем 15-минутные ячейки таймлайна
    const midDt = new Date(((s.start_ts + s.end_ts) / 2) * 1000);
    const rawMin = midDt.getHours() * 60 + midDt.getMinutes();
    const owlMin = (rawMin - startHour * 60 + 1440) % 1440;
    const slotIdx = Math.min(95, Math.max(0, Math.floor(owlMin / 15)));
    if (!timelineSlots[slotIdx] || (!s.is_afk && timelineSlots[slotIdx] === 'afk')) {
      timelineSlots[slotIdx] = s.is_afk ? 'afk' : s.category;
    }
  }

  // Вчерашнее время за ПК для дельты ("+23 мин к вчера")
  const prevDate = addDaysStr(owlDate, -1);
  const prevRow = db
    .prepare(`SELECT COALESCE(SUM(duration_sec), 0) AS tot FROM activity_segments WHERE owl_date = ?`)
    .get(prevDate);
  const totalSec = activeSec + afkSec;
  const deltaMinVsYesterday = Math.round((totalSec - (prevRow?.tot || 0)) / 60);

  const topApps = Array.from(byApp.values())
    .filter((a) => a.app_name && a.app_name.toLowerCase() !== 'помощник')
    .sort((a, b) => b.duration_sec - a.duration_sec)
    .slice(0, 12);

  // 7-дневная гистограмма за неделю
  const weekDays = [];
  const DAY_SHORT = { 1: 'Пн', 2: 'Вт', 3: 'Ср', 4: 'Чт', 5: 'Пт', 6: 'Сб', 7: 'Вс' };
  for (let i = 6; i >= 0; i--) {
    const dStr = addDaysStr(owlDate, -i);
    const rows = db
      .prepare(`SELECT category, is_afk, COALESCE(SUM(duration_sec), 0) AS sec FROM activity_segments WHERE owl_date = ? GROUP BY category, is_afk`)
      .all(dStr);
    const cats = { work: 0, video: 0, social: 0, gaming: 0, other: 0 };
    let tot = 0;
    for (const r of rows) {
      if (r.is_afk) continue;
      const c = cats[r.category] !== undefined ? r.category : 'other';
      cats[c] += Number(r.sec) || 0;
      tot += Number(r.sec) || 0;
    }
    weekDays.push({
      date: dStr,
      label: DAY_SHORT[getIsoDayOfWeek(dStr)] || '',
      totalSec: tot,
      ...cats,
    });
  }

  return {
    owlDate,
    totalSec,
    activeSec,
    afkSec,
    deltaMinVsYesterday,
    byCategory,
    byProject,
    topApps,
    timelineSlots,
    weekDays,
  };
}

// ================= ГРАФИКИ ОТКЛЮЧЕНИЙ СВЕТА (КИЕВ 47.1 + СШИВКА СУТОК СОВЫ) =================

function saveBlackoutSchedule({ date_str, group_id = '47.1', source = 'yasno', status = 'ScheduleApplies', updated_at = '', slots = [], manual_override = 0 }) {
  if (!date_str) return null;
  // Не перезаписываем ручную правку автозагрузкой, если только сам пользователь не нажал сброс
  const existing = db.prepare(`SELECT manual_override FROM blackout_schedules WHERE date_str = ?`).get(date_str);
  if (existing && existing.manual_override === 1 && !manual_override) {
    return getBlackoutForCalendarDate(date_str);
  }
  db.prepare(`
    INSERT INTO blackout_schedules (date_str, group_id, source, status, updated_at, slots_json, manual_override)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(date_str) DO UPDATE SET
      group_id = excluded.group_id,
      source = excluded.source,
      status = excluded.status,
      updated_at = excluded.updated_at,
      slots_json = excluded.slots_json,
      manual_override = excluded.manual_override
  `).run(date_str, group_id, source, status, updated_at || new Date().toISOString(), JSON.stringify(slots), manual_override ? 1 : 0);
  return getBlackoutForCalendarDate(date_str);
}

function getBlackoutForCalendarDate(dateStr) {
  const row = db.prepare(`SELECT * FROM blackout_schedules WHERE date_str = ?`).get(dateStr);
  if (!row) return null;
  let slots = [];
  try { slots = JSON.parse(row.slots_json || '[]'); } catch {}
  return { ...row, slots };
}

// Сшивает 48 получасовых ячеек (по 30 мин) для дня совы (например, 06:00 сегодня → 06:00 завтра!)
function getOwlDayBlackout(owlDate = getOwlDateStr()) {
  const startHour = getOwlStartHour();
  const nextDate = addDaysStr(owlDate, 1);
  const d1 = getBlackoutForCalendarDate(owlDate);
  const d2 = getBlackoutForCalendarDate(nextDate);

  // Преобразуем слоты календарного дня в 48 получасовых ячеек ('light' | 'off' | 'maybe' | 'unknown')
  const to48 = (rec) => {
    const arr = new Array(48).fill(rec ? 'light' : 'unknown');
    if (!rec || !Array.isArray(rec.slots)) return arr;
    for (const s of rec.slots) {
      const a = Math.max(0, Math.floor((Number(s.start) || 0) / 30));
      const b = Math.min(48, Math.ceil((Number(s.end) || 0) / 30));
      const st = s.type === 'Definite' || s.type === 'off' ? 'off' : s.type === 'Possible' || s.type === 'maybe' ? 'maybe' : 'light';
      for (let i = a; i < b; i++) arr[i] = st;
    }
    return arr;
  };

  const c1 = to48(d1);
  const c2 = to48(d2);
  const splitIdx = startHour * 2;
  // День совы: [splitIdx..47] от owlDate + [0..splitIdx-1] от nextDate
  const halfHours = [...c1.slice(splitIdx), ...c2.slice(0, splitIdx)];

  // Вычисляем ближайшие «светлые окна» (длительностью >= 60 мин) для удобного форсинга работы!
  const lightWindows = [];
  let runStart = -1;
  for (let i = 0; i <= 48; i++) {
    const isLight = i < 48 && halfHours[i] === 'light';
    if (isLight && runStart === -1) runStart = i;
    if (!isLight && runStart !== -1) {
      const durMin = (i - runStart) * 30;
      if (durMin >= 60) {
        lightWindows.push({
          startMin: runStart * 30,
          endMin: i * 30,
          startClock: owlMinToClockStr(runStart * 30),
          endClock: owlMinToClockStr(i * 30),
          durationMin: durMin,
        });
      }
      runStart = -1;
    }
  }

  // Сколько света осталось прямо сейчас / статус в текущую минуту
  const nowOwl = getOwlDateStr();
  let currentStatus = 'unknown';
  let nextChangeLabel = '';
  if (owlDate === nowOwl) {
    const curSlot = Math.min(47, Math.floor(getOwlMinuteOfDay() / 30));
    currentStatus = halfHours[curSlot];
    for (let j = curSlot + 1; j < 48; j++) {
      if (halfHours[j] !== currentStatus && halfHours[j] !== 'unknown') {
        const diffMin = j * 30 - getOwlMinuteOfDay();
        const verb = halfHours[j] === 'off' ? 'Отключение' : 'Свет вернётся';
        const hh = Math.floor(diffMin / 60);
        const mm = diffMin % 60;
        const leftTxt = hh > 0 ? `${hh} ч ${mm} мин` : `${mm} мин`;
        nextChangeLabel = `${verb} в ${owlMinToClockStr(j * 30)} (через ${leftTxt})`;
        break;
      }
    }
  }

  return {
    owlDate,
    group: getSetting('blackout_group', '1.1'),
    address: getSetting('blackout_address', 'Київ'),
    source: d1?.source || d2?.source || 'none',
    updatedAt: d1?.updated_at || d2?.updated_at || '',
    hasSchedule: Boolean(d1 || d2),
    currentStatus,
    nextChangeLabel,
    halfHours, // 48 ячеек по 30 мин, индекс 0 = owl_day_start_hour:00
    lightWindows,
    rawToday: d1,
    rawTomorrow: d2,
  };
}

function toggleBlackoutHalfHour(owlDate, halfHourIdx) {
  const startHour = getOwlStartHour();
  const splitIdx = startHour * 2;
  const idx = Math.max(0, Math.min(47, Number(halfHourIdx) || 0));
  const isNextDay = idx >= 48 - splitIdx;
  const targetDate = isNextDay ? addDaysStr(owlDate, 1) : owlDate;
  const calSlotIdx = isNextDay ? idx - (48 - splitIdx) : idx + splitIdx;

  const rec = getBlackoutForCalendarDate(targetDate);
  const arr = new Array(48).fill('light');
  if (rec && Array.isArray(rec.slots)) {
    for (const s of rec.slots) {
      const a = Math.max(0, Math.floor((Number(s.start) || 0) / 30));
      const b = Math.min(48, Math.ceil((Number(s.end) || 0) / 30));
      const st = s.type === 'Definite' || s.type === 'off' ? 'off' : 'light';
      for (let i = a; i < b; i++) arr[i] = st;
    }
  }
  arr[calSlotIdx] = arr[calSlotIdx] === 'off' ? 'light' : 'off';

  // Сворачиваем обратно в интервалы
  const slots = [];
  let curType = arr[0];
  let curStart = 0;
  for (let i = 1; i <= 48; i++) {
    if (i === 48 || arr[i] !== curType) {
      slots.push({ start: curStart * 30, end: i * 30, type: curType === 'off' ? 'Definite' : 'NotPlanned' });
      curType = arr[i];
      curStart = i;
    }
  }
  return saveBlackoutSchedule({
    date_str: targetDate,
    group_id: getSetting('blackout_group', '47.1'),
    source: 'manual',
    status: 'ManualOverride',
    updated_at: new Date().toISOString(),
    slots,
    manual_override: 1,
  });
}

// ================= ПОЧАСОВЫЕ БЛОКИ РАБОЧЕГО ГРАФИКА (TIME-BLOCKING) =================

function getTimeBlocksForDate(owlDate = getOwlDateStr()) {
  return db
    .prepare(`SELECT * FROM time_blocks WHERE owl_date = ? ORDER BY start_min ASC, id ASC`)
    .all(owlDate)
    .map((b) => ({
      ...b,
      start_clock: owlMinToClockStr(b.start_min),
      end_clock: owlMinToClockStr(b.end_min),
    }));
}

function addTimeBlock({ owl_date = getOwlDateStr(), start_clock = '16:00', end_clock = '20:30', title = '', project_id = 0, scope = 'work', color = '#22c55e' }) {
  const sMin = clockStrToOwlMin(start_clock);
  let eMin = clockStrToOwlMin(end_clock);
  if (eMin <= sMin) eMin = Math.min(1440, sMin + 60);
  const cleanTitle = String(title || '').trim() || 'Рабочий блок';
  const info = db
    .prepare(`INSERT INTO time_blocks (owl_date, start_min, end_min, title, project_id, scope, color) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(owl_date, sMin, eMin, cleanTitle, Number(project_id) || 0, scope === 'personal' ? 'personal' : 'work', String(color || '#22c55e'));
  return db.prepare(`SELECT * FROM time_blocks WHERE id = ?`).get(info.lastInsertRowid);
}

function updateTimeBlock(id, fields = {}) {
  const cur = db.prepare(`SELECT * FROM time_blocks WHERE id = ?`).get(id);
  if (!cur) return null;
  const start_min = fields.start_clock !== undefined ? clockStrToOwlMin(fields.start_clock) : (fields.start_min !== undefined ? Number(fields.start_min) : cur.start_min);
  let end_min = fields.end_clock !== undefined ? clockStrToOwlMin(fields.end_clock) : (fields.end_min !== undefined ? Number(fields.end_min) : cur.end_min);
  if (end_min <= start_min) end_min = Math.min(1440, start_min + 60);
  const title = fields.title !== undefined ? String(fields.title).trim() || cur.title : cur.title;
  const is_done = fields.is_done !== undefined ? (fields.is_done ? 1 : 0) : cur.is_done;
  const project_id = fields.project_id !== undefined ? Number(fields.project_id) || 0 : cur.project_id;
  const color = fields.color !== undefined ? String(fields.color) : cur.color;
  db.prepare(`UPDATE time_blocks SET start_min = ?, end_min = ?, title = ?, project_id = ?, color = ?, is_done = ? WHERE id = ?`)
    .run(start_min, end_min, title, project_id, color, is_done, id);
  return db.prepare(`SELECT * FROM time_blocks WHERE id = ?`).get(id);
}

function deleteTimeBlock(id) {
  db.prepare(`DELETE FROM time_blocks WHERE id = ?`).run(id);
}

// Авто-подстройка блока под ближайшее светлое окно >= нужной длительности (или разделение по окнам света!)
function snapTimeBlocksToLight(owlDate = getOwlDateStr()) {
  const blackout = getOwlDayBlackout(owlDate);
  const blocks = getTimeBlocksForDate(owlDate);
  if (!blackout.lightWindows.length || !blocks.length) return { moved: 0, windows: blackout.lightWindows.length };

  let moved = 0;
  const workStartMin = clockStrToOwlMin(`${String(getSetting('work_start_hour', '16')).padStart(2, '0')}:00`);
  // Ищем светлые окна начиная со старта совы (или любые доступные, если вечером темно)
  const preferredWindows = blackout.lightWindows.filter((w) => w.endMin > workStartMin - 120);
  const pool = preferredWindows.length ? preferredWindows : blackout.lightWindows;

  let cursorWindowIdx = 0;
  let cursorMin = pool[0].startMin;

  for (const b of blocks) {
    if (b.is_done) continue;
    // Проверяем, пересекается ли блок с отключением света
    const a = Math.max(0, Math.floor(b.start_min / 30));
    const z = Math.min(48, Math.ceil(b.end_min / 30));
    let hasBlackout = false;
    for (let i = a; i < z; i++) {
      if (blackout.halfHours[i] === 'off') { hasBlackout = true; break; }
    }
    if (!hasBlackout) continue;

    const dur = Math.max(30, b.end_min - b.start_min);
    while (cursorWindowIdx < pool.length) {
      const w = pool[cursorWindowIdx];
      const startCandidate = Math.max(w.startMin, cursorMin);
      const avail = w.endMin - startCandidate;
      if (avail >= 60) {
        const nextEnd = Math.min(w.endMin, startCandidate + dur);
        updateTimeBlock(b.id, { start_min: startCandidate, end_min: nextEnd });
        cursorMin = nextEnd;
        moved++;
        break;
      }
      cursorWindowIdx++;
      if (cursorWindowIdx < pool.length) cursorMin = pool[cursorWindowIdx].startMin;
    }
  }
  return { moved };
}

// ================= ПРОЕКТЫ (5 ОСНОВНЫХ + КЕЙСЫ/ЗАКАЗЫ) =================

function getProjectsWithDetails() {
  const projects = db.prepare(`SELECT * FROM projects ORDER BY sort_order ASC, id ASC`).all();
  const items = db.prepare(`SELECT * FROM project_items ORDER BY is_done ASC, id DESC`).all();
  const hoursRows = db
    .prepare(`SELECT project_id, COALESCE(SUM(duration_sec), 0) AS total_sec FROM activity_segments WHERE is_afk = 0 AND project_id > 0 GROUP BY project_id`)
    .all();
  const todayOwl = getOwlDateStr();
  const todayHoursRows = db
    .prepare(`SELECT project_id, COALESCE(SUM(duration_sec), 0) AS today_sec FROM activity_segments WHERE owl_date = ? AND is_afk = 0 AND project_id > 0 GROUP BY project_id`)
    .all(todayOwl);

  const totMap = Object.fromEntries(hoursRows.map((r) => [r.project_id, r.total_sec]));
  const todMap = Object.fromEntries(todayHoursRows.map((r) => [r.project_id, r.today_sec]));

  return projects.map((p) => {
    const pItems = items.filter((it) => it.project_id === p.id);
    const totalIncome = pItems
      .filter((it) => it.kind === 'order' && it.is_done)
      .reduce((s, it) => s + (Number(it.amount_usd) || 0), 0);
    const pipelineIncome = pItems
      .filter((it) => it.kind === 'order' && !it.is_done)
      .reduce((s, it) => s + (Number(it.amount_usd) || 0), 0);
    return {
      ...p,
      items: pItems,
      totalSec: totMap[p.id] || 0,
      todaySec: todMap[p.id] || 0,
      totalIncome,
      pipelineIncome,
    };
  });
}

function addProject({ title, subtitle = '', icon = '✦', color = '#38bdf8', status = 'active', daily_target_min = 0, is_monetized = 0 }) {
  const cleanTitle = String(title || '').trim() || 'Новый проект';
  const slug = `proj-${Date.now()}`;
  const info = db
    .prepare(`INSERT INTO projects (slug, title, subtitle, icon, color, status, daily_target_min, is_monetized, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 99)`)
    .run(slug, cleanTitle, String(subtitle || '').trim(), String(icon || '✦'), String(color || '#38bdf8'), status, Number(daily_target_min) || 0, is_monetized ? 1 : 0);
  return db.prepare(`SELECT * FROM projects WHERE id = ?`).get(info.lastInsertRowid);
}

function updateProject(id, fields = {}) {
  const cur = db.prepare(`SELECT * FROM projects WHERE id = ?`).get(id);
  if (!cur) return null;
  db.prepare(`UPDATE projects SET title = ?, subtitle = ?, status = ?, daily_target_min = ?, notes = ?, color = ? WHERE id = ?`).run(
    fields.title !== undefined ? String(fields.title).trim() || cur.title : cur.title,
    fields.subtitle !== undefined ? String(fields.subtitle).trim() : cur.subtitle,
    fields.status !== undefined ? String(fields.status) : cur.status,
    fields.daily_target_min !== undefined ? Number(fields.daily_target_min) || 0 : cur.daily_target_min,
    fields.notes !== undefined ? String(fields.notes) : cur.notes,
    fields.color !== undefined ? String(fields.color) : cur.color,
    id
  );
  return db.prepare(`SELECT * FROM projects WHERE id = ?`).get(id);
}

function addProjectItem({ project_id, kind = 'task', title, stage = 'todo', amount_usd = 0, note = '' }) {
  const clean = String(title || '').trim();
  if (!clean) return null;
  const info = db
    .prepare(`INSERT INTO project_items (project_id, kind, title, stage, amount_usd, note) VALUES (?, ?, ?, ?, ?, ?)`)
    .run(Number(project_id), kind, clean, stage, Number(amount_usd) || 0, String(note || '').trim());
  return db.prepare(`SELECT * FROM project_items WHERE id = ?`).get(info.lastInsertRowid);
}

function toggleProjectItem(id) {
  const cur = db.prepare(`SELECT * FROM project_items WHERE id = ?`).get(id);
  if (!cur) return null;
  const nextDone = cur.is_done ? 0 : 1;
  const nextStage = nextDone ? 'done' : 'todo';
  db.prepare(`UPDATE project_items SET is_done = ?, stage = ? WHERE id = ?`).run(nextDone, nextStage, id);
  return db.prepare(`SELECT * FROM project_items WHERE id = ?`).get(id);
}

function deleteProjectItem(id) {
  db.prepare(`DELETE FROM project_items WHERE id = ?`).run(id);
}

// ================= ПЛАНЫ, ПРИВЫЧКИ, СОН, НАСТРОЕНИЕ, СФЕРЫ, МУЗЫКА, МЕДИАТЕКА =================

function addPlan({ title, list_type = 'dated', plan_date = '', remind_time = '', category = '', scope = 'personal', project_id = 0, is_priority = 0 }) {
  const cleanTitle = String(title || '').trim() || 'Задача';
  const type = list_type === 'global' ? 'global' : 'dated';
  const pDate = type === 'dated' ? plan_date || getOwlDateStr() : '';
  const sc = scope === 'work' ? 'work' : 'personal';
  const info = db
    .prepare(`INSERT INTO plans (title, list_type, plan_date, remind_time, category, scope, project_id, is_priority) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(cleanTitle, type, pDate, String(remind_time || '').trim(), String(category || '').trim(), sc, Number(project_id) || 0, is_priority ? 1 : 0);
  return db.prepare(`SELECT * FROM plans WHERE id = ?`).get(info.lastInsertRowid);
}

function togglePlanDone(id) {
  const cur = db.prepare(`SELECT * FROM plans WHERE id = ?`).get(id);
  if (!cur) return null;
  const next = cur.is_done ? 0 : 1;
  const compAt = next ? getOwlDateStr() : '';
  db.prepare(`UPDATE plans SET is_done = ?, completed_at = ? WHERE id = ?`).run(next, compAt, id);
  return db.prepare(`SELECT * FROM plans WHERE id = ?`).get(id);
}

function deletePlan(id) {
  db.prepare(`DELETE FROM plans WHERE id = ?`).run(id);
}

function getPlansForOwlDate(owlDate = getOwlDateStr()) {
  const today = db
    .prepare(`SELECT * FROM plans WHERE list_type = 'dated' AND plan_date = ? ORDER BY is_done ASC, remind_time ASC, id DESC`)
    .all(owlDate);
  const overdue = db
    .prepare(`SELECT * FROM plans WHERE list_type = 'dated' AND is_done = 0 AND plan_date != '' AND plan_date < ? ORDER BY plan_date ASC, id ASC`)
    .all(owlDate);
  const undated = db
    .prepare(`SELECT * FROM plans WHERE list_type = 'global' ORDER BY is_done ASC, is_priority DESC, id DESC`)
    .all();
  return { today, overdue, undated };
}

function getPlansInRange(startStr, endStr) {
  return db
    .prepare(`SELECT * FROM plans WHERE list_type = 'dated' AND plan_date >= ? AND plan_date <= ? ORDER BY plan_date ASC, is_done ASC, id ASC`)
    .all(startStr, endStr);
}

// Привычки с 7-дневной сеткой прямо как на видео (Пн..Вс)
function getHabitsWeekView(owlDate = getOwlDateStr()) {
  const iso = getIsoDayOfWeek(owlDate);
  const monday = addDaysStr(owlDate, -(iso - 1));
  const weekDates = [];
  const DAY_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
  for (let i = 0; i < 7; i++) {
    weekDates.push({ date: addDaysStr(monday, i), label: DAY_SHORT[i], isToday: addDaysStr(monday, i) === owlDate });
  }
  const habits = db.prepare(`SELECT * FROM habits WHERE is_active = 1 ORDER BY sort_order ASC, id ASC`).all();
  const logs = db
    .prepare(`SELECT habit_id, date_str, status, value_text FROM habit_logs WHERE date_str >= ? AND date_str <= ?`)
    .all(weekDates[0].date, weekDates[6].date);
  const map = new Map(logs.map((l) => [`${l.habit_id}:${l.date_str}`, l]));

  return {
    weekDates,
    habits: habits.map((h) => ({
      ...h,
      days: weekDates.map((wd) => {
        const l = map.get(`${h.id}:${wd.date}`);
        return { ...wd, done: Boolean(l && l.status === 'done'), value: l?.value_text || '' };
      }),
    })),
  };
}

function addHabit({ title, kind = 'check', target_value = '', unit = '' }) {
  const clean = String(title || '').trim();
  if (!clean) return null;
  const info = db
    .prepare(`INSERT INTO habits (title, kind, target_value, unit) VALUES (?, ?, ?, ?)`)
    .run(clean, kind === 'value' ? 'value' : 'check', String(target_value || ''), String(unit || ''));
  return db.prepare(`SELECT * FROM habits WHERE id = ?`).get(info.lastInsertRowid);
}

function toggleHabit(id, dateStr = getOwlDateStr()) {
  const cur = db.prepare(`SELECT * FROM habit_logs WHERE habit_id = ? AND date_str = ?`).get(id, dateStr);
  if (cur && cur.status === 'done') {
    db.prepare(`DELETE FROM habit_logs WHERE habit_id = ? AND date_str = ?`).run(id, dateStr);
    return { done: false };
  }
  db.prepare(`INSERT OR REPLACE INTO habit_logs (habit_id, date_str, status, value_text) VALUES (?, ?, 'done', '')`).run(id, dateStr);
  return { done: true };
}

function deleteHabit(id) {
  db.prepare(`DELETE FROM habit_logs WHERE habit_id = ?`).run(id);
  db.prepare(`DELETE FROM habits WHERE id = ?`).run(id);
}

// Сон и самочувствие
function saveSleepLog({ owl_date = getOwlDateStr(), kind = 'main', bed_time = '', wake_time = '', duration_min = 0, quality = 0, note = '' }) {
  let dur = Number(duration_min) || 0;
  if (!dur && bed_time && wake_time) {
    const [bh, bm] = bed_time.split(':').map(Number);
    const [wh, wm] = wake_time.split(':').map(Number);
    if (!Number.isNaN(bh) && !Number.isNaN(wh)) {
      dur = ((wh * 60 + wm) - (bh * 60 + bm) + 1440) % 1440;
    }
  }
  if (kind === 'main') {
    const existing = db.prepare(`SELECT id FROM sleep_logs WHERE owl_date = ? AND kind = 'main' LIMIT 1`).get(owl_date);
    if (existing) {
      db.prepare(`UPDATE sleep_logs SET bed_time = ?, wake_time = ?, duration_min = ?, quality = ?, is_auto = 0, confirmed = 1, note = ? WHERE id = ?`)
        .run(bed_time, wake_time, dur, Number(quality) || 0, String(note || ''), existing.id);
      return db.prepare(`SELECT * FROM sleep_logs WHERE id = ?`).get(existing.id);
    }
  }
  const info = db
    .prepare(`INSERT INTO sleep_logs (owl_date, kind, bed_time, wake_time, duration_min, quality, is_auto, confirmed, note) VALUES (?, ?, ?, ?, ?, ?, 0, 1, ?)`)
    .run(owl_date, kind === 'nap' ? 'nap' : 'main', bed_time, wake_time, dur, Number(quality) || 0, String(note || ''));
  return db.prepare(`SELECT * FROM sleep_logs WHERE id = ?`).get(info.lastInsertRowid);
}

function getSleepStats(owlDate = getOwlDateStr(), days = 7) {
  const start = addDaysStr(owlDate, -(days - 1));
  const rows = db.prepare(`SELECT * FROM sleep_logs WHERE owl_date >= ? AND owl_date <= ? ORDER BY owl_date DESC, id DESC`).all(start, owlDate);
  const mains = rows.filter((r) => r.kind === 'main' && r.duration_min > 0);
  const naps = rows.filter((r) => r.kind === 'nap' && r.duration_min > 0);
  const avgMainMin = mains.length ? Math.round(mains.reduce((s, r) => s + r.duration_min, 0) / mains.length) : 0;
  const totalNapMin = naps.reduce((s, r) => s + r.duration_min, 0);
  const todayMain = rows.find((r) => r.owl_date === owlDate && r.kind === 'main') || null;
  const todayNaps = rows.filter((r) => r.owl_date === owlDate && r.kind === 'nap');
  return { rows, avgMainMin, mainDaysCount: mains.length, totalNapMin, napCount: naps.length, todayMain, todayNaps };
}

function saveMoodLog({ owl_date = getOwlDateStr(), score = 7, tags = '', note = '' }) {
  const sc = Math.max(1, Math.min(10, Math.round(Number(score) || 7)));
  db.prepare(`
    INSERT INTO mood_logs (owl_date, score, tags, note, updated_at)
    VALUES (?, ?, ?, ?, datetime('now', 'localtime'))
    ON CONFLICT(owl_date) DO UPDATE SET score = excluded.score, tags = excluded.tags, note = excluded.note, updated_at = excluded.updated_at
  `).run(owl_date, sc, String(tags || ''), String(note || ''));
  return db.prepare(`SELECT * FROM mood_logs WHERE owl_date = ?`).get(owl_date);
}

function getMoodForDate(owlDate = getOwlDateStr()) {
  return db.prepare(`SELECT * FROM mood_logs WHERE owl_date = ?`).get(owlDate) || null;
}

// Спорт, хобби, игры + Радар сфер (как на видео!)
function addSphereLog({ owl_date = getOwlDateStr(), sphere = 'sport', title = '', minutes = 30 }) {
  const sp = ['sport', 'hobby', 'games'].includes(sphere) ? sphere : 'sport';
  const mins = Math.max(1, Math.min(600, Math.round(Number(minutes) || 30)));
  const info = db
    .prepare(`INSERT INTO sphere_logs (owl_date, sphere, title, minutes) VALUES (?, ?, ?, ?)`)
    .run(owl_date, sp, String(title || '').trim(), mins);
  return db.prepare(`SELECT * FROM sphere_logs WHERE id = ?`).get(info.lastInsertRowid);
}

function deleteSphereLog(id) {
  db.prepare(`DELETE FROM sphere_logs WHERE id = ?`).run(id);
}

function getSphereRadarStats(owlDate = getOwlDateStr(), period = 'week') {
  const days = period === 'month' ? 30 : 7;
  const mult = period === 'month' ? 4 : 1;
  const start = addDaysStr(owlDate, -(days - 1));

  const sportMin = db.prepare(`SELECT COALESCE(SUM(minutes), 0) AS m FROM sphere_logs WHERE sphere = 'sport' AND owl_date >= ? AND owl_date <= ?`).get(start, owlDate).m;
  const hobbyMin = db.prepare(`SELECT COALESCE(SUM(minutes), 0) AS m FROM sphere_logs WHERE sphere IN ('hobby', 'games') AND owl_date >= ? AND owl_date <= ?`).get(start, owlDate).m;

  const workSec = db.prepare(`SELECT COALESCE(SUM(duration_sec), 0) AS s FROM activity_segments WHERE category = 'work' AND is_afk = 0 AND owl_date >= ? AND owl_date <= ?`).get(start, owlDate).s;
  const totalPcSec = db.prepare(`SELECT COALESCE(SUM(duration_sec), 0) AS s FROM activity_segments WHERE is_afk = 0 AND owl_date >= ? AND owl_date <= ?`).get(start, owlDate).s;
  const doneTasks = db.prepare(`SELECT COUNT(*) AS n FROM plans WHERE is_done = 1 AND ((completed_at >= ? AND completed_at <= ?) OR (completed_at = '' AND plan_date >= ? AND plan_date <= ?))`).get(start, owlDate, start, owlDate).n;

  const moods = db.prepare(`SELECT score FROM mood_logs WHERE owl_date >= ? AND owl_date <= ?`).all(start, owlDate);
  const avgMood = moods.length ? Number((moods.reduce((s, r) => s + r.score, 0) / moods.length).toFixed(1)) : 0;

  const musicDays = db.prepare(`SELECT COUNT(DISTINCT owl_date) AS n FROM music_plays WHERE owl_date >= ? AND owl_date <= ?`).get(start, owlDate).n;

  const gSport = (parseInt(getSetting('weekly_goal_sport_min', '210'), 10) || 210) * mult;
  const gWorkTasks = (parseInt(getSetting('weekly_goal_work_tasks', '25'), 10) || 25) * mult;
  const gWorkHours = (parseInt(getSetting('weekly_goal_work_hours', '28'), 10) || 28) * mult;
  const gHobby = (parseInt(getSetting('weekly_goal_hobby_min', '120'), 10) || 120) * mult;
  const gMusic = Math.min(days, (parseInt(getSetting('weekly_goal_music_days', '7'), 10) || 7) * mult);

  const workHours = Number((workSec / 3600).toFixed(1));
  const workPct = Math.round(Math.max(
    gWorkHours > 0 ? (workHours / gWorkHours) * 100 : 0,
    gWorkTasks > 0 ? (doneTasks / gWorkTasks) * 100 : 0
  ));
  const pcWorkRatioPct = totalPcSec > 0 ? Math.round((workSec / totalPcSec) * 100) : 0;

  return {
    period,
    startDate: start,
    endDate: owlDate,
    spheres: [
      { key: 'sport', label: 'Спорт', valueText: `${sportMin} / ${gSport} мин`, pct: gSport ? Math.round((sportMin / gSport) * 100) : 0, color: '#22c55e' },
      { key: 'work', label: 'Работа', valueText: `${workHours} ч · ${doneTasks} задач`, pct: workPct, color: '#38bdf8' },
      { key: 'hobby', label: 'Хобби', valueText: `${hobbyMin} / ${gHobby} мин`, pct: gHobby ? Math.round((hobbyMin / gHobby) * 100) : 0, color: '#f59e0b' },
      { key: 'pc', label: 'ПК', valueText: `${Math.floor(totalPcSec / 3600)} ч ${Math.floor((totalPcSec % 3600) / 60)} мин`, pct: pcWorkRatioPct, color: '#a855f7' },
      { key: 'mood', label: 'Настроение', valueText: avgMood ? `${avgMood} / 10` : 'Нет оценок', pct: avgMood ? Math.round(avgMood * 10) : 0, color: '#f472b6' },
      { key: 'music', label: 'Музыка', valueText: `${musicDays} / ${gMusic} дн.`, pct: gMusic ? Math.round((musicDays / gMusic) * 100) : 0, color: '#14b8a6' },
    ],
  };
}

// Музыка (прослушивания и «Трек месяца»)
let lastLoggedTrackKey = '';
let lastLoggedTrackAt = 0;

function recordMusicTrack({ title = '', artist = '', cover_data = '', accent_hex = '' }) {
  const t = String(title || '').trim();
  if (!t) return;
  const a = String(artist || '').trim();
  const key = `${t}::${a}`.toLowerCase();
  const now = Date.now();
  if (key === lastLoggedTrackKey && now - lastLoggedTrackAt < 120000) return;
  lastLoggedTrackKey = key;
  lastLoggedTrackAt = now;

  const owlDate = getOwlDateStr();
  const monthKey = owlDate.slice(0, 7);
  db.prepare(`INSERT INTO music_plays (owl_date, month_key, title, artist, cover_data, accent_hex) VALUES (?, ?, ?, ?, ?, ?)`)
    .run(owlDate, monthKey, t, a, String(cover_data || '').slice(0, 120000), String(accent_hex || ''));
}

function getMusicStats(owlDate = getOwlDateStr()) {
  const monthKey = owlDate.slice(0, 7);
  const todayCount = db.prepare(`SELECT COUNT(*) AS n FROM music_plays WHERE owl_date = ?`).get(owlDate).n;
  const monthCount = db.prepare(`SELECT COUNT(*) AS n FROM music_plays WHERE month_key = ?`).get(monthKey).n;
  const topTrack = db
    .prepare(`
      SELECT title, artist, MAX(cover_data) AS cover_data, MAX(accent_hex) AS accent_hex, COUNT(*) AS plays
      FROM music_plays
      WHERE month_key = ?
      GROUP BY lower(title), lower(artist)
      ORDER BY plays DESC, MAX(id) DESC
      LIMIT 1
    `)
    .get(monthKey) || null;
  return { todayCount, monthCount, topTrack };
}

// Медиатека / Фильмография + Тирлист S–D
function getMediaItems(mediaType = '') {
  if (mediaType && ['movie', 'series', 'anime', 'book'].includes(mediaType)) {
    return db.prepare(`SELECT * FROM media_items WHERE media_type = ? ORDER BY updated_at DESC, id DESC`).all(mediaType);
  }
  return db.prepare(`SELECT * FROM media_items ORDER BY updated_at DESC, id DESC`).all();
}

function addMediaItem({ media_type = 'movie', title, subtitle = '', year = '', poster_url = '', status = 'planned', tier = '', rating = 0, note = '' }) {
  const cleanTitle = String(title || '').trim();
  if (!cleanTitle) return null;
  const mt = ['movie', 'series', 'anime', 'book'].includes(media_type) ? media_type : 'movie';
  const st = ['planned', 'watching', 'done'].includes(status) ? status : 'planned';
  const tr = ['S', 'A', 'B', 'C', 'D'].includes(String(tier || '').toUpperCase()) ? String(tier).toUpperCase() : '';
  const info = db
    .prepare(`INSERT INTO media_items (media_type, title, subtitle, year, poster_url, status, tier, rating, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(mt, cleanTitle, String(subtitle || '').trim(), String(year || '').trim(), String(poster_url || '').trim(), st, tr, Math.max(0, Math.min(10, Number(rating) || 0)), String(note || '').trim());
  return db.prepare(`SELECT * FROM media_items WHERE id = ?`).get(info.lastInsertRowid);
}

function updateMediaItem(id, fields = {}) {
  const cur = db.prepare(`SELECT * FROM media_items WHERE id = ?`).get(id);
  if (!cur) return null;
  const status = fields.status !== undefined && ['planned', 'watching', 'done'].includes(fields.status) ? fields.status : cur.status;
  const tier = fields.tier !== undefined ? (['S', 'A', 'B', 'C', 'D', ''].includes(String(fields.tier).toUpperCase()) ? String(fields.tier).toUpperCase() : cur.tier) : cur.tier;
  const poster_url = fields.poster_url !== undefined ? String(fields.poster_url).trim() : cur.poster_url;
  const rating = fields.rating !== undefined ? Math.max(0, Math.min(10, Number(fields.rating) || 0)) : cur.rating;
  const note = fields.note !== undefined ? String(fields.note).trim() : cur.note;
  db.prepare(`UPDATE media_items SET status = ?, tier = ?, poster_url = ?, rating = ?, note = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`)
    .run(status, tier, poster_url, rating, note, id);
  return db.prepare(`SELECT * FROM media_items WHERE id = ?`).get(id);
}

function deleteMediaItem(id) {
  db.prepare(`DELETE FROM media_items WHERE id = ?`).run(id);
}

// Чат с 3D-компаньоном
function getChatMessages(limit = 50) {
  return db.prepare(`SELECT * FROM chat_messages ORDER BY id DESC LIMIT ?`).all(limit).reverse();
}

function addChatMessage(role, companionId, content) {
  const info = db
    .prepare(`INSERT INTO chat_messages (role, companion_id, content) VALUES (?, ?, ?)`)
    .run(role === 'user' ? 'user' : 'assistant', String(companionId || 'teto'), String(content || '').trim());
  return db.prepare(`SELECT * FROM chat_messages WHERE id = ?`).get(info.lastInsertRowid);
}

function clearChatMessages() {
  db.prepare(`DELETE FROM chat_messages`).run();
}

module.exports = {
  db,
  toDateStr,
  toTimeStr,
  addDaysStr,
  getIsoDayOfWeek,
  getOwlStartHour,
  getOwlDateStr,
  getOwlMinuteOfDay,
  owlMinToClockStr,
  clockStrToOwlMin,
  getSetting,
  setSetting,
  getAllSettings,
  getAppRules,
  upsertAppRule,
  recordActivityPulse,
  getActivitySummaryForDate,
  saveBlackoutSchedule,
  getBlackoutForCalendarDate,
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
};
