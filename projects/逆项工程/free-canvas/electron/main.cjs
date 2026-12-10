const { app, BrowserWindow, ipcMain, dialog, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const isSmokeTest = process.env.FREECANVAS_SMOKE_TEST === '1';

function getDataFile(name) {
  return path.join(app.getPath('userData'), name);
}

function readJsonFile(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    const text = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function writeJsonAtomic(filePath, data) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
}

function parseDataUrl(dataUrl) {
  const match = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(String(dataUrl || ''));
  if (!match) return null;
  const mime = match[1] || 'application/octet-stream';
  const isBase64 = Boolean(match[2]);
  const raw = match[3] || '';
  const buffer = isBase64
    ? Buffer.from(raw, 'base64')
    : Buffer.from(decodeURIComponent(raw), 'utf8');
  return { mime, buffer };
}

function replacePlaceholderDeep(value, placeholder, replacement) {
  if (typeof value === 'string') {
    return value === placeholder ? replacement : value.split(placeholder).join(replacement);
  }
  if (Array.isArray(value)) {
    return value.map((item) => replacePlaceholderDeep(item, placeholder, replacement));
  }
  if (value && typeof value === 'object') {
    const next = {};
    for (const [k, v] of Object.entries(value)) {
      next[k] = replacePlaceholderDeep(v, placeholder, replacement);
    }
    return next;
  }
  return value;
}

function guessMimeFromFilename(filename, fallbackMime) {
  const lower = String(filename || '').toLowerCase();
  if (lower.endsWith('.mp4')) return 'video/mp4';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.mov')) return 'video/quicktime';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.png')) return 'image/png';
  return fallbackMime || 'application/octet-stream';
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 60000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function registerIpcHandlers() {
  ipcMain.handle('workspace:load', async () => {
    return readJsonFile(getDataFile('workspace.json'));
  });

  ipcMain.handle('workspace:save', async (_event, data) => {
    const filePath = getDataFile('workspace.json');
    writeJsonAtomic(filePath, data);
    return { ok: true, path: filePath };
  });

  ipcMain.handle('settings:load', async () => {
    return readJsonFile(getDataFile('settings.json'));
  });

  ipcMain.handle('settings:save', async (_event, settings) => {
    const filePath = getDataFile('settings.json');
    writeJsonAtomic(filePath, settings);
    return { ok: true };
  });

  ipcMain.handle('backend:httpRequest', async (_event, req) => {
    try {
      const url = String(req?.url || '');
      if (!/^https?:\/\//i.test(url)) {
        return { ok: false, status: 0, error: '仅支持 http:// 或 https:// 地址' };
      }
      const method = String(req?.method || 'GET').toUpperCase();
      const headers = { ...(req?.headers || {}) };
      let body = req?.body;
      if (body !== undefined && body !== null && typeof body !== 'string') {
        body = JSON.stringify(body);
        if (!headers['Content-Type'] && !headers['content-type']) {
          headers['Content-Type'] = 'application/json';
        }
      }
      const res = await fetchWithTimeout(
        url,
        {
          method,
          headers,
          body: method === 'GET' || method === 'HEAD' ? undefined : body,
        },
        Number(req?.timeoutMs) || 90000
      );

      const responseType = req?.responseType || 'json';
      if (responseType === 'dataUrl') {
        const arrBuf = await res.arrayBuffer();
        const mime = res.headers.get('content-type') || 'application/octet-stream';
        const dataUrl = `data:${mime.split(';')[0]};base64,${Buffer.from(arrBuf).toString('base64')}`;
        return { ok: res.ok, status: res.status, data: dataUrl };
      }
      const text = await res.text();
      if (responseType === 'text') {
        return {
          ok: res.ok,
          status: res.status,
          data: text,
          error: res.ok ? undefined : `HTTP ${res.status}: ${text.slice(0, 300)}`,
        };
      }
      let parsed = text;
      try {
        parsed = text ? JSON.parse(text) : null;
      } catch {
        // Keep raw text when response is not valid JSON
      }
      return {
        ok: res.ok,
        status: res.status,
        data: parsed,
        error: res.ok ? undefined : `HTTP ${res.status}: ${typeof parsed === 'string' ? parsed.slice(0, 300) : JSON.stringify(parsed).slice(0, 300)}`,
      };
    } catch (err) {
      return {
        ok: false,
        status: 0,
        error: err && err.message ? err.message : String(err),
      };
    }
  });

  ipcMain.handle('backend:comfyRunWorkflow', async (_event, payload) => {
    try {
      const baseUrl = String(payload?.baseUrl || '').replace(/\/+$/, '');
      if (!/^https?:\/\//i.test(baseUrl)) {
        return { ok: false, error: '无效的 ComfyUI 服务地址，请先在设置中填写 http(s) 地址' };
      }
      let workflow = JSON.parse(JSON.stringify(payload?.workflow || {}));
      const uploads = Array.isArray(payload?.uploads) ? payload.uploads : [];

      for (const item of uploads) {
        if (!item?.dataUrl || !item?.placeholder) continue;
        const parsed = parseDataUrl(item.dataUrl);
        if (!parsed) continue;
        const form = new FormData();
        const blob = new Blob([parsed.buffer], { type: parsed.mime });
        const fileName = item.filename || `ref_${Date.now()}.png`;
        form.append('image', blob, fileName);
        form.append('overwrite', 'true');
        form.append('type', 'input');

        const uploadRes = await fetchWithTimeout(`${baseUrl}/upload/image`, {
          method: 'POST',
          body: form,
        }, 30000);
        if (!uploadRes.ok) {
          const msg = await uploadRes.text();
          return { ok: false, error: `上传参考图到 ComfyUI 失败 (${uploadRes.status}): ${msg.slice(0, 200)}` };
        }
        const uploadJson = await uploadRes.json();
        const uploadedPath = uploadJson.subfolder
          ? `${uploadJson.subfolder}/${uploadJson.name}`
          : uploadJson.name;
        workflow = replacePlaceholderDeep(workflow, item.placeholder, uploadedPath);
      }

      const clientId = crypto.randomUUID();
      const promptRes = await fetchWithTimeout(`${baseUrl}/prompt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: workflow, client_id: clientId }),
      }, 30000);

      const promptText = await promptRes.text();
      let promptJson = {};
      try {
        promptJson = JSON.parse(promptText);
      } catch {
        return { ok: false, error: `ComfyUI 返回非 JSON 响应: ${promptText.slice(0, 200)}` };
      }

      if (!promptRes.ok || !promptJson.prompt_id) {
        return {
          ok: false,
          error: `ComfyUI 提交任务失败 (${promptRes.status}): ${JSON.stringify(promptJson).slice(0, 300)}`,
        };
      }

      const promptId = promptJson.prompt_id;
      const deadline = Date.now() + (Number(payload?.timeoutMs) || 180000);
      let record = null;

      while (Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 1000));
        const histRes = await fetchWithTimeout(`${baseUrl}/history/${encodeURIComponent(promptId)}`, {}, 15000);
        if (!histRes.ok) continue;
        const histJson = await histRes.json();
        if (histJson && histJson[promptId]) {
          const item = histJson[promptId];
          if (item.status?.status_str === 'error') {
            return {
              ok: false,
              error: `ComfyUI 工作流执行报错: ${JSON.stringify(item.status?.messages || item.status).slice(0, 400)}`,
            };
          }
          const hasOutputs = item.outputs && Object.keys(item.outputs).length > 0;
          if (hasOutputs || item.status?.completed) {
            record = item;
            break;
          }
        }
      }

      if (!record) {
        return { ok: false, error: 'ComfyUI 任务轮询超时，请检查后端队列与显存日志' };
      }

      const outputs = [];
      for (const nodeOut of Object.values(record.outputs || {})) {
        const mediaItems = [
          ...(Array.isArray(nodeOut?.images) ? nodeOut.images.map((m) => ({ ...m, hintKind: 'image' })) : []),
          ...(Array.isArray(nodeOut?.gifs) ? nodeOut.gifs.map((m) => ({ ...m, hintKind: 'video' })) : []),
          ...(Array.isArray(nodeOut?.videos) ? nodeOut.videos.map((m) => ({ ...m, hintKind: 'video' })) : []),
        ];
        for (const item of mediaItems) {
          if (!item?.filename) continue;
          const qs = new URLSearchParams({
            filename: item.filename,
            subfolder: item.subfolder || '',
            type: item.type || 'output',
          });
          const viewRes = await fetchWithTimeout(`${baseUrl}/view?${qs.toString()}`, {}, 60000);
          if (!viewRes.ok) continue;
          const arrBuf = await viewRes.arrayBuffer();
          const headerMime = (viewRes.headers.get('content-type') || '').split(';')[0];
          const mime = guessMimeFromFilename(item.filename, headerMime);
          const dataUrl = `data:${mime};base64,${Buffer.from(arrBuf).toString('base64')}`;
          const kind = mime.startsWith('video/') || item.hintKind === 'video' ? 'video' : 'image';
          outputs.push({ kind, dataUrl, filename: item.filename });
        }
      }

      if (outputs.length === 0) {
        return { ok: false, error: 'ComfyUI 执行完成但未返回任何图片或视频输出节点' };
      }

      return { ok: true, outputs };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err) };
    }
  });

  ipcMain.handle('dialog:saveMedia', async (event, payload) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const defaultName = payload?.defaultName || `freecanvas-${Date.now()}.png`;
    const result = await dialog.showSaveDialog(win, {
      title: '保存生成结果到本地',
      defaultPath: path.join(app.getPath('downloads'), defaultName),
    });
    if (result.canceled || !result.filePath) {
      return { ok: false, canceled: true };
    }
    const parsed = parseDataUrl(payload?.dataUrl);
    if (!parsed) {
      return { ok: false, canceled: false };
    }
    fs.writeFileSync(result.filePath, parsed.buffer);
    return { ok: true, savedPath: result.filePath };
  });

  ipcMain.handle('dialog:exportProject', async (event, payload) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const result = await dialog.showSaveDialog(win, {
      title: '导出画布工程文件',
      defaultPath: path.join(app.getPath('documents'), payload?.defaultName || 'canvas-project.freecanvas.json'),
      filters: [{ name: 'FreeCanvas 工程文件', extensions: ['json'] }],
    });
    if (result.canceled || !result.filePath) {
      return { ok: false };
    }
    fs.writeFileSync(result.filePath, String(payload?.json || '{}'), 'utf8');
    return { ok: true, savedPath: result.filePath };
  });

  ipcMain.handle('dialog:importProject', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const result = await dialog.showOpenDialog(win, {
      title: '导入画布工程文件',
      properties: ['openFile'],
      filters: [{ name: 'FreeCanvas 工程文件', extensions: ['json'] }],
    });
    if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
      return { ok: false };
    }
    const filePath = result.filePaths[0];
    const json = fs.readFileSync(filePath, 'utf8');
    return { ok: true, json, filename: path.basename(filePath) };
  });
}

function setupMenu() {
  const template = [
    ...(process.platform === 'darwin'
      ? [{
          label: app.name,
          submenu: [
            { role: 'about', label: '关于 FreeCanvas' },
            { type: 'separator' },
            { role: 'quit', label: '退出 FreeCanvas' },
          ],
        }]
      : []),
    {
      label: '编辑',
      submenu: [
        { role: 'undo', label: '撤销' },
        { role: 'redo', label: '重做' },
        { type: 'separator' },
        { role: 'cut', label: '剪切' },
        { role: 'copy', label: '复制' },
        { role: 'paste', label: '粘贴' },
        { role: 'selectAll', label: '全选' },
      ],
    },
    {
      label: '视图',
      submenu: [
        { role: 'reload', label: '重新加载' },
        { role: 'toggleDevTools', label: '开发者工具' },
        { type: 'separator' },
        { role: 'resetZoom', label: '重置缩放' },
        { role: 'zoomIn', label: '放大' },
        { role: 'zoomOut', label: '缩小' },
        { role: 'togglefullscreen', label: '切换全屏' },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 1460,
    height: 920,
    minWidth: 1080,
    minHeight: 700,
    backgroundColor: '#0b0e14',
    title: 'FreeCanvas 自由无限画布工作台',
    show: !isSmokeTest,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  const smokeErrors = [];
  mainWindow.webContents.on('console-message', (arg1, arg2, arg3) => {
    const level = typeof arg1 === 'object' && arg1 !== null && 'level' in arg1 ? arg1.level : arg2;
    const msg = typeof arg1 === 'object' && arg1 !== null && 'message' in arg1 ? arg1.message : arg3;
    if (level === 'error' || level === 3) {
      smokeErrors.push(String(msg));
    }
  });
  mainWindow.webContents.on('render-process-gone', (_e, details) => {
    smokeErrors.push(`render-process-gone: ${details?.reason || 'unknown'}`);
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  if (isSmokeTest) {
    mainWindow.webContents.once('did-finish-load', async () => {
      const deadline = Date.now() + 10000;
      let result = { ok: false, title: '', nodeCount: 0, edgeCount: 0, errors: smokeErrors };
      while (Date.now() < deadline) {
        try {
          const probe = await mainWindow.webContents.executeJavaScript(`(() => {
            const ready = Boolean(document.querySelector('[data-testid="freecanvas-ready"]'));
            const flow = Boolean(document.querySelector('.react-flow'));
            const nodeCount = document.querySelectorAll('.react-flow__node').length;
            const edgeCount = document.querySelectorAll('.react-flow__edge').length;
            return { ready, flow, nodeCount, edgeCount, title: document.title };
          })()`);
          result = {
            ok: Boolean(probe.ready && probe.flow && probe.nodeCount >= 3 && smokeErrors.length === 0),
            title: probe.title,
            nodeCount: probe.nodeCount,
            edgeCount: probe.edgeCount,
            errors: smokeErrors,
          };
          if (probe.ready && probe.flow && probe.nodeCount >= 3) {
            break;
          }
        } catch (err) {
          smokeErrors.push(String(err));
        }
        await new Promise((r) => setTimeout(r, 250));
      }
      if (process.env.FREECANVAS_SMOKE_OUT) {
        fs.writeFileSync(process.env.FREECANVAS_SMOKE_OUT, JSON.stringify(result, null, 2), 'utf8');
      }
      console.log(JSON.stringify(result));
      app.exit(result.ok ? 0 : 1);
    });
  }
}

app.whenReady().then(() => {
  setupMenu();
  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
