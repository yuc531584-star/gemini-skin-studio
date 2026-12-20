import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const APP_URI = 'ui://gemini-skin-studio/app.html';
const UI_HTML_PATH = process.env.GEMINI_SKIN_APP_HTML || path.join(__dirname, 'ui', 'dist', 'index.html');

const SKIN_DIR = 'C:\\Tools\\AntigravityGeminiSkin';
const ASSETS_DIR = path.join(SKIN_DIR, 'assets');
const TIERS_DIR = path.join(ASSETS_DIR, 'tiers');
const CONFIG_PATH = path.join(SKIN_DIR, 'config.json');
const TIER_MAP_PATH = path.join(SKIN_DIR, 'tier_map.json');
const TRIGGER_PATH = path.join(SKIN_DIR, 'trigger.json');
const MEDIA_HELPER = path.join(SKIN_DIR, 'media_helper.py');
const START_OVERLAY_VBS = path.join(SKIN_DIR, 'start_overlay.vbs');
const BOOT_SCRIPT = path.join(SKIN_DIR, 'boot_splash.py');
const OVERLAY_SCRIPT = path.join(SKIN_DIR, 'overlay_bg.py');
const PYTHON_EXE = process.env.PYTHON_EXE || 'python';
const PYTHONW_EXE = process.env.PYTHONW_EXE || 'pythonw';
const VIDEOS_LIB_DIR = path.join(os.homedir(), 'Videos', 'Gemini');
const AGY_STATE_PATH = path.join(os.homedir(), '.gemini', 'antigravity', 'antigravity_state.pbtxt');
const THEME_JSON_PATH = path.join(__dirname, 'themes', 'gemini-imprint.json');
const THEME_WALLPAPER_PATH = path.join(__dirname, 'assets', 'imprint_frame.png');

const DEFAULT_TIER_FILES = {
  low: path.join(TIERS_DIR, '1_Low_Q版_cutout.png'),
  medium: path.join(TIERS_DIR, '2_Medium_少女_cutout.png'),
  high: path.join(TIERS_DIR, '3_High_御姐觉醒_cutout.png'),
  xhigh: path.join(TIERS_DIR, '4_XHigh_神性女王_cutout.png'),
};

const DEFAULT_CONFIG = {
  boot_enabled: true,
  boot_video: path.join(ASSETS_DIR, 'boot_video.mp4'),
  boot_video_source: path.join(ASSETS_DIR, 'boot_video.mp4'),
  boot_audio: path.join(ASSETS_DIR, 'boot_audio.wav'),
  boot_imprint: path.join(ASSETS_DIR, 'imprint_frame.png'),
  boot_muted: false,
  boot_cutoff: 6.22,
  boot_fade_duration: 0.85,
  art: 'imprint_frame.png',
  opacity: 0.16,
  native_theme_opacity: 0.16,
  native_home_opacity: 0.28,
  layout: 'imprint_full',
  sparkles: false,
  enabled: false,
  auto_follow_tier: true,
  current_tier: 'xhigh',
  mascot_enabled: true,
  mascot_opacity: 0.68,
  mascot_height: 330,
  mascot_bottom_offset: 78,
  mascot_right_offset: 16,
  mascot_motion: true,
  cutin_enabled: true,
  tier_images: { ...DEFAULT_TIER_FILES },
};

const thumbCache = new Map();

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJsonSafe(filePath, obj) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
}

function loadConfig() {
  const raw = readJsonSafe(CONFIG_PATH, {});
  const merged = {
    ...DEFAULT_CONFIG,
    ...(raw && typeof raw === 'object' ? raw : {}),
  };
  merged.tier_images = {
    ...DEFAULT_TIER_FILES,
    ...(raw?.tier_images && typeof raw.tier_images === 'object' ? raw.tier_images : {}),
  };
  return merged;
}

function loadTierMap() {
  const d = readJsonSafe(TIER_MAP_PATH, {});
  return {
    model_id_to_tier: d.model_id_to_tier && typeof d.model_id_to_tier === 'object' ? d.model_id_to_tier : {},
    model_id_to_label: d.model_id_to_label && typeof d.model_id_to_label === 'object' ? d.model_id_to_label : {},
    inferred_models: Array.isArray(d.inferred_models) ? d.inferred_models : [],
    user_bound_models: Array.isArray(d.user_bound_models) ? d.user_bound_models : [],
    observed_models: Array.isArray(d.observed_models) ? d.observed_models : [],
  };
}

function syncNativeTheme(cfg) {
  try {
    const bgSrc = resolveBgPath(cfg.art || 'imprint_frame.png');
    if (bgSrc && fs.existsSync(bgSrc)) {
      fs.mkdirSync(path.dirname(THEME_WALLPAPER_PATH), { recursive: true });
      const ext = path.extname(bgSrc).toLowerCase();
      const targetName = ['.png', '.jpg', '.jpeg', '.webp'].includes(ext) ? `imprint_wallpaper${ext}` : 'imprint_frame.png';
      const targetFull = path.join(__dirname, 'assets', targetName);
      fs.copyFileSync(bgSrc, targetFull);
      const chatOp = Math.max(0.02, Math.min(0.65, Number(cfg.opacity ?? cfg.native_theme_opacity ?? 0.16)));
      const homeOp = Math.max(chatOp, Math.min(0.75, Number((chatOp * 1.65).toFixed(2))));
      const themeObj = readJsonSafe(THEME_JSON_PATH, {
        id: 'gemini-imprint',
        label: 'Gemini 觉醒烙印',
        mode: 'dark',
        seeds: {
          background: '#0b0e17',
          foreground: '#e8edf9',
          primary: '#9368f8',
          primaryForeground: '#ffffff',
          codeForeground: '#c4b5fd',
          sidebar: '#090c14',
          card: '#121726',
          homeGlow: '#9368f830',
          border: '#94a3b82e',
          cardBorder: '#a855f738',
          link: '#7dd3fc',
          success: '#34d399',
          warning: '#fbbf24',
          error: '#f87171',
        },
      });
      themeObj.wallpapers = {
        home: { src: `assets/${targetName}`, rendering: 'auto', opacity: homeOp },
        chat: { src: `assets/${targetName}`, rendering: 'auto', opacity: chatOp },
      };
      writeJsonSafe(THEME_JSON_PATH, themeObj);
    }
  } catch {
    // ignore theme sync error
  }
}

function readCurrentModelId() {
  try {
    if (!fs.existsSync(AGY_STATE_PATH)) return '';
    const txt = fs.readFileSync(AGY_STATE_PATH, 'utf8');
    const m = txt.match(/last_selected_agent_model:\s*([A-Za-z0-9_.-]+)/);
    return m ? m[1].toUpperCase() : '';
  } catch {
    return '';
  }
}

function resolveBgPath(artVal) {
  if (!artVal) return path.join(ASSETS_DIR, 'imprint_frame.png');
  if (path.isAbsolute(artVal) && fs.existsSync(artVal)) return artVal;
  const p = path.join(ASSETS_DIR, artVal);
  return fs.existsSync(p) ? p : path.join(ASSETS_DIR, 'imprint_frame.png');
}

async function runHelper(args, timeout = 60000) {
  const { stdout } = await execFileAsync(PYTHON_EXE, [MEDIA_HELPER, ...args], {
    cwd: SKIN_DIR,
    timeout,
    windowsHide: true,
    maxBuffer: 8 * 1024 * 1024,
  });
  return JSON.parse((stdout || '{}').trim() || '{}');
}

async function getThumbDataUri(imgPath, maxPx = 220) {
  if (!imgPath || !fs.existsSync(imgPath)) return '';
  try {
    const stat = fs.statSync(imgPath);
    const key = `${imgPath}|${stat.mtimeMs}|${maxPx}`;
    if (thumbCache.has(key)) return thumbCache.get(key);
    const res = await runHelper(['thumb', '--path', imgPath, '--max', String(maxPx)], 12000);
    const uri = res?.ok ? res.data_uri || '' : '';
    if (uri) {
      if (thumbCache.size > 40) thumbCache.clear();
      thumbCache.set(key, uri);
    }
    return uri;
  } catch {
    return '';
  }
}

function listAvailableVideos() {
  const results = [];
  const seen = new Set();
  const scan = (dir, group) => {
    if (!fs.existsSync(dir)) return;
    let files = [];
    try {
      files = fs.readdirSync(dir);
    } catch {
      return;
    }
    for (const f of files) {
      if (!/\.(mp4|mov|mkv|webm)$/i.test(f)) continue;
      const full = path.join(dir, f);
      const key = full.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      try {
        const st = fs.statSync(full);
        results.push({
          name: f,
          path: full,
          group,
          sizeMb: Number((st.size / (1024 * 1024)).toFixed(2)),
          mtime: st.mtimeMs,
        });
      } catch {
        // ignore
      }
    }
  };
  scan(ASSETS_DIR, '当前生效');
  scan(VIDEOS_LIB_DIR, 'Gemini 视频库');
  results.sort((a, b) => (a.group === '当前生效' ? -1 : b.group === '当前生效' ? 1 : b.mtime - a.mtime));
  return results;
}

function listBgPresets() {
  const presets = [
    { id: 'imprint_frame.png', label: '开机定格终帧', path: path.join(ASSETS_DIR, 'imprint_frame.png') },
    { id: 'stand.jpg', label: '原版经典立绘', path: path.join(ASSETS_DIR, 'stand.jpg') },
    { id: 'leap.jpg', label: '空中跃起比耶', path: path.join(ASSETS_DIR, 'leap.jpg') },
    { id: 'smug.jpg', label: '傲娇小猫爪', path: path.join(ASSETS_DIR, 'smug.jpg') },
  ];
  return presets.filter((p) => fs.existsSync(p.path));
}

async function checkOverlayRunning() {
  try {
    const { stdout } = await execFileAsync(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*overlay_bg.py*' -and $_.Name -like 'python*' } | Select-Object -ExpandProperty ProcessId",
      ],
      { timeout: 6000, windowsHide: true }
    );
    const pids = stdout
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter((s) => /^\d+$/.test(s))
      .map(Number);
    return { running: pids.length > 0, pids };
  } catch {
    return { running: false, pids: [] };
  }
}

async function stopOverlayProcesses() {
  try {
    await execFileAsync(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*overlay_bg.py*' -and $_.Name -like 'python*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }",
      ],
      { timeout: 6000, windowsHide: true }
    );
  } catch {
    // ignore
  }
}

function startOverlayDetached() {
  if (fs.existsSync(START_OVERLAY_VBS)) {
    const child = spawn('explorer.exe', [START_OVERLAY_VBS], {
      cwd: SKIN_DIR,
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });
    child.unref();
  } else {
    const child = spawn(fs.existsSync(PYTHONW_EXE) ? PYTHONW_EXE : PYTHON_EXE, [OVERLAY_SCRIPT], {
      cwd: SKIN_DIR,
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });
    child.unref();
  }
}

function triggerOverlay(payload) {
  writeJsonSafe(TRIGGER_PATH, { ...payload, ts: Date.now() / 1000 });
}

async function buildFullState(includeThumbs = true) {
  const config = loadConfig();
  const tierMap = loadTierMap();
  const currentModelId = readCurrentModelId();
  const overlayStatus = await checkOverlayRunning();
  const videos = listAvailableVideos();
  const bgPresets = listBgPresets();

  const thumbs = {};
  if (includeThumbs) {
    for (const t of ['low', 'medium', 'high', 'xhigh']) {
      const p = config.tier_images?.[t] || DEFAULT_TIER_FILES[t];
      thumbs[`tier_${t}`] = await getThumbDataUri(p, 220);
    }
    thumbs.bg = await getThumbDataUri(resolveBgPath(config.art), 260);
    thumbs.imprint = await getThumbDataUri(config.boot_imprint || path.join(ASSETS_DIR, 'imprint_frame.png'), 260);
  }

  return {
    config,
    tierMap,
    currentModelId,
    currentModelTier: tierMap.model_id_to_tier?.[currentModelId] || '',
    currentModelLabel: tierMap.model_id_to_label?.[currentModelId] || '',
    overlay: overlayStatus,
    videos,
    bgPresets,
    thumbs,
  };
}

function readUiHtml() {
  if (!fs.existsSync(UI_HTML_PATH)) {
    return '<!doctype html><html><body style="font-family:sans-serif;padding:24px;"><h3>界面尚未构建，请先运行 npm run build:ui</h3></body></html>';
  }
  return fs.readFileSync(UI_HTML_PATH, 'utf8');
}

const server = new McpServer({
  name: 'gemini-skin-studio',
  version: '1.0.0',
});

server.registerResource(
  'gemini-skin-studio-ui',
  APP_URI,
  {
    mimeType: 'text/html;profile=mcp-app',
    description: 'Gemini 视觉伴侣插件配置面板（开机动画、四档思考强度看板娘与背景烙印设置）',
    _meta: {
      ui: {
        prefersBorder: false,
      },
    },
  },
  async () => ({
    contents: [
      {
        uri: APP_URI,
        mimeType: 'text/html;profile=mcp-app',
        text: readUiHtml(),
      },
    ],
  })
);

server.registerTool(
  'open_skin_settings',
  {
    title: 'Gemini 皮肤设置',
    description: '打开 Gemini 视觉伴侣配置面板，可视化设置开机动画视频、四档思考强度无边框动态看板娘图片与透明度、主界面背景烙印及模型映射。',
    inputSchema: {
      tab: z.enum(['tiers', 'boot', 'background']).optional().describe('默认打开的分页'),
    },
    _meta: {
      ui: { resourceUri: APP_URI },
      'com.google.antigravity/ui': {
        entrypoints: [
          { type: 'global', title: 'Gemini 皮肤设置' },
          { type: 'aux_pane', title: 'Gemini 皮肤设置', hideFloatingComposer: true },
        ],
      },
    },
  },
  async ({ tab } = {}) => {
    const state = await buildFullState(false);
    return {
      content: [
        {
          type: 'text',
          text: `已打开 Gemini 皮肤设置面板（伴侣运行状态：${state.overlay.running ? '运行中' : '未运行'}，当前档位：${state.config.current_tier}）。`,
        },
      ],
      structuredContent: {
        initialTab: tab || 'tiers',
        ...state,
      },
    };
  }
);

const APP_ONLY = { ui: { visibility: ['app'] } };

server.registerTool(
  'app_get_state',
  {
    title: '获取配置状态',
    description: '获取最新配置、缩略图、开机视频库与伴侣进程状态',
    inputSchema: {
      include_thumbs: z.boolean().optional(),
    },
    _meta: APP_ONLY,
  },
  async ({ include_thumbs = true } = {}) => {
    const state = await buildFullState(include_thumbs);
    return {
      content: [{ type: 'text', text: 'ok' }],
      structuredContent: state,
    };
  }
);

server.registerTool(
  'app_update_config',
  {
    title: '更新插件配置',
    description: '保存配置项到 config.json 并热生效',
    inputSchema: {
      patch: z.record(z.string(), z.any()),
    },
    _meta: APP_ONLY,
  },
  async ({ patch }) => {
    const cfg = loadConfig();
    if (patch && typeof patch === 'object') {
      if (patch.tier_images && typeof patch.tier_images === 'object') {
        cfg.tier_images = { ...cfg.tier_images, ...patch.tier_images };
        const rest = { ...patch };
        delete rest.tier_images;
        Object.assign(cfg, rest);
      } else {
        Object.assign(cfg, patch);
      }
    }
    writeJsonSafe(CONFIG_PATH, cfg);
    if (patch && ('art' in patch || 'opacity' in patch || 'native_theme_opacity' in patch)) {
      syncNativeTheme(cfg);
    }
    triggerOverlay({ action: 'reload' });
    const state = await buildFullState(true);
    return {
      content: [{ type: 'text', text: 'updated' }],
      structuredContent: state,
    };
  }
);

server.registerTool(
  'app_set_boot_video',
  {
    title: '切换开机动画视频',
    description: '将指定视频设为开机动画，并自动提取配套音轨和定格烙印帧',
    inputSchema: {
      video_path: z.string(),
    },
    _meta: APP_ONLY,
  },
  async ({ video_path }) => {
    const prep = await runHelper(['prepare-boot-video', '--video', video_path], 60000);
    if (!prep?.ok) {
      return {
        isError: true,
        content: [{ type: 'text', text: prep?.error || '视频处理失败' }],
      };
    }
    const cfg = loadConfig();
    cfg.boot_video = prep.boot_video;
    cfg.boot_video_source = prep.source_video;
    cfg.boot_audio = prep.boot_audio || '';
    cfg.boot_imprint = prep.boot_imprint;
    cfg.boot_cutoff = prep.recommended_cutoff;
    writeJsonSafe(CONFIG_PATH, cfg);
    syncNativeTheme(cfg);
    thumbCache.clear();
    triggerOverlay({ action: 'reload' });
    const state = await buildFullState(true);
    return {
      content: [{ type: 'text', text: 'video_updated' }],
      structuredContent: { ...state, prep },
    };
  }
);

server.registerTool(
  'app_pick_file',
  {
    title: '浏览本地文件',
    description: '弹出 Windows 原生文件选择器选择本地图片或开机视频并直接应用',
    inputSchema: {
      target: z.enum(['boot_video', 'bg_art', 'tier_low', 'tier_medium', 'tier_high', 'tier_xhigh']),
    },
    _meta: APP_ONLY,
  },
  async ({ target }) => {
    const kind = target === 'boot_video' ? 'video' : 'image';
    const picked = await runHelper(['pick-file', '--kind', kind], 120000);
    if (!picked?.ok || !picked.path) {
      const state = await buildFullState(false);
      return {
        content: [{ type: 'text', text: 'cancelled' }],
        structuredContent: { cancelled: true, ...state },
      };
    }

    if (target === 'boot_video') {
      const prep = await runHelper(['prepare-boot-video', '--video', picked.path], 60000);
      if (!prep?.ok) {
        return { isError: true, content: [{ type: 'text', text: prep?.error || '视频处理失败' }] };
      }
      const cfg = loadConfig();
      cfg.boot_video = prep.boot_video;
      cfg.boot_video_source = prep.source_video;
      cfg.boot_audio = prep.boot_audio || '';
      cfg.boot_imprint = prep.boot_imprint;
      cfg.boot_cutoff = prep.recommended_cutoff;
      writeJsonSafe(CONFIG_PATH, cfg);
      syncNativeTheme(cfg);
    } else if (target === 'bg_art') {
      const cfg = loadConfig();
      cfg.art = picked.path;
      writeJsonSafe(CONFIG_PATH, cfg);
      syncNativeTheme(cfg);
    } else if (target.startsWith('tier_')) {
      const tier = target.replace('tier_', '');
      let finalPath = picked.path;
      // 若用户选了普通不透明图片，自动调用本机 AI 抠图模型去背景生成真透明底 PNG
      const cutoutScript = path.join(SKIN_DIR, 'cutout_anime.py');
      const modelFile = path.join(SKIN_DIR, 'models', 'isnetis.onnx');
      if (!/\.png$/i.test(finalPath) && fs.existsSync(cutoutScript) && fs.existsSync(modelFile)) {
        try {
          const outPng = path.join(TIERS_DIR, `custom_${tier}_cutout.png`);
          await execFileAsync(PYTHON_EXE, [cutoutScript, '--src', finalPath, '--dst', outPng], {
            cwd: SKIN_DIR,
            timeout: 30000,
            windowsHide: true,
          });
          if (fs.existsSync(outPng)) finalPath = outPng;
        } catch {
          // 抠图失败则回退使用原图
        }
      }
      const cfg = loadConfig();
      cfg.tier_images = { ...cfg.tier_images, [tier]: finalPath };
      writeJsonSafe(CONFIG_PATH, cfg);
    }

    thumbCache.clear();
    triggerOverlay({ action: 'reload' });
    const state = await buildFullState(true);
    return {
      content: [{ type: 'text', text: 'picked' }],
      structuredContent: { pickedPath: picked.path, ...state },
    };
  }
);

server.registerTool(
  'app_reset_tier_image',
  {
    title: '恢复默认档位立绘',
    description: '将指定思考强度档位恢复默认生成的进化立绘',
    inputSchema: {
      tier: z.enum(['low', 'medium', 'high', 'xhigh']),
    },
    _meta: APP_ONLY,
  },
  async ({ tier }) => {
    const cfg = loadConfig();
    cfg.tier_images = { ...cfg.tier_images, [tier]: DEFAULT_TIER_FILES[tier] };
    writeJsonSafe(CONFIG_PATH, cfg);
    thumbCache.clear();
    triggerOverlay({ action: 'reload' });
    const state = await buildFullState(true);
    return {
      content: [{ type: 'text', text: 'reset' }],
      structuredContent: state,
    };
  }
);

server.registerTool(
  'app_bind_model',
  {
    title: '绑定模型思考强度',
    description: '将模型 ID 绑定到指定思考强度档位并立即触发该档展示',
    inputSchema: {
      model_id: z.string(),
      tier: z.enum(['low', 'medium', 'high', 'xhigh']),
    },
    _meta: APP_ONLY,
  },
  async ({ model_id, tier }) => {
    const mid = model_id.trim().toUpperCase();
    if (!mid) {
      return { isError: true, content: [{ type: 'text', text: '模型 ID 不能为空' }] };
    }
    const tm = loadTierMap();
    tm.model_id_to_tier[mid] = tier;
    tm.user_bound_models = Array.from(new Set([...(tm.user_bound_models || []), mid])).sort();
    tm.inferred_models = (tm.inferred_models || []).filter((x) => x !== mid);
    tm.observed_models = [mid, ...tm.observed_models.filter((x) => x !== mid)].slice(0, 24);
    writeJsonSafe(TIER_MAP_PATH, tm);
    triggerOverlay({ action: 'demo', tiers: [tier] });
    const state = await buildFullState(false);
    return {
      content: [{ type: 'text', text: 'bound' }],
      structuredContent: state,
    };
  }
);

server.registerTool(
  'app_trigger_action',
  {
    title: '触发演播与服务控制',
    description: '预览单档/四档立绘、试播开机动画、或启动/重启/停止视觉伴侣',
    inputSchema: {
      action: z.enum([
        'demo_low',
        'demo_medium',
        'demo_high',
        'demo_xhigh',
        'demo_all',
        'replay_boot',
        'start_overlay',
        'restart_overlay',
        'stop_overlay',
      ]),
    },
    _meta: APP_ONLY,
  },
  async ({ action }) => {
    if (action === 'demo_all') {
      triggerOverlay({ action: 'demo', tiers: ['low', 'medium', 'high', 'xhigh'] });
    } else if (action.startsWith('demo_')) {
      const t = action.replace('demo_', '');
      triggerOverlay({ action: 'demo', tiers: [t] });
    } else if (action === 'replay_boot') {
      const child = spawn(fs.existsSync(PYTHONW_EXE) ? PYTHONW_EXE : PYTHON_EXE, [BOOT_SCRIPT, '--preview'], {
        cwd: SKIN_DIR,
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      });
      child.unref();
    } else if (action === 'start_overlay') {
      const st = await checkOverlayRunning();
      if (!st.running) startOverlayDetached();
      await new Promise((r) => setTimeout(r, 900));
    } else if (action === 'restart_overlay') {
      await stopOverlayProcesses();
      await new Promise((r) => setTimeout(r, 350));
      startOverlayDetached();
      await new Promise((r) => setTimeout(r, 1100));
    } else if (action === 'stop_overlay') {
      await stopOverlayProcesses();
      await new Promise((r) => setTimeout(r, 350));
    }
    const state = await buildFullState(false);
    return {
      content: [{ type: 'text', text: action }],
      structuredContent: state,
    };
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
