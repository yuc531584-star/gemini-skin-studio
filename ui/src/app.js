import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';

const app = new App({ name: 'Gemini 视觉伴侣', version: '1.0.0' }, {});

const TIER_META = [
  { key: 'low', tag: 'LOW', cls: 't-low', label: '轻思 · Q版' },
  { key: 'medium', tag: 'MEDIUM', cls: 't-medium', label: '均衡 · 少女' },
  { key: 'high', tag: 'HIGH', cls: 't-high', label: '深度 · 御姐' },
  { key: 'xhigh', tag: 'XHIGH', cls: 't-xhigh', label: '终极 · 女王' },
];

let appState = null;
let patchTimer = null;
let pendingPatch = {};
let toastTimer = null;

const $ = (id) => document.getElementById(id);

function showToast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

function switchTab(tabName) {
  document.querySelectorAll('.tab-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === tabName);
  });
  document.querySelectorAll('.panel').forEach((p) => {
    p.classList.toggle('active', p.id === `panel-${tabName}`);
  });
}

function queueConfigPatch(patch, immediate = false) {
  pendingPatch = { ...pendingPatch, ...patch };
  clearTimeout(patchTimer);
  const flush = async () => {
    const toSend = pendingPatch;
    pendingPatch = {};
    try {
      const res = await app.callServerTool({ name: 'app_update_config', arguments: { patch: toSend } });
      if (res?.structuredContent) {
        applyState(res.structuredContent, false);
      }
    } catch (err) {
      showToast(`保存失败: ${err?.message || err}`);
    }
  };
  if (immediate) {
    flush();
  } else {
    patchTimer = setTimeout(flush, 120);
  }
}

function applyState(sc, updateThumbs = true) {
  if (!sc || !sc.config) return;
  const prevThumbs = appState?.thumbs || {};
  appState = sc;
  if (!updateThumbs || !sc.thumbs || Object.keys(sc.thumbs).length === 0) {
    appState.thumbs = { ...prevThumbs, ...(sc.thumbs || {}) };
  }
  renderAll();
}

function renderAll() {
  if (!appState) return;
  const { config, overlay, thumbs, videos, bgPresets, currentModelId, currentModelTier, currentModelLabel, tierMap } = appState;

  // 顶部服务状态
  const dot = $('svcDot');
  const txt = $('svcText');
  dot.classList.toggle('on', Boolean(overlay?.running));
  txt.textContent = overlay?.running ? `伴侣运行中 (PID ${overlay.pids?.[0] || ''})` : '伴侣未运行';

  // Tab 1 控件
  $('chkAutoTier').checked = Boolean(config.auto_follow_tier);
  $('chkCutin').checked = Boolean(config.cutin_enabled);
  $('chkMascot').checked = Boolean(config.mascot_enabled);
  $('chkMotion').checked = Boolean(config.mascot_motion);

  const mop = Math.round(Number(config.mascot_opacity ?? 0.68) * 100);
  $('rngMascotOp').value = String(mop);
  $('valMascotOp').textContent = `${mop}%`;

  const mh = Math.round(Number(config.mascot_height ?? 330));
  $('rngMascotH').value = String(mh);
  $('valMascotH').textContent = `${mh} px`;

  const mb = Math.round(Number(config.mascot_bottom_offset ?? 78));
  $('rngMascotBottom').value = String(mb);
  $('valMascotBottom').textContent = `${mb} px`;

  const mr = Math.round(Number(config.mascot_right_offset ?? 16));
  $('rngMascotRight').value = String(mr);
  $('valMascotRight').textContent = `${mr} px`;

  // 四档卡片
  const grid = $('tierGrid');
  grid.innerHTML = TIER_META.map((m) => {
    const isCur = config.current_tier === m.key;
    const thumb = thumbs?.[`tier_${m.key}`] || '';
    return `
      <div class="tier-card ${isCur ? 'active-tier' : ''}">
        <img class="tier-thumb" src="${thumb}" alt="${m.tag}" />
        <div class="tier-body">
          <div class="tier-head">
            <span class="tier-tag ${m.cls}">${m.tag}</span>
            <span class="muted">${m.label}</span>
          </div>
          <div class="tier-actions">
            <button class="btn btn-sm btn-primary" data-tier-act="demo" data-tier="${m.key}">试播</button>
            <button class="btn btn-sm" data-tier-act="pick" data-tier="${m.key}">换图</button>
            <button class="btn btn-sm" data-tier-act="reset" data-tier="${m.key}">还原</button>
          </div>
        </div>
      </div>
    `;
  }).join('');

  // 模型映射区
  const idMap = tierMap?.model_id_to_tier || {};
  const labelMap = tierMap?.model_id_to_label || {};
  const observed = tierMap?.observed_models || [];
  const allIds = Array.from(new Set([currentModelId, ...observed, ...Object.keys(idMap)].filter(Boolean)));

  $('curModelInfo').innerHTML = currentModelId
    ? `当前选中：<span class="mono" style="color:var(--accent-2);font-weight:700;">${currentModelId}</span> ${currentModelLabel ? `(${currentModelLabel})` : ''} → ${
        currentModelTier ? `<b>${currentModelTier.toUpperCase()}</b>` : '<b style="color:var(--gold)">未入库新模型（已静默防误播，请点击下方对应档位一键绑定）</b>'
      }`
    : '尚未检测到 Antigravity 模型状态文件';

  const listEl = $('modelBindList');
  listEl.innerHTML = allIds.slice(0, 12).map((mid) => {
    const bound = idMap[mid] || '';
    const lbl = labelMap[mid] || '';
    const isCur = mid === currentModelId;
    return `
      <div class="model-row" style="${isCur ? 'border:1px solid rgba(56,189,248,0.55);' : ''}">
        <div>
          <span class="mono" style="font-weight:700;">${mid}</span>
          ${isCur ? '<span class="tier-tag t-low" style="margin-left:6px;">当前</span>' : ''}
          ${lbl ? `<span class="muted" style="margin-left:6px;">${lbl}</span>` : ''}
        </div>
        <div style="display:flex;gap:4px;">
          ${TIER_META.map(
            (m) => `<button class="btn btn-sm ${bound === m.key ? 'btn-primary' : ''}" data-bind-mid="${mid}" data-bind-tier="${m.key}">${m.tag}</button>`
          ).join('')}
        </div>
      </div>
    `;
  }).join('');

  // Tab 2 开机动画
  $('chkBootEn').checked = config.boot_enabled !== false;
  $('chkBootMuted').checked = Boolean(config.boot_muted);

  const bcut = Number(config.boot_cutoff ?? 6.22);
  $('rngBootCut').value = String(bcut);
  $('valBootCut').textContent = `${bcut.toFixed(2)} s`;

  const bfade = Number(config.boot_fade_duration ?? 0.85);
  $('rngBootFade').value = String(bfade);
  $('valBootFade').textContent = `${bfade.toFixed(2)} s`;

  const curSrc = (config.boot_video_source || config.boot_video || '').toLowerCase();
  $('curVideoInfo').textContent = `当前开机视频：${config.boot_video_source || config.boot_video || '未设置'}`;

  const vList = $('videoList');
  vList.innerHTML = (videos || []).map((v) => {
    const sel = v.path.toLowerCase() === curSrc;
    return `
      <div class="video-item ${sel ? 'selected' : ''}">
        <div class="video-meta">
          <div class="video-name">${v.name}</div>
          <div class="video-sub">${v.group} · ${v.sizeMb} MB</div>
        </div>
        <button class="btn btn-sm ${sel ? 'btn-primary' : ''}" data-use-video="${encodeURIComponent(v.path)}">${sel ? '当前使用中' : '设为开机视频'}</button>
      </div>
    `;
  }).join('') || '<div class="muted">未扫描到视频，可点击右上角按钮浏览本机 .mp4</div>';

  // Tab 3 背景烙印
  $('chkBgEn').checked = Boolean(config.enabled);
  $('chkSparkles').checked = Boolean(config.sparkles);

  const bop = Math.round(Number(config.opacity ?? 0.14) * 100);
  $('rngBgOp').value = String(bop);
  $('valBgOp').textContent = `${bop}%`;
  $('selBgLayout').value = config.layout || 'imprint_full';
  $('curBgPath').textContent = `当前底图：${config.art || 'imprint_frame.png'}`;
  if (thumbs?.bg) $('bgPreview').src = thumbs.bg;

  const pRow = $('bgPresetRow');
  pRow.innerHTML = (bgPresets || []).map((p) => {
    const active = config.art === p.id;
    return `<button class="btn btn-sm ${active ? 'btn-primary' : ''}" data-bg-preset="${p.id}">${p.label}</button>`;
  }).join('');
}

// 绑定静态事件
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

$('chkAutoTier').addEventListener('change', (e) => queueConfigPatch({ auto_follow_tier: e.target.checked }, true));
$('chkCutin').addEventListener('change', (e) => queueConfigPatch({ cutin_enabled: e.target.checked }, true));
$('chkMascot').addEventListener('change', (e) => queueConfigPatch({ mascot_enabled: e.target.checked }, true));
$('chkMotion').addEventListener('change', (e) => queueConfigPatch({ mascot_motion: e.target.checked }, true));
$('chkBootEn').addEventListener('change', (e) => queueConfigPatch({ boot_enabled: e.target.checked }, true));
$('chkBootMuted').addEventListener('change', (e) => queueConfigPatch({ boot_muted: e.target.checked }, true));
$('chkBgEn').addEventListener('change', (e) => queueConfigPatch({ enabled: e.target.checked }, true));
$('chkSparkles').addEventListener('change', (e) => queueConfigPatch({ sparkles: e.target.checked }, true));
$('selBgLayout').addEventListener('change', (e) => queueConfigPatch({ layout: e.target.value }, true));

$('rngMascotOp').addEventListener('input', (e) => {
  $('valMascotOp').textContent = `${e.target.value}%`;
  queueConfigPatch({ mascot_opacity: Number(e.target.value) / 100 });
});
$('rngMascotH').addEventListener('input', (e) => {
  $('valMascotH').textContent = `${e.target.value} px`;
  queueConfigPatch({ mascot_height: Number(e.target.value) });
});
$('rngMascotBottom').addEventListener('input', (e) => {
  $('valMascotBottom').textContent = `${e.target.value} px`;
  queueConfigPatch({ mascot_bottom_offset: Number(e.target.value) });
});
$('rngMascotRight').addEventListener('input', (e) => {
  $('valMascotRight').textContent = `${e.target.value} px`;
  queueConfigPatch({ mascot_right_offset: Number(e.target.value) });
});
$('rngBootCut').addEventListener('input', (e) => {
  $('valBootCut').textContent = `${Number(e.target.value).toFixed(2)} s`;
  queueConfigPatch({ boot_cutoff: Number(e.target.value) });
});
$('rngBootFade').addEventListener('input', (e) => {
  $('valBootFade').textContent = `${Number(e.target.value).toFixed(2)} s`;
  queueConfigPatch({ boot_fade_duration: Number(e.target.value) });
});
$('rngBgOp').addEventListener('input', (e) => {
  $('valBgOp').textContent = `${e.target.value}%`;
  queueConfigPatch({ opacity: Number(e.target.value) / 100 });
});

async function triggerAction(action, msg) {
  try {
    const res = await app.callServerTool({ name: 'app_trigger_action', arguments: { action } });
    if (res?.structuredContent) applyState(res.structuredContent, false);
    if (msg) showToast(msg);
  } catch (err) {
    showToast(`操作失败: ${err?.message || err}`);
  }
}

$('btnRestart').addEventListener('click', () => triggerAction('restart_overlay', '已重启视觉伴侣'));
$('btnStop').addEventListener('click', () => triggerAction('stop_overlay', '已暂停视觉伴侣'));
$('btnDemoAll').addEventListener('click', () => triggerAction('demo_all', '开始连续演播四档进化'));
$('btnReplayBoot').addEventListener('click', () => triggerAction('replay_boot', '正在预览开机动画...'));

$('btnRefreshModel').addEventListener('click', async () => {
  const res = await app.callServerTool({ name: 'app_get_state', arguments: { include_thumbs: false } });
  if (res?.structuredContent) applyState(res.structuredContent, false);
  showToast('已刷新当前模型状态');
});

$('btnPickVideo').addEventListener('click', async () => {
  showToast('请在弹出的系统窗口选择 .mp4 视频...');
  const res = await app.callServerTool({ name: 'app_pick_file', arguments: { target: 'boot_video' } });
  if (res?.structuredContent && !res.structuredContent.cancelled) {
    applyState(res.structuredContent, true);
    showToast('开机视频、音轨与定格烙印帧已全部自动更新！');
  }
});

$('btnPickBg').addEventListener('click', async () => {
  showToast('请在弹出的系统窗口选择背景图片...');
  const res = await app.callServerTool({ name: 'app_pick_file', arguments: { target: 'bg_art' } });
  if (res?.structuredContent && !res.structuredContent.cancelled) {
    applyState(res.structuredContent, true);
    showToast('自定义背景图片已生效！');
  }
});

$('tierGrid').addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-tier-act]');
  if (!btn) return;
  const act = btn.dataset.tierAct;
  const tier = btn.dataset.tier;
  if (act === 'demo') {
    await triggerAction(`demo_${tier}`, `正在演播 ${tier.toUpperCase()} 形态`);
  } else if (act === 'pick') {
    showToast(`请选择新的 ${tier.toUpperCase()} 档立绘图片...`);
    const res = await app.callServerTool({ name: 'app_pick_file', arguments: { target: `tier_${tier}` } });
    if (res?.structuredContent && !res.structuredContent.cancelled) {
      applyState(res.structuredContent, true);
      showToast(`${tier.toUpperCase()} 立绘已替换并实时生效！`);
    }
  } else if (act === 'reset') {
    const res = await app.callServerTool({ name: 'app_reset_tier_image', arguments: { tier } });
    if (res?.structuredContent) applyState(res.structuredContent, true);
    showToast(`${tier.toUpperCase()} 已恢复默认立绘`);
  }
});

$('modelBindList').addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-bind-mid]');
  if (!btn) return;
  const mid = btn.dataset.bindMid;
  const tier = btn.dataset.bindTier;
  const res = await app.callServerTool({ name: 'app_bind_model', arguments: { model_id: mid, tier } });
  if (res?.structuredContent) applyState(res.structuredContent, false);
  showToast(`已绑定 ${mid} → ${tier.toUpperCase()}`);
});

$('videoList').addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-use-video]');
  if (!btn) return;
  const vpath = decodeURIComponent(btn.dataset.useVideo);
  btn.disabled = true;
  showToast('正在切换开机视频并自动提取音轨与定格帧...');
  try {
    const res = await app.callServerTool({ name: 'app_set_boot_video', arguments: { video_path: vpath } });
    if (res?.structuredContent) {
      applyState(res.structuredContent, true);
      showToast('开机视频切换完成！可点击「立即试播」体验');
    }
  } catch (err) {
    showToast(`切换失败: ${err?.message || err}`);
  } finally {
    btn.disabled = false;
  }
});

$('bgPresetRow').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-bg-preset]');
  if (!btn) return;
  queueConfigPatch({ art: btn.dataset.bgPreset }, true);
  showToast('已切换底层背景图片');
});

app.ontoolresult = (result) => {
  if (result?.structuredContent) {
    if (result.structuredContent.initialTab) {
      switchTab(result.structuredContent.initialTab);
    }
    applyState(result.structuredContent, false);
  }
};

app.onhostcontextchanged = (ctx) => {
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

async function init() {
  try {
    await app.connect();
    const ctx = app.getHostContext();
    if (ctx?.theme) applyDocumentTheme(ctx.theme);
    if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
    const res = await app.callServerTool({ name: 'app_get_state', arguments: { include_thumbs: true } });
    if (res?.structuredContent) {
      applyState(res.structuredContent, true);
    }
  } catch (err) {
    showToast(`面板初始化失败: ${err?.message || err}`);
  }
}

init();
