const { app, BrowserWindow, ipcMain, dialog, Menu, shell } = require('electron');
const { spawn } = require('node:child_process');
const { copyFile, mkdir } = require('node:fs/promises');
const { existsSync } = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const { pathToFileURL } = require('node:url');
const { createVault } = require('./vault.cjs');

let sidecar;
let vault;
// Sidecar methods whose params carry connection credentials, filled in from the vault.
const CREDENTIAL_METHODS = new Set(['connection:connect', 'connection:test']);
let nextRequestId = 1;
const pending = new Map();
// Slightly above the sidecar's own 60s statement timeout so a stuck request always surfaces an error.
const REQUEST_TIMEOUT_MS = Number(process.env.QUERY_PETRUZ_REQUEST_TIMEOUT_MS) || 90_000;

function sidecarCommand() {
    if (!app.isPackaged) {
        return {
            command: process.platform === 'win32' ? 'gradlew.bat' : './gradlew',
            args: ['--quiet', 'runSidecar'],
            cwd: path.join(__dirname, '..'),
        };
    }
    const javaExecutable = process.platform === 'win32'
        ? path.join(process.resourcesPath, 'sidecar', 'runtime', 'bin', 'java.exe')
        : path.join(process.resourcesPath, 'sidecar', 'runtime', 'bin', 'java');
    return {
        command: process.env.QUERY_PETRUZ_JAVA || javaExecutable,
        args: ['-jar', path.join(process.resourcesPath, 'sidecar', 'query-petruz-sidecar.jar')],
        cwd: app.getPath('userData'),
    };
}

function startSidecar() {
    const sidecarProcess = sidecarCommand();
    sidecar = spawn(sidecarProcess.command, sidecarProcess.args, {
        cwd: sidecarProcess.cwd,
        stdio: ['pipe', 'pipe', 'pipe'],
        env: { ...process.env, QUERY_PETRUZ_DRIVERS_DIR: path.join(app.getPath('userData'), 'drivers') },
    });
    readline.createInterface({ input: sidecar.stdout }).on('line', (line) => {
        let response;
        try {
            response = JSON.parse(line);
        } catch (_) {
            // Gradle/JVM startup logs are expected on stdout in dev mode; only warn if it looks
            // like a truncated/malformed protocol message so real issues aren't silently lost.
            if (!app.isPackaged && line.trimStart().startsWith('{')) console.warn(`[sidecar] Failed to parse line as JSON: ${line}`);
            return;
        }
        const request = pending.get(response.id);
        if (!request) return;
        pending.delete(response.id);
        response.error ? request.reject(new Error(response.error)) : request.resolve(response.result);
    });
    sidecar.stderr.on('data', (data) => console.error(`[sidecar] ${data}`));
    sidecar.on('error', (error) => {
        dialog.showErrorBox('l.s.d.b sidecar failed to start', `${error.message}\n\nThe packaged app includes a Java runtime. In development, install Java 21 or set QUERY_PETRUZ_JAVA to a Java executable.`);
    });
    sidecar.on('exit', () => {
        for (const request of pending.values()) request.reject(new Error('Database sidecar stopped.'));
        pending.clear();
    });
}

async function importJdbcDriver() {
    const selection = await dialog.showOpenDialog({
        title: 'Import JDBC driver',
        properties: ['openFile'],
        filters: [{ name: 'JDBC driver', extensions: ['jar'] }],
    });
    if (selection.canceled) return { canceled: true };

    const driversDirectory = path.join(app.getPath('userData'), 'drivers');
    await mkdir(driversDirectory, { recursive: true });
    const source = selection.filePaths[0];
    const parsed = path.parse(source);
    let destination = path.join(driversDirectory, parsed.base);
    let suffix = 1;
    while (existsSync(destination)) destination = path.join(driversDirectory, `${parsed.name}-${suffix++}${parsed.ext}`);
    await copyFile(source, destination);
    await invoke('drivers:reload');
    return { fileName: path.basename(destination), directory: driversDirectory };
}

function invoke(method, params) {
    return new Promise((resolve, reject) => {
        const id = nextRequestId++;
        const timeout = setTimeout(() => {
            pending.delete(id);
            reject(new Error(`Sidecar request "${method}" timed out after ${REQUEST_TIMEOUT_MS}ms.`));
        }, REQUEST_TIMEOUT_MS);
        pending.set(id, {
            resolve: (result) => { clearTimeout(timeout); resolve(result); },
            reject: (error) => { clearTimeout(timeout); reject(error); },
        });
        sidecar.stdin.write(`${JSON.stringify({ id, method, params })}\n`);
    });
}

const isMac = process.platform === 'darwin';
const TITLE_BAR_HEIGHT = 40;
// Must match --surface-1 / --fg-muted / --surface-0 in renderer/src/index.css
const THEME_CHROME = {
    dark: { color: '#16171d', symbolColor: '#9a9ca8', background: '#0f1014' },
    light: { color: '#f6f6f8', symbolColor: '#5c5e6a', background: '#ffffff' },
};
let mainWindow;
let currentTheme = 'dark';

// --- Navigation / IPC hardening -------------------------------------------------------
// The renderer is the only page allowed to run inside the app windows: it is the only one
// that may talk to the sidecar through the preload bridge.
const developmentUrl = process.env.ELECTRON_RENDERER_URL || 'http://localhost:5173';
const rendererIndexPath = () => path.join(app.getAppPath(), 'dist', 'renderer', 'index.html');

function isTrustedRendererUrl(rawUrl) {
    let url;
    try { url = new URL(rawUrl); } catch { return false; }
    if (app.isPackaged) {
        const index = pathToFileURL(rendererIndexPath());
        return url.protocol === 'file:' && url.pathname === index.pathname;
    }
    return url.origin === new URL(developmentUrl).origin;
}

// Links (e.g. in Markdown comments) open in the system browser, never inside the app.
function openExternalSafely(rawUrl) {
    try {
        const { protocol } = new URL(rawUrl);
        if (protocol === 'https:' || protocol === 'http:' || protocol === 'mailto:') shell.openExternal(rawUrl);
    } catch { /* ignore malformed URLs */ }
}

function isTrustedSender(event) {
    return Boolean(event.senderFrame) && isTrustedRendererUrl(event.senderFrame.url);
}

app.on('web-contents-created', (_, contents) => {
    contents.setWindowOpenHandler(({ url }) => {
        openExternalSafely(url);
        return { action: 'deny' };
    });
    contents.on('will-navigate', (event, url) => {
        if (isTrustedRendererUrl(url)) return;
        event.preventDefault();
        openExternalSafely(url);
    });
    contents.on('will-attach-webview', (event) => event.preventDefault());
});

function sendMenuAction(action) {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('query-petruz:menu-action', action);
}

// Native application menu (macOS only). Every item just forwards an action id to the
// renderer, which maps it onto the same handlers used by the in-app menu bar.
function buildMacMenu() {
    const item = (label, action, extra = {}) => ({ label, click: () => sendMenuAction(action), ...extra });
    // Shortcut shown in the menu but handled by the renderer (works inside the SQL editor too)
    const shortcut = (label, action, accelerator) => item(label, action, { accelerator, registerAccelerator: false });
    const template = [
        {
            label: 'l.s.d.b',
            submenu: [
                item('About l.s.d.b', 'about'),
                { type: 'separator' },
                item('Settings…', 'settings', { accelerator: 'Cmd+,' }),
                { type: 'separator' },
                { role: 'services' },
                { type: 'separator' },
                { role: 'hide' },
                { role: 'hideOthers' },
                { role: 'unhide' },
                { type: 'separator' },
                { role: 'quit' },
            ],
        },
        {
            label: 'File',
            submenu: [
                shortcut('Execute Query', 'execute', 'Cmd+Return'),
                shortcut('Save Query', 'save-query', 'Cmd+S'),
                { type: 'separator' },
                item('Open Library…', 'open-library'),
                item('Save Library…', 'save-library'),
                { type: 'separator' },
                { role: 'close' },
            ],
        },
        { role: 'editMenu' },
        {
            label: 'Connection',
            submenu: [
                item('New Connection…', 'new-connection'),
                item('Import JDBC Driver…', 'import-driver'),
                { type: 'separator' },
                item('Load Connections…', 'load-connections'),
                item('Save Connections…', 'save-connections'),
            ],
        },
        {
            label: 'View',
            submenu: [
                shortcut('Command Palette…', 'command-palette', 'Cmd+K'),
                shortcut('Filter Results', 'focus-filter', 'Cmd+F'),
                { type: 'separator' },
                shortcut('Toggle Sidebar', 'toggle-sidebar', 'Cmd+B'),
                item('Toggle Editor', 'toggle-editor'),
                { type: 'separator' },
                { role: 'reload' },
                { role: 'toggleDevTools' },
                { type: 'separator' },
                { role: 'togglefullscreen' },
            ],
        },
        { role: 'windowMenu' },
    ];
    Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function applyTheme(theme) {
    if (!THEME_CHROME[theme]) return;
    currentTheme = theme;
    if (!isMac && mainWindow && !mainWindow.isDestroyed()) {
        const { color, symbolColor } = THEME_CHROME[theme];
        mainWindow.setTitleBarOverlay?.({ color, symbolColor, height: TITLE_BAR_HEIGHT });
    }
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.setBackgroundColor(THEME_CHROME[theme].background);
}

function createWindow() {
    const iconPath = path.join(__dirname, '..', 'pictures', 'icon.png');
    if (process.platform === 'darwin' && app.dock) {
        app.dock.setIcon(iconPath);
    }
    const window = new BrowserWindow({
        title: 'l.s.d.b',
        width: 1440,
        height: 920,
        minWidth: 1000,
        minHeight: 700,
        autoHideMenuBar: true,
        show: false,
        icon: iconPath,
        backgroundColor: THEME_CHROME[currentTheme].background,
        // Title bar integrated with the app toolbar (40px)
        ...(isMac
            ? { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 14, y: 13 } }
            : {
                titleBarStyle: 'hidden',
                titleBarOverlay: { color: THEME_CHROME[currentTheme].color, symbolColor: THEME_CHROME[currentTheme].symbolColor, height: TITLE_BAR_HEIGHT },
            }),
        webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false },
    });
    mainWindow = window;
    window.setMenuBarVisibility(false);
    // On some Linux window managers/compositors a freshly created window is shown but never
    // granted real OS keyboard focus (WM "focus stealing prevention"), so keystrokes keep going
    // to whatever app had focus before (e.g. the IDE) until the user alt-tabs away and back.
    // Force focus repeatedly across the window lifecycle to work around this.
    const forceFocus = () => {
        if (window.isDestroyed()) return;
        app.focus({ steal: true });
        window.focus();
        window.webContents.focus();
    };
    window.once('ready-to-show', () => {
        window.show();
        forceFocus();
        // Some WMs only honor the focus request once the window has actually been mapped.
        setTimeout(forceFocus, 300);
        // As a last resort, replicate what actually fixes it manually (alt-tab away and back):
        // briefly minimize/restore the window so the WM is forced to hand it real input focus.
        setTimeout(() => {
            if (window.isDestroyed()) return;
            window.minimize();
            window.restore();
            forceFocus();
        }, 600);
    });
    window.webContents.once('did-finish-load', forceFocus);
    window.webContents.on('did-fail-load', (_, errorCode, errorDescription, validatedURL) => {
        console.error(`[renderer] Failed to load ${validatedURL}: [${errorCode}] ${errorDescription}`);
    });
    window.webContents.on('before-input-event', (_, input) => {
        if (input.key === 'F12' || (input.control && input.shift && input.key.toLowerCase() === 'i') || (input.meta && input.alt && input.key.toLowerCase() === 'i')) {
            window.webContents.toggleDevTools();
        }
    });
    if (app.isPackaged) window.loadFile(rendererIndexPath());
    else window.loadURL(developmentUrl);
}

app.whenReady().then(() => {
    startSidecar();
    vault = createVault(app.getPath('userData'));
    ipcMain.handle('query-petruz:invoke', (event, method, params) => {
        if (!isTrustedSender(event)) throw new Error('Untrusted sender.');
        return invoke(method, CREDENTIAL_METHODS.has(method) ? vault.withSecrets(params) : params);
    });
    const vaultActions = {
        status: () => vault.status(),
        create: (master, remember) => vault.create(master, remember),
        unlock: (master, remember) => vault.unlock(master, remember),
        reset: () => vault.reset(),
        setSecrets: (id, values) => vault.setSecrets(id, values),
        deleteSecrets: (id) => vault.deleteSecrets(id),
        savedFlags: (ids) => vault.savedFlags(ids),
        exportSecrets: (ids, password) => vault.exportSecrets(ids, password),
        importSecrets: (box, password) => vault.importSecrets(box, password),
        pruneSecrets: (ids) => vault.pruneSecrets(ids),
        changeMaster: (current, next) => vault.changeMaster(current, next),
        setRemembered: (remember) => vault.setRemembered(remember),
    };
    ipcMain.handle('query-petruz:vault', (event, action, ...args) => {
        if (!isTrustedSender(event)) throw new Error('Untrusted sender.');
        if (!Object.hasOwn(vaultActions, action)) throw new Error('Unsupported vault action.');
        return vaultActions[action](...args);
    });
    ipcMain.handle('query-petruz:import-jdbc-driver', (event) => {
        if (!isTrustedSender(event)) throw new Error('Untrusted sender.');
        return importJdbcDriver();
    });
    ipcMain.on('query-petruz:set-theme', (event, theme) => {
        if (isTrustedSender(event)) applyTheme(theme);
    });
    if (isMac) buildMacMenu();
    createWindow();
});
app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => sidecar?.kill());