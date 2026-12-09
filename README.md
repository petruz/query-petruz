# l.s.d.b

l.s.d.b is a single-user desktop client for DBA database troubleshooting. It uses an Electron/React user interface derived from l.s.d.b and a private Kotlin/JDBC sidecar. The renderer communicates with that sidecar over standard input/output only: there is no HTTP server, browser-exposed endpoint, or local API port.

## Capabilities

- Executes arbitrary SQL on the currently connected database (PostgreSQL, Oracle, MySQL and any database with a JDBC driver).
- Uses a maximum of 10,000 returned rows and a 60-second JDBC statement timeout by default.
- Results grid with real `NULL` values, type-aware sorting, text filter, and columns that can be moved and resized (the layout resets when another query is selected).
- Exports results to CSV (protected from spreadsheet formula injection), Excel, and PDF.
- Several named charts per query, picked from the **Chart** menu at the top right of the results; one can open by default when the query is selected. Chart types: line, area, stacked area, bar, pie, doughnut, polar area, and gauge. Charts export to PNG and PDF (a gauge chart exports every gauge).
- Provides a multi-level query tree with folders, saved SQL queries, comments, and charts; imports and exports it as JSON.
- Connection passwords are encrypted in a vault protected by a master password.
- Imports and exports JDBC/SSH connection profiles as JSON; passwords are included only on request, encrypted with an export password.
- Supports SSH local port forwarding with required `known_hosts` verification.
- Dark and light themes with five accent colours, a command palette (Cmd/Ctrl+K), and keyboard shortcuts.

## Requirements

- JDK 21 for development and packaging.
- Node.js 24+ and npm. The GitHub Actions packaging workflow also uses Node.js 24.
- No system Gradle installation is required. The npm scripts call the committed Gradle Wrapper internally when they need to build or test the Kotlin sidecar.
- A trusted JDBC driver JAR for the target database, imported from the application menu.
- For SSH: the target fingerprint must be in `$HOME/.ssh/known_hosts`; private key authentication is preferred.

Installed packages include a minimal Java 21 runtime generated with `jlink`, so target machines do not need Java installed. In development, the app still uses the local JDK through Gradle. Set `QUERY_PETRUZ_JAVA` only for development troubleshooting or to override the embedded runtime deliberately.

For normal development and packaging, use the npm commands below. You do not need to run `gradlew` directly unless you are debugging the Kotlin sidecar itself.

## Run

```bash
cd query-petruz
npm install
npm run dev
```

## JDBC drivers

Use **Connection > Import JDBC Driver...** and select a trusted `.jar` file. l.s.d.b copies it to its private user-data directory and immediately reloads the sidecar, so restarting the application is not necessary. Open a new connection afterward to refresh the driver list.

The folder is managed by Electron and is operating-system specific: on Linux it is normally `~/.config/query-petruz/drivers`; Windows and macOS use their standard application-data locations. The project-local `drivers/` directory is retained only as a development fallback. Both locations exclude `*.jar` through `.gitignore`, so drivers are never committed with the source. A JDBC driver is executable code: only import JARs downloaded from a trusted vendor or repository.

Build the renderer and sidecar without creating an installer:

```bash
npm run build
```

This command runs both the React/Vite build and the Kotlin sidecar build, including the embedded Java runtime.

Create a native installer for the current operating system:

```bash
npm run dist
```

Create platform-specific installers:

```bash
npm run dist:linux   # AppImage and deb, run on Linux
npm run dist:win     # NSIS installer and portable exe, run on Windows
npm run dist:mac     # dmg, run on macOS
```

Installer output is written to `release/`. Cross-platform packaging should be performed natively on each OS; the included GitHub Actions workflow runs a Linux, Windows, and macOS matrix and uploads the generated installers as artifacts.

On macOS, the build process automatically includes `NSLocalNetworkUsageDescription` in `Info.plist` and executes an `afterPack` hook ([scripts/after-pack.cjs](file:///Users/petruz/git-repo/query-petruz/scripts/after-pack.cjs)) to unify the ad-hoc signatures of the Electron app and the embedded Java sidecar runtime, ensuring compatibility with macOS Local Network Privacy (NECP). For unsigned downloads, remove the Gatekeeper quarantine flag once after dragging to `/Applications`:

```bash
xattr -cr "/Applications/l.s.d.b.app"
```

Run tests:

```bash
npm run test:sidecar
```

This command also uses the Gradle Wrapper internally.

The packaging workflow is defined in `.github/workflows/package.yml`. It builds native installers on each operating system using GitHub Actions: Linux produces `.AppImage` and `.deb`, Windows produces an NSIS installer `.exe` and a portable `.exe`, and macOS produces a `.dmg`.

## Basic use

1. At start-up, enter the master password that unlocks the saved connection passwords. **Settings > Security** can remember it on this computer (stored with the operating-system keychain through Electron `safeStorage`) or change it.
2. Create a connection with **Connection > New Connection…** and select it in the sidebar. Connecting replaces and closes the previous session, if present.
3. Write SQL in the editor and execute it (**Execute**, or Cmd/Ctrl+Enter).
4. Save the SQL in the query tree (Cmd/Ctrl+S). Right-click a tree node to rename it, delete it, edit its comment, or create a chart.
5. Use the **Grid / Chart** control above the results to switch view; the **Chart** menu lists the query's charts and offers **New chart…** and **Edit / delete**.
6. Export results or the current chart from the buttons in the results footer.
7. Use **File > Open Library… / Save Library…** for the query tree and **Connection > Load Connections… / Save Connections…** for connection profiles.

Keyboard shortcuts (Cmd on macOS, Ctrl elsewhere): Enter execute, S save query, K command palette, F filter results, B toggle sidebar, `,` settings (macOS).

## JSON formats

The query library stores `version` and `nodes`: folders (with nested `children`) and queries with their name, SQL, comment and `charts`. Each chart is `{ id, name, type, xColumn, yColumns, showTitle, defaultToChart, gaugeMax }`. Older libraries with a single `chartConfig` are still read and are converted the first time a chart of that query is saved.

Connection profiles are stored in the local application data with their passwords encrypted in the vault. An exported profile file contains passwords only if you choose so at export time, and then they are encrypted with the export password you enter; it is asked again on import.

## SSH profiles

The current domain model supports an optional `ssh` object in a connection profile:

```json
{
  "name": "Production through bastion",
  "jdbcUrl": "jdbc:postgresql://db.internal:5432/app",
  "username": "dba",
  "ssh": {
    "host": "bastion.example.net",
    "port": 22,
    "username": "operator",
    "remoteDatabaseHost": "db.internal",
    "remoteDatabasePort": 5432,
    "privateKeyPath": "/home/operator/.ssh/id_ed25519"
  }
}
```

Before using the profile, add the bastion host key using a trusted process, for example `ssh-keyscan` only after independently verifying the fingerprint. l.s.d.b uses `StrictHostKeyChecking=yes` and rejects unknown or changed hosts.

## Security model

This tool assumes the active user is a DBA and intentionally permits destructive SQL. Its security boundary is the desktop user session: no other local process can call a web API because no web API exists. Electron uses a context-isolated preload bridge, restricts navigation and new windows, and only the explicit connection and execution IPC methods are available to React. Saved passwords are never sent back to the renderer: the connection form shows them as saved and can only replace them. Protect the operating-system account, screen lock, source checkout, generated exports, and database credentials accordingly.

Note: the Oracle logo is used in the connection UI for personal use only; Oracle requires written authorization for its logo if the application is distributed.

## Current scope

The Electron UI provides the navigation tree, query editor, results grid, charts, and exports described above. Possible next increments: query cancellation, a schema browser, SSH private-key selection in the connection form, a reworked MySQL connection form, a packaged JDBC driver catalog, and signed release builds.
