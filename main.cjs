/**
 * Whetstone Presenter: the presenter from whetstonebible.com in its own program,
 * so a church can install it, open it from the desktop, and have the front screen
 * land on the projector by itself.
 *
 * The presenter itself is the website's, saved on this computer after the first
 * start, so it works with no internet and is kept up to date by the page. This file
 * only does what a browser tab can't: find the screens, fill them, put them back after a
 * cable comes loose, keep the computer awake, and not close by accident.
 */
const { app, BrowserWindow, Menu, dialog, powerSaveBlocker, screen, session, shell, systemPreferences } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { displayFor, viewOf } = require('./places.cjs');

// Another address is for the tests only. The installed program always opens ours.
const START = (!app.isPackaged && process.env.WHETSTONE_URL) || 'https://whetstonebible.com/present';
const HOME = new URL(START).origin;
const MAC = process.platform === 'darwin';

// Pretend screens, for the tests only. Never in the installed program.
const pretend = () => (!app.isPackaged && process.env.WHETSTONE_SCREENS ? JSON.parse(fs.readFileSync(process.env.WHETSTONE_SCREENS, 'utf8')) : null);
const displays = () => pretend() ?? screen.getAllDisplays();

/** @type {BrowserWindow | null} */
let booth = null;
/** view -> { win, displayId } */
const screens = new Map();
let awake = null;
let closing = false;

// Sound has to keep being read while the booth is behind another window.
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.setAppUserModelId('com.whetstonebible.presenter');

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if (!booth) return;
    if (booth.isMinimized()) booth.restore();
    booth.focus();
  });
  app.whenReady().then(start);
}

const PAGE = { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, spellcheck: true };

function start() {
  permissions();
  Menu.setApplicationMenu(menu());
  openBooth();
  screen.on('display-removed', settle);
  screen.on('display-added', () => setTimeout(settle, 1500)); // the projector needs a moment
  screen.on('display-metrics-changed', settle);
  updates();
}

function openBooth() {
  const workArea = pretend()?.[0].bounds ?? screen.getPrimaryDisplay().workArea;
  booth = new BrowserWindow({
    width: Math.min(1500, workArea.width), height: Math.min(950, workArea.height),
    minWidth: 900, minHeight: 600, title: 'Whetstone Presenter', backgroundColor: '#0b0b0b', show: false,
    icon: path.join(__dirname, 'build', 'icon.png'), webPreferences: PAGE,
  });
  booth.once('ready-to-show', () => booth?.show());
  booth.on('page-title-updated', (e) => e.preventDefault());
  booth.on('close', (e) => { if (!mayClose()) e.preventDefault(); });
  booth.on('closed', () => {
    booth = null; closing = false;
    for (const { win } of screens.values()) if (!win.isDestroyed()) win.destroy();
    if (!MAC) app.quit();
  });
  guard(booth, () => booth?.loadFile(path.join(__dirname, 'offline.html'), { query: { to: START } }));
  // The page asks "leave?" in a browser. Here the question above does that job, and
  // without this the window would refuse to close and say nothing.
  booth.webContents.on('will-prevent-unload', (e) => e.preventDefault());
  booth.webContents.setWindowOpenHandler(({ url }) => {
    const view = viewOf(url, HOME);
    if (view) { openScreen(view, url); return { action: 'deny' }; }
    outside(url);
    return { action: 'deny' };
  });
  booth.loadURL(START);
}

/** Quit, ⌘Q and the window's own button all ask, while anything is on the screens. */
function mayClose() {
  if (closing || !booth || screens.size === 0) return true;
  closing = dialog.showMessageBoxSync(booth, {
    type: 'question', buttons: ['Keep it open', 'Close everything'], defaultId: 0, cancelId: 0,
    message: 'Close the presenter?', detail: 'This also takes down what’s on your church’s screens.',
  }) === 1;
  return closing;
}
// Before any window closes. Otherwise Quit takes the church's screens down first and asks after.
app.on('before-quit', (e) => { if (!mayClose()) e.preventDefault(); });

/** Pages stay ours; anything else opens in the person's own browser. `lost`: what
 *  to do when a page can't be opened. */
function guard(win, lost) {
  const stay = (e, url) => {
    let ours = false;
    try { ours = new URL(url).origin === HOME; } catch { /* not an address */ }
    if (!ours) { e.preventDefault(); outside(url); }
  };
  win.webContents.on('will-navigate', stay);
  // A page of ours that sends people somewhere else doesn't get to do it in here.
  win.webContents.on('will-redirect', stay);
  win.webContents.on('input-event', (_e, i) => { if (/^(mouseDown|keyDown|rawKeyDown|touchEnd|gestureTap)$/.test(i.type)) pressed = Date.now(); });
  // A page that crashes comes back by itself; what was on the screens is kept.
  win.webContents.on('render-process-gone', (_e, d) => { if (d.reason !== 'clean-exit') setTimeout(() => !win.isDestroyed() && win.reload(), 500); });
  win.webContents.on('did-fail-load', (_e, code, _d, _url, main) => {
    if (main && code !== -3) lost();
  });
}
/** When someone last pressed something. Links open because a person pressed one, not by themselves. */
let pressed = 0;
function outside(url) {
  if (/^(https|mailto):/i.test(url) && Date.now() - pressed < 3000) void shell.openExternal(url);
}

/* ── the church's screens ────────────────────────────────────────────────── */

const boothDisplay = () => pretend()?.[0].id ?? screen.getDisplayMatching(booth.getBounds()).id;
const taken = (but) => Object.fromEntries([...screens].filter(([v]) => v !== but).map(([v, s]) => [v, s.displayId]));

function openScreen(view, url) {
  const old = screens.get(view);
  if (old && !old.win.isDestroyed()) { place(view); if (!old.displayId) old.win.focus(); return; }
  const win = new BrowserWindow({
    width: 1280, height: 720, show: false, backgroundColor: '#000000', autoHideMenuBar: true,
    title: { front: 'Front screen', notes: 'Notes screen', pastor: 'Pastor’s screen', stream: 'Words for the livestream' }[view],
    icon: path.join(__dirname, 'build', 'icon.png'), webPreferences: PAGE,
  });
  win.setMenuBarVisibility(false);
  screens.set(view, { win, displayId: null });
  // The church never sees "connect to the internet". The screen stays black and tries again.
  guard(win, () => {
    void win.loadURL('data:text/html,<body style="background:%23000">').catch(() => undefined);
    setTimeout(() => { if (!win.isDestroyed()) void win.loadURL(url).catch(() => undefined); }, 3000);
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.on('closed', () => { screens.delete(view); wake(); });
  win.once('ready-to-show', () => { if (!win.isDestroyed()) place(view); });
  win.loadURL(url);
  wake();
}

/** Puts a screen where it belongs: filling its projector, or a small window if there isn't one. */
function place(view) {
  const s = screens.get(view);
  if (!s || s.win.isDestroyed() || !booth) return;
  const to = displayFor(view, displays(), boothDisplay(), taken(view));
  if (to) {
    if (s.displayId === to.id && fills(s.win, to)) return;
    fill(s.win, false);
    s.win.setBounds(to.bounds);
    s.win.showInactive();
    fill(s.win, true);
    s.displayId = to.id;
    booth.focus();
    return;
  }
  // No screen for it (or its cable came out): never leave it covering the controls.
  const was = s.displayId;
  s.displayId = null;
  if (was !== null || !s.win.isVisible()) {
    fill(s.win, false);
    const near = displays().find((d) => d.id === boothDisplay());
    const a = near?.workArea ?? near?.bounds ?? screen.getPrimaryDisplay().workArea;
    // The livestream's is read by another program, so it's as big as the video it goes in.
    const w = Math.min(view === 'stream' ? 1280 : 640, a.width), h = Math.round((w * 9) / 16);
    s.win.setBounds({ x: a.x + a.width - w - 24, y: a.y + a.height - h - 24, width: w, height: h });
    s.win.showInactive();
    booth.focus();
  }
}
const fill = (win, on) => (MAC ? win.setSimpleFullScreen(on) : win.setFullScreen(on));
const fills = (win, d) => { const b = win.getBounds(); return b.width >= d.bounds.width && b.height >= d.bounds.height && b.x === d.bounds.x; };

let settling;
/** A cable went in or came out. */
function settle() {
  clearTimeout(settling);
  settling = setTimeout(() => {
    const here = displays().map((d) => d.id);
    for (const s of screens.values()) if (s.displayId !== null && !here.includes(s.displayId)) s.gone = true;
    // The front screen chooses first.
    for (const view of ['front', 'notes', 'pastor', 'stream']) {
      const s = screens.get(view);
      if (!s) continue;
      if (s.gone || s.displayId === null) { delete s.gone; place(view); }
      else {
        const d = displays().find((x) => x.id === s.displayId);
        if (d && !fills(s.win, d)) { s.win.setBounds(d.bounds); fill(s.win, true); }
      }
    }
  }, 400);
}

/** No screen saver and no sleep while anything is up. */
function wake() {
  if (screens.size > 0 && awake === null) awake = powerSaveBlocker.start('prevent-display-sleep');
  else if (screens.size === 0 && awake !== null) { powerSaveBlocker.stop(awake); awake = null; }
}

/* ── what the page may use ───────────────────────────────────────────────── */

const MAY = new Set(['fullscreen', 'window-management', 'screen-wake-lock', 'persistent-storage', 'clipboard-sanitized-write', 'speaker-selection']);
function permissions() {
  const s = session.defaultSession;
  // Straight to Downloads, which is where the page says it is.
  s.on('will-download', (_e, item) => {
    const { name, ext } = path.parse(path.basename(item.getFilename()));
    const at = (n) => path.join(app.getPath('downloads'), `${name}${n ? ` (${n})` : ''}${ext}`);
    let n = 0;
    while (fs.existsSync(at(n))) n += 1;
    item.setSavePath(at(n));
  });
  const ours = (url) => { try { return new URL(url).origin === HOME; } catch { return false; } };
  s.setPermissionCheckHandler((_wc, what, origin, d) => ours(origin) && (MAY.has(what) || (what === 'media' && d.mediaType !== 'video')));
  s.setPermissionRequestHandler(async (_wc, what, done, d) => {
    if (!ours(d.requestingUrl)) return done(false);
    if (what !== 'media') return done(MAY.has(what));
    if ((d.mediaTypes ?? []).includes('video')) return done(false);
    if (!MAC) return done(true);
    done(await systemPreferences.askForMediaAccess('microphone').catch(() => false));
  });
  s.setUserAgent(`${s.getUserAgent().replace(/ (Electron|WhetstonePresenter|whetstone-presenter)\/\S+/g, '')} WhetstonePresenter/${app.getVersion()}`);
}

/* ── menu, updates ───────────────────────────────────────────────────────── */

function menu() {
  const site = (p) => () => shell.openExternal(`https://whetstonebible.com${p}`);
  return Menu.buildFromTemplate([
    ...(MAC ? [{ role: 'appMenu' }] : [{ label: 'File', submenu: [{ role: 'quit' }] }]),
    { role: 'editMenu' },
    { label: 'View', submenu: [
      { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' },
      { label: 'Reload the presenter', click: () => booth?.loadURL(START) },
      { role: 'togglefullscreen' },
    ] },
    { role: 'windowMenu' },
    { role: 'help', submenu: [
      { label: 'How it works', click: site('/presenter') },
      { label: 'Privacy', click: site('/privacy') },
      ...(MAC ? [] : [{ label: 'About', click: () => dialog.showMessageBox({ message: 'Whetstone Presenter', detail: `Version ${app.getVersion()}` }) }]),
    ] },
  ]);
}

/**
 * Fetched quietly, put in place the next time it's closed. Never in the middle of a
 * service. Only on a Mac, where the new version's signature is checked against this
 * one's. Windows gets its updates from the Microsoft Store. The presenter's own page,
 * which is nearly all of it, keeps itself up to date everywhere.
 */
function updates() {
  if (!app.isPackaged || !MAC) return;
  try {
    const { autoUpdater } = require('electron-updater');
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.on('error', () => undefined);
    void autoUpdater.checkForUpdates().catch(() => undefined);
  } catch { /* no updater in this build */ }
}
