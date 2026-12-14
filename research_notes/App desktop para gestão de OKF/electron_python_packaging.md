# Shipping a cross-platform desktop app (Electron or Tauri 2) with a bundled Python runtime for locked-down corporate Windows: state as of Dec 2026

Scope: app shell, Python embedding, process communication, packaging, signing, updating, corporate network handling and performance. The Python side runs document-conversion libraries (PDF/DOCX to Markdown, possibly OCR), one job at a time. Primary target: corporate Windows 10/11 laptops, possibly without admin rights, behind a proxy with TLS inspection. macOS is for development.

Research date: 2026-12-12. Versions seen: Electron 45.x stable (Chromium 156, Node 24.22) and python-build-standalone release tag `20261211`.

---

## 1. Python embedding options and trade-offs (python-build-standalone, uv first run, PyInstaller/Nuitka, conda-pack, Windows embeddable zip, Pyodide)

### Takeaway
For locked-down corporate Windows the best-supported option is an Astral python-build-standalone interpreter shipped inside the app's resources. Use the `install_only_stripped` build: CPython 3.12 for Windows x64 is about 21 MB compressed. Install and byte-compile every dependency at build time, not on first run. Frozen PyInstaller sidecars are a poor fit because antivirus engines flag the bootloader that all PyInstaller apps, malware included, share. A uv install from PyPI on first run (the legacy ComfyUI Desktop approach) exposes installation to the proxy, TLS inspection and firewall. Pyodide can't run OCR or PyTorch-class workloads: it has no threads, a roughly 2 GB memory ceiling and only an experimental PyMuPDF build.

### Cited Findings

**python-build-standalone (now under Astral)**
- It ships three flavours. `install_only` is "recommended for most users" and uses the fastest build configuration. `install_only_stripped` has the same contents without debug symbols, so it downloads and installs smaller. `full` adds the build artifacts. Archives are zstd- or gzip-compressed tarballs. — [python-build-standalone docs: Running](https://gregoryszorc.com/docs/python-build-standalone/main/running.html)
- Targets:
  - Windows: `x86_64-pc-windows-msvc`, `i686-pc-windows-msvc` and `aarch64-pc-windows-msvc` (CPython 3.11+).
  - macOS: `aarch64-apple-darwin` and `x86_64-apple-darwin`.
  - CPython 3.14+ requires Windows 10 or newer; 3.13 and earlier require Windows 8.1+.
  - pip comes pre-installed; setuptools only on 3.11 and older.

  — [python-build-standalone docs](https://gregoryszorc.com/docs/python-build-standalone/main/running.html)
- Releases are published under the `astral-sh` GitHub organization. Machines can read `latest-release.json` on the `latest-release` branch. The docs recommend uv, which is an Astral project. — [python-build-standalone docs](https://gregoryszorc.com/docs/python-build-standalone/main/running.html)
- The latest release tag at research time was `20261211`. — [latest-release.json](https://raw.githubusercontent.com/astral-sh/python-build-standalone/latest-release/latest-release.json)
- Compressed sizes in release 20261211:
  - `cpython-3.12.16 … x86_64-pc-windows-msvc-install_only.tar.gz`: 45.3 MB.
  - The same build as `install_only_stripped`: 21.4 MB.
  - macOS arm64 `install_only_stripped`: 21.7 MB for 3.12.16 and 21.9 MB for 3.13.18.
  - The visible listing contained 3.11.18, 3.12.16 and 3.13.18. The page was truncated, so 3.14 assets were not confirmed.

  — [GitHub release assets 20261211](https://github.com/astral-sh/python-build-standalone/releases/expanded_assets/20261211)
- Datasette Desktop bundles a full CPython from python-build-standalone. Its author rejected PyInstaller, PyOxidizer and py2app because plugins need "a full installation, standard library and all". — [Simon Willison: Datasette Desktop](https://simonwillison.net/2021/Sep/8/datasette-desktop/)
- A proven Electron packaging pattern:
  1. Extract the `install_only` tarball into `python/`.
  2. Add it to electron-builder `extraResources` (`python` → `python`, filter `**/*`).
  3. At runtime, resolve `process.resourcesPath/python/bin/python3.x` when packaged and fall back to the dev path.
  4. Spawn it with `child_process`.

  — [Simon Willison TIL: Bundling Python inside an Electron app](https://til.simonwillison.net/electron/python-inside-electron)
- If the Python bundle is inside the `.asar`, the path to the Python executable "is not resolved properly". Keep it out of asar and ship it through `extraResources`. — [matbloch/electron-flask](https://github.com/matbloch/electron-flask); [djdesk Electron packaging notes](https://djdesk.readthedocs.io/en/latest/electron.html)
- PyTauri runs Python in-process in Tauri through PyO3 and bundles python-build-standalone for standalone builds. The friction it reports:
  - A python-build-standalone sysconfig issue means libpython has to be configured manually for pyo3.
  - On macOS the libpython dylib install name has to be patched with `install_name_tool`.

  — [PyTauri 0.4 standalone docs](https://pytauri.github.io/pytauri/0.4/usage/tutorial/build-standalone); [PyTauri 0.7 standalone docs](https://pytauri.github.io/pytauri/0.7/usage/tutorial/build-standalone)

**uv-managed environment created on first run (legacy ComfyUI Desktop approach)**
- Legacy ComfyUI Desktop bundles uv. On startup the app "will install all the necessary python dependencies with uv and start the ComfyUI server", with pinned requirements in `assets/requirements/*.compiled`. That repository is now archived and marked as superseded by `Comfy-Org/Comfy-Desktop`. — [Comfy-Org/desktop](https://github.com/Comfy-Org/desktop)
- The successor, Comfy Desktop, works differently:
  - A "bootstrap Python with `pygit2` baked in" is built into `bootstrap-python/<platform>/`.
  - Each install "ships a relocatable Python with PyTorch and GPU wheels prebuilt", which the app "downloads and provisions". Installs live under `~/ComfyUI-Installs`.

  — [Comfy-Org/Comfy-Desktop](https://github.com/Comfy-Org/Comfy-Desktop)
- By default uv uses rustls with bundled Mozilla root certificates. To trust a corporate root that is in the OS store, use `--system-certs`, `UV_SYSTEM_CERTS=true` or `system-certs = true`, which "delegates to the operating system's certificate verifier". `SSL_CERT_FILE` and `SSL_CERT_DIR` "**override** the default certificate source entirely". — [uv docs: TLS certificates](https://docs.astral.sh/uv/concepts/authentication/certificates/)
- Older uv versions and issues use `--native-tls` / `UV_NATIVE_TLS`, which uv later deprecated in favour of `--system-certs`. — [uv issue example](https://github.com/astral-sh/uv/issues/1474); [uv certificates docs](https://docs.astral.sh/uv/concepts/authentication/certificates/)
- `UV_COMPILE_BYTECODE` (since uv 0.3.3), the same as `--compile-bytecode`, compiles sources to bytecode after installation. — [uv environment variables reference](https://docs.astral.sh/uv/reference/environment/)
- Unlike pip, uv does not byte-compile by default, so the first import of each module pays the compile cost. — [Plotly: uv quirks](https://plotly.com/blog/uv-python-package-manager-quirks/)
- In one non-Docker test, valid bytecode cut an import-heavy CLI startup from 12.20 s to 5.01 s. The same post reports about 18 s saved per server startup. These are single-host observations. — [vLLM blog, Sept 2026](https://vllm.ai/blog/2026-09-22-python-bytecode-startup)

**PyInstaller / Nuitka frozen sidecars**
- PyInstaller's maintainers see the bootloader as the main antivirus trigger, because it is the only component shared by every PyInstaller-built program, malware included. They will not change the bootloader to evade detection. Their advice is to report false positives to AV vendors; signing the exe can also help. — [PyInstaller mailing list](https://groups.google.com/g/pyinstaller/c/wLCneDALnyY); [discuss.python.org: PyInstaller false positive](https://discuss.python.org/t/pyinstaller-false-positive/43171)
- One-file mode extracts to a `_MEIxxxxxx` temp folder on every launch, which "looks suspicious to antivirus programs". Other users found onedir builds flagged too. PyInstaller's added PE checksum reportedly calms McAfee but only "inconsistently" fixes Microsoft Defender. — [discuss.python.org](https://discuss.python.org/t/pyinstaller-false-positive/43171); [PyInstaller mailing list](https://groups.google.com/g/pyinstaller/c/wLCneDALnyY); [Microsoft Q&A (community answer)](https://learn.microsoft.com/en-us/answers/questions/4078397/where-executables-created-by-pyinstaller-are-being)
- Tauri's docs name "Python CLI applications or API servers bundled using pyinstaller" as the typical sidecar. — [Tauri 2: Embedding External Binaries](https://v2.tauri.app/develop/sidecar/)
- Freezing FastAPI with PyInstaller requires listing uvicorn and the app module as hidden imports. — [K-RT-Dev/fastapi-pyinstaller](https://github.com/K-RT-Dev/fastapi-pyinstaller)

**conda-pack**
- The target OS must match the build OS. Once unpacked and `conda-unpack` has run, the environment can't be relocated again. "Things that require prefix cleanups will fail." — [conda-pack docs](https://conda.github.io/conda-pack)
- On an offline Windows machine, `conda-unpack` failed with `OSError: [Errno 22]`; updating conda-pack and repacking fixed it. — [Anaconda forum](https://forum.anaconda.com/t/conda-unpack-on-offline-windows-machine-fails-with-oserror-errno-22-invalid-argument/89761)
- `pixi-pack` is an alternative with the same platform restriction. — [pixi-pack](https://github.com/Quantco/pixi-pack)

**Windows embeddable package (python.org)**
- It is a minimal ZIP meant to be part of another application, not used directly by end users.
  - Contents: the standard library as precompiled `.pyc` files in a ZIP, plus `python3.dll`, `python3XX.dll`, `python.exe` and `pythonw.exe`.
  - Missing: Tcl/Tk, pip and the docs.
  - It is "(almost) fully isolated" from environment variables, the registry and installed packages, and its `._pth` file restricts `sys.path`.
  - pip isn't supported, although it "may be possible with care". Python's docs recommend vendoring packages.
  - Get it with `py install 3.15-embed --target=<dir>`.

  — [Python docs: Using Python on Windows](https://docs.python.org/3/using/windows.html)
- The traditional full installer is "deprecated since 3.14 and will not be produced for Python 3.16 or later". The Python install manager replaces it. — [Python docs: Using Python on Windows](https://docs.python.org/3/using/windows.html)

**Pyodide / WASM in the renderer**
- PyMuPDF's Pyodide build "is currently experimental". `micropip.install()` doesn't work with it because of its shared libraries, so you have to load a self-built wheel. — [PyMuPDF docs: Pyodide](https://pymupdf.readthedocs.io/en/latest/pyodide.html)
- Threads, multiprocessing and shared memory are unavailable in Pyodide. marimo and Panel both quote a roughly 2 GB WASM memory ceiling, and TensorFlow and PyTorch aren't available. — [marimo WASM guide](https://docs.marimo.io/guides/wasm/); [Panel known limitations](https://panel-extensions.github.io/panel-live/reference/known-limitations)

**Code signing every binary**
- macOS: notarization fails on unsigned native code such as Python `.so` files ("If your product contains unsigned native code, you won't be able to notarise it"). Embedded interpreters often need exception entitlements, and these should go on executables only. — [Apple Developer Forums: notarizing Python modules](https://developer.apple.com/forums/thread/129228); [Apple forums: embedded Python after notarization](https://developer.apple.com/forums/thread/765679); [Apple forums: code signing breaks conda env](https://developer.apple.com/forums/thread/756505)
- Datasette Desktop's author spent two days on signing and notarization, with electron-builder doing most of the work. — [Simon Willison](https://simonwillison.net/2021/Sep/8/datasette-desktop/)
- Windows signing tools:
  - electron-builder's `signExts` signs extra files matched by name or extension suffix; its example is `["somefilename", ".dll", "!.appx"]`. — [app-builder-lib winOptions typings](https://cdn.jsdelivr.net/npm/app-builder-lib@26.8.1/out/options/winOptions.d.ts)
  - `@electron/windows-sign` "aggressively" signs PE files (.exe, .dll, .sys, .efi, .scr, .node). `.pyd` is not in its list. — [@electron/windows-sign](https://github.com/electron/windows-sign)

**Startup time on Windows**
- In a reported case, `python -c pass` took about 65 ms outside a venv and 0.6–0.7 s inside one. A pip-generated console-script `black.exe` took 820 ms against 250 ms for `python -m black`. The venv launcher (`PC/venvlauncher.c`) adds a second process launch. Antivirus was raised as a possible factor but not confirmed. — [discuss.python.org: slow venv startup on Windows](https://discuss.python.org/t/slow-startup-on-windows-for-virtual-environments/75758)

### Inferences
- **Comparison (inferred from the findings above):**

  | Option | Added size | Startup | AV false positives | Signing burden | Independent dep updates | Fit for locked-down Windows |
  |---|---|---|---|---|---|---|
  | python-build-standalone in `resources`, deps pre-installed and byte-compiled at build | ~21 MB compressed CPython (stripped) + deps | Fast (no extraction; `.pyc` present) | Low; it is a normal `python.exe` | You sign python.exe, the DLLs and every `.pyd`/`.dll` from wheels | Ships with the app, or as a separately versioned "runtime pack" | **Best** |
  | uv-created env on first run (legacy ComfyUI) | Smallest installer (uv binary) | Slow first run with a network-dependent install | Low | Downloaded wheels end up unsigned on disk | Easiest | Poor unless IT allows PyPI or an internal mirror plus `UV_SYSTEM_CERTS` |
  | PyInstaller onefile | Medium | Slow (extracts to temp on each run) | **High** (shared bootloader) | Sign the exe | Tied to app releases | Poor |
  | PyInstaller onedir / Nuitka | Medium | OK | Medium to high (onedir is still reported as flagged; Nuitka unverified) | Sign all PE files | Tied to app releases | Fair |
  | conda-pack | Large | OK | Low | Many binaries to sign | Repack per update | Only if you need conda-only native packages |
  | Windows embeddable zip | ~Small | Fast (stdlib is pre-compiled) | Low | PSF signing not verified | Vendored deps | OK for Windows, but a different layout from macOS dev |
  | Pyodide | Large (WASM + wheels) | Slow | None | n/a | n/a | **Not feasible** for OCR or torch |
- For dependencies that change more often than the shell, version the Python environment as its own artifact: a zip of the interpreter plus site-packages with a content hash. Download it through Electron's `net` stack so it honours PAC and the OS trust store, verify its hash or signature, extract it side by side and switch on the next worker start. Comfy Desktop's "relocatable Python … prebuilt … downloads and provisions it" is a real-world precedent. If the environment lives under the user profile, the AppLocker and signing caveats in section 5 apply.
- Invoke `python.exe` from the bundled tree directly, with `-I -m worker` or an equivalent isolated mode. Don't go through a venv redirector or pip console-script `.exe` shims; the Windows timings above show both add startup cost. Ignoring user `PYTHONPATH` and user site-packages also makes behaviour deterministic.
- If a "venv on first run" is still wanted, as Datasette does for plugin extensibility, create it from the bundled interpreter with `--offline`, using wheels shipped in the installer. That keeps first-run installs off the corporate network.
- The overall recommended stack is in the synthesis under section 4's inferences.

### Gaps
- Not verified whether python-build-standalone's Windows `python.exe` and `python3XX.dll` are Authenticode-signed (assume not), or whether python-build-standalone ships the VC++ runtime DLLs.
- Nuitka's antivirus false-positive behaviour wasn't researched.
- No primary statement was found explaining why Comfy moved from uv first-run installs to prebuilt relocatable environments.
- Uncompressed install sizes and the disk footprint of typical conversion stacks (PyMuPDF, Docling or torch, OCR) weren't measured here.
- Whether release 20261211 includes 3.14 assets wasn't confirmed, because the listing was truncated.
- `uv venv --relocatable` (and an env-var equivalent, `UV_VENV_RELOCATABLE`) was only seen in commit or benchmark pages, not the official docs.

---

## 2. Real-world reference apps bundling Python with Electron or Tauri; lessons learned; boilerplates

### Takeaway
The strongest references are Datasette Desktop, both generations of ComfyUI Desktop, and JupyterLab Desktop. Datasette Desktop combines Electron, python-build-standalone, a venv in the user's home directory and pip for plugins. Legacy ComfyUI Desktop installs everything with uv on first run. Its successor, Comfy Desktop, uses electron-vite and downloads prebuilt relocatable Python environments. JupyterLab Desktop is an Electron app that launches a local server and connects to it with a token. Public Electron + Python templates mostly use Flask or FastAPI frozen with PyInstaller. Use them for structure: spawning, path resolution and `extraResources`. Don't copy their packaging approach for corporate Windows.

### Cited Findings
- **Datasette Desktop** (Electron):
  - Bundles python-build-standalone.
  - On first launch it creates `~/.datasette-app/venv` and pip-installs Datasette plus a support plugin, so Datasette can be upgraded without reinstalling the app. "Install Plugin" runs `pip install` and then restarts the server.
  - Electron calls HTTP endpoints exposed by the support plugin, which adds "a custom authentication mechanism". The server accepts only local connections by default.
  - Signing and notarization used electron-builder, and releases are automated with GitHub Actions.
  - At launch it was macOS-only, with Windows "a future goal". "Bundling a working Python" was the biggest challenge.

  — [Simon Willison: Datasette Desktop](https://simonwillison.net/2021/Sep/8/datasette-desktop/)
- **Legacy ComfyUI Desktop** (Electron + Vite, archived):
  - Ships a Windows NSIS x64 build (NVIDIA) and a macOS ARM DMG.
  - Windows resources go to `%LOCALAPPDATA%\Programs\ComfyUI` (a per-user install) and user files to `%APPDATA%\ComfyUI`.
  - Logs go through electron-log (`main.log`, `comfyui_<date>.log`), and update state lives in `%LOCALAPPDATA%\comfyui-electron-updater`.
  - "We use Todesktop to build and codesign our distributables."

  — [Comfy-Org/desktop](https://github.com/Comfy-Org/desktop)
- **Comfy Desktop** (successor):
  - Electron + Vue 3 + TypeScript built with electron-vite. Production builds run through ToDesktop ("nothing is built locally"): a merged version-bump PR tags `vX.Y.Z` and triggers the build. The repo contains both `electron-builder.yml` and `todesktop.json`.
  - It has built-in auto-updates. Dev and prod use separate data directories.
  - A broken manual update can leave a stale Chromium profile, so the repo ships reset scripts.
  - Git operations use bootstrap pygit2, then the standalone install's pygit2, then system git, so the app works without system git.

  — [Comfy-Org/Comfy-Desktop](https://github.com/Comfy-Org/Comfy-Desktop)
- **JupyterLab Desktop** (Electron):
  - Supports a custom Python environment per launch (`jlab --python-path …`) and per project.
  - Connects to servers with token URLs (`…/lab?token=…`).
  - Supports only prebuilt extensions.
  - Platforms: Windows 10/11, macOS 12+ and Linux; also installable with winget.

  — [jupyterlab/jupyterlab-desktop](https://github.com/jupyterlab/jupyterlab-desktop)
- **Templates and boilerplates:**
  - **Electron:**
    - iPzard `electron-react-python-template`: Flask in development, PyInstaller-bundled in production, Python 3.10–3.12. — [docs](https://ipzard.github.io/electron-react-python-template/)
    - `yoDon/electron-python`: Electron + Python + TypeScript + React boilerplate. — [GitHub](https://github.com/yoDon/electron-python)
    - `matbloch/electron-flask`: PyInstaller exe; reports asar path-resolution problems. — [GitHub](https://github.com/matbloch/electron-flask)
  - **Tauri:**
    - `fudanglp/tauri-fastapi-full-stack-template`: Tauri 2 with a FastAPI sidecar built by PyInstaller. — [ecosyste.ms entry](https://awesome.ecosyste.ms/projects/github.com%2Ffudanglp%2Ftauri-fastapi-full-stack-template)
    - `dieharders/example-tauri-v2-python-server-sidecar`. — [ecosyste.ms entry](https://awesome.ecosyste.ms/api/v1/projects/github.com%2Fdieharders%2Fexample-tauri-python-server-sidecar)
    - `tauri-plugin-python`. — [docs.rs README](https://docs.rs/crate/tauri-plugin-python/0.3.9/source/README.md)
    - PyTauri. — [docs](https://pytauri.github.io/pytauri/0.7/usage/tutorial/build-standalone)
- Tauri sidecar gotchas:
  - Each binary needs a `-<target-triple>` copy, and paths resolve relative to `src-tauri`. — [Tauri sidecar docs](https://v2.tauri.app/develop/sidecar/)
  - One report says a same-version reinstall with the NSIS installer did not replace the sidecar. — [tauri-apps/tauri#15134](https://github.com/tauri-apps/tauri/issues/15134)

### Inferences
- None of these reference apps targets locked-down corporate laptops. Both ComfyUI generations and Datasette (for plugins) assume open internet access at first run. The corporate-specific parts (offline-capable install, proxy and CA handling, AppLocker) have to be designed in; see sections 5 and 6.
- Both ComfyUI generations paid for ToDesktop to build, sign and update. That is a legitimate buy-instead-of-build option for small teams that don't want to run Windows signing infrastructure, but its corporate-proxy behaviour wasn't evaluated here.
- Comfy's move from resolving dependencies on users' machines to downloading prebuilt relocatable environments suggests that assembling environments on the client is a support burden. This is inferred from the architecture change, not from a stated reason.
- Lessons that carry over:
  - Keep Python outside asar.
  - Locate it through `process.resourcesPath`.
  - Keep separate data directories for dev and prod.
  - Log the Electron main process and the Python worker to separate files.
  - Add a "reset app state" escape hatch.
  - Avoid depending on system git; Comfy uses pygit2.

### Gaps
- JupyterLab Desktop's bundling internals weren't verified this session: the README didn't describe the bundled environment's installer technology or the server token mechanics.
- No maintained, modern template combining Electron, python-build-standalone, uv and stdio JSON-RPC was found.
- Template maintenance status and star counts weren't checked.

---

## 3. IPC between the Electron main process and a Python worker (stdio JSON-RPC vs local HTTP + token vs ZeroMQ vs gRPC); long jobs, progress, cancellation, crashes, single queue

### Takeaway
For a single worker running one job at a time, newline-delimited JSON-RPC 2.0 over the child's stdin/stdout is the simplest and most corporate-friendly channel. It opens no listening port, so there is no firewall or EDR exposure, no token to manage and no port collisions. The MCP stdio transport is a widely implemented, fully specified precedent for exactly this setup: subprocess spawn, framing, logging on stderr, progress and cancellation notifications, shutdown on stdin EOF, and restart after a crash. Local HTTP with a per-launch token (the Jupyter and Datasette pattern) is the alternative if the renderer must call Python directly or stream large outputs. ZeroMQ and gRPC add native dependencies with no benefit at this scale.

### Cited Findings
- **MCP stdio transport rules** (the reference design):
  - The client launches the server as a subprocess. Messages are JSON-RPC, "delimited by newlines, and **MUST NOT** contain embedded newlines".
  - The server "**MAY** write UTF-8 strings to `stderr` for any logging purposes" and "**MUST NOT** write anything to its `stdout` that is not a valid MCP message". The client "SHOULD NOT assume `stderr` output indicates error conditions".

  — [MCP spec: stdio transport](https://modelcontextprotocol.io/specification/draft/basic/transports/stdio)
- **Progress and cancellation in MCP:**
  - The server sends notifications such as `notifications/progress` that relate to an in-flight request.
  - To cancel, the client sends `notifications/cancelled` with the request ID. The server "SHOULD stop work on a cancelled request as soon as practical and MUST NOT send any further messages for it".

  — [MCP spec: stdio transport](https://modelcontextprotocol.io/specification/draft/basic/transports/stdio)
- **Shutdown and crashes in MCP:**
  - Shutdown sequence: close the child's stdin, wait, then force-terminate. On POSIX that escalates from SIGTERM to SIGKILL; on Windows it uses `TerminateProcess` or Job Objects.
  - Servers "SHOULD exit promptly when their standard input is closed". This is "the primary graceful-shutdown signal and the only portable one".
  - If the server exits unexpectedly, the client "SHOULD restart it"; in-flight requests are lost and can be retried.
  - The same framing "works unchanged over Unix domain sockets, TCP connections".

  — [MCP spec: stdio transport](https://modelcontextprotocol.io/specification/draft/basic/transports/stdio)
- **Datasette Desktop (local HTTP precedent):** the Electron shell calls HTTP API endpoints provided by a plugin, which adds "a custom authentication mechanism so that only the app's user can import files". The server is local-only by default. — [Simon Willison](https://simonwillison.net/2021/Sep/8/datasette-desktop/)
- **JupyterLab Desktop (token precedent):** connects to Jupyter servers with token-bearing URLs. — [jupyterlab-desktop](https://github.com/jupyterlab/jupyterlab-desktop)
- **Tauri 2 sidecars:** `spawn()` returns an event receiver plus a child handle. The documented example forwards stdout events and writes to stdin with `child.write(...)`. Capabilities must allow `shell:allow-spawn` with `sidecar: true`, and arguments are allow-listed with regex validators. — [Tauri sidecar docs](https://v2.tauri.app/develop/sidecar/)

### Inferences
- **Recommended protocol:** JSON-RPC 2.0 messages as NDJSON over stdio, following MCP conventions.
  - Requests: `convert {jobId, inputPath, outputPath, options}`, `ping`, `shutdown`.
  - Worker notifications: `progress {jobId, stage, page, totalPages}` and `log {level, msg}`.
  - Client notifications: `cancel {jobId}`.
- **Pass paths, not bytes.** The worker reads input files and writes the Markdown or images to a job temp folder. This keeps the pipe small and avoids base64 blobs.
- **Protect the channel from stray prints.** In the worker, duplicate the original stdout file descriptor for protocol use. Then redirect fd 1 to stderr so that `print()` calls and C-library writes from PDF or OCR libraries can't corrupt the stream.
  - Set `PYTHONUNBUFFERED=1`, `PYTHONUTF8=1` and `PYTHONIOENCODING=utf-8` when spawning on Windows.
  - This is general practice, not sourced above.
- **Single job queue in the Electron main process** (concurrency = 1):
  - Job states are queued, running, done, failed and cancelled. Persist the queue to disk so jobs survive an app crash, and push state changes to the renderer through `webContents.send`.
  - Throttle progress to about 5–10 updates per second.
- **Cancellation, two-tier:**
  1. Send `cancel`. The worker sets a flag that the conversion loop checks between pages or stages.
  2. If the worker doesn't acknowledge within N seconds (for example while stuck inside a native OCR call), kill the worker's process tree and respawn it lazily.

  Python threads can't be killed, so killing the process is the only reliable hard cancel. On Windows, use a Job Object or `taskkill /T /F` so grandchildren such as OCR binaries die too.
- **Crash handling:** detect `exit` or `error` events, mark the running job failed or retryable, and restart with exponential backoff and a cap. Use `ping` as a heartbeat to catch hangs. Python should also exit on stdin EOF, so it never outlives Electron as an orphan.
- **When to choose local HTTP instead:** when the React renderer must stream large results directly, or the worker must serve a UI.
  - Bind to `127.0.0.1` only, on a random port.
  - Generate a per-launch secret and pass it through environment variables, not argv, because command lines are visible to other processes.
  - Require it in an `Authorization` header and lock down CORS.
  - Costs: extra dependencies (uvicorn or FastAPI), port management, and local listening sockets that EDR tools may flag.
- **ZeroMQ and gRPC:** both bring native addons or toolchains (zeromq.js prebuilt binaries per Electron ABI, gRPC codegen). That adds more binaries to sign and more AV surface, with no benefit for a single sequential worker.

### Gaps
- No primary source was found on whether Windows Defender Firewall prompts when Python binds to `127.0.0.1` rather than `0.0.0.0`. Common experience says loopback-only binding does not prompt; verify on a target image.
- No benchmarks comparing IPC options for this workload were found.
- No Electron-official guidance on managing Python child processes was found. Electron's `utilityProcess` is for Node code, not Python.

---

## 4. Electron vs Tauri 2 for this case (WebView2 on corporate Windows, sidecars, maturity, React/TS ergonomics); electron-vite vs Electron Forge vs electron-builder

### Takeaway
Choose Electron for this case. The bundled Python runtime plus conversion libraries (tens to hundreds of MB) erases most of Tauri's size advantage. On Windows, WebView2 is Chromium too, so the memory gap is smaller than popular claims. Electron's main-process `net` stack handles system proxy, PAC/WPAD, NTLM/Kerberos and the OS trust store for free, and Tauri's Rust HTTP side does not document PAC support. Electron also avoids a dependency on a WebView2 runtime that IT may freeze or that is occasionally missing. Recommended tooling: electron-vite for dev and build (HMR, main/preload/renderer bundles) plus electron-builder for packaging (NSIS per-user/per-machine, MSI, electron-updater, Azure signing). Electron Forge with its Vite plugin is the officially backed alternative.

### Cited Findings
- **Current Electron:** the 45.x line is stable (45.3.3 / 45.4.1 in Nov 2026), with Chromium 156 and Node.js 24.x. The latest three stable majors are supported. — [Electron releases](https://releases.electronjs.org/); [endoflife.date: Electron](https://endoflife.date/electron)
- **Electron `net` module:** it uses Chromium's networking library, with "automatic management of system proxy configuration, support of the wpad protocol and proxy pac configuration files", and authenticating proxies using "basic, digest, NTLM, Kerberos or negotiate". It is usable only after `ready`. — [Electron net API](https://www.electronjs.org/docs/latest/api/net)
- **Tauri NSIS install mode:** the default is current-user, which needs no admin and installs to `%LOCALAPPDATA%`. `perMachine` and `both` require admin. — [Tauri: Windows installer](https://v2.tauri.app/distribute/windows-installer/)
- **Tauri WebView2 install modes:**

  | Mode | Internet needed | Added size |
  |---|---|---|
  | `downloadBootstrapper` (default) | Yes | 0 MB |
  | `embedBootstrapper` | Yes | ~1.8 MB |
  | `offlineInstaller` | No | ~127 MB |
  | `fixedVersion` | No | ~180 MB |
  | `skip` | n/a | Not recommended |

  — [Tauri: Windows installer](https://v2.tauri.app/distribute/windows-installer/)
- **Fixed Version size conflict:** Microsoft says the Fixed Version binaries "are over 250 MB". This contradicts Tauri's ~180 MB figure. — [Microsoft: Distribute your app and the WebView2 Runtime](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution)
- **Is WebView2 already installed?**
  - Microsoft: the Evergreen Runtime is included in Windows 11. "The vast majority of Windows 10 devices have the WebView2 Runtime installed already… A small number of Windows 10 devices don't", so apps should check.
  - Tauri's docs say more flatly that WebView2 is part of Windows 10 (April 2018+) and Windows 11, which is a slight conflict with Microsoft's "small number" caveat.

  — [Microsoft: WebView2 distribution](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution); [Tauri: Windows installer](https://v2.tauri.app/distribute/windows-installer/)
- **WebView2 enterprise behaviour:**
  - Runtime updates "might not occur if an IT Admin disables updating, or if the client is offline". Edge and WebView2 have separate update policies.
  - A non-elevated install of the runtime is per-user.
  - Fixed Version "cannot be run from a network location or UNC path".
  - On Windows 10, unpackaged Win32 apps using Fixed Version 120+ must grant `ALL APPLICATION PACKAGES` read/execute through `icacls`.

  — [Microsoft: WebView2 distribution](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution)
- **Tauri sidecar support:** `bundle.externalBin` with target-triple-suffixed binaries, shell-plugin capabilities, and JS (`Command.sidecar`) and Rust (`app.shell().sidecar`) APIs. — [Tauri sidecar docs](https://v2.tauri.app/develop/sidecar/)
- **Tauri updater proxying:** updater plugin 2.11.0 added a `system-proxy` feature, on by default, that uses Windows and macOS system proxy settings through reqwest. A later `no_proxy` option and an explicit proxy setting are available, and `configure_client` exposes the reqwest client. PAC is not mentioned. — [Tauri updater release notes](https://v2.tauri.app/release/updater/all-versions/)
- **Memory:**
  - A Tauri GitHub issue reports that Tauri on WebView2 used memory similar to Electron, because both are Chromium-based. — [tauri-apps/tauri#5889](https://github.com/tauri-apps/tauri/issues/5889)
  - Large published gaps are mostly macOS measurements, where WKWebView is lighter: for example ~172 MB for Tauri vs ~409 MB for Electron with six windows. — [DEV: Tauri vs Electron performance](https://dev.to/gethopp/tauri-vs-electron-performance-bundle-size-and-the-real-trade-offs-1el4)
- **Build tooling:**
  - Electron Forge describes itself as an alternative to Electron Builder that "fulfills the same use-case". — [Why Electron Forge](https://www.electronforge.io/core-concepts/why-electron-forge)
  - The `github.com/electron-vite` organization, maintainers of vite-plugin-electron, recommends Electron Forge "because it also supports Vite". — [electron-vite org on GitHub](https://www.github.com/electron-vite)
  - A 2026 guide recommends Forge for an officially supported all-in-one pipeline and electron-builder for "the most mature built-in auto-updater and the widest community footprint". It reports electron-builder 26.15.3 as stable in June 2026, with the next major (native ESM, Node ≥22.12) in alpha. — [OpenReplay: Packaging and distributing Electron apps](https://blog.openreplay.com/packaging-distributing-electron-apps/)
  - electron-builder's v27 docs replace `win.signtoolOptions` / `win.azureSignOptions` with `win.sign`, with a `migrate-schema` command. — [electron.build: Windows](https://www.electron.build/docs/win) (via search snippet; verify against the version in use)
  - Comfy Desktop, a 2026 production app, uses electron-vite with `electron-builder.yml`. — [Comfy-Org/Comfy-Desktop](https://github.com/Comfy-Org/Comfy-Desktop)

### Inferences
- **Electron vs Tauri:**
  - **Size and memory:** Tauri's headline advantages (installer size, memory) shrink sharply when every install carries 25–300+ MB of Python and libraries. On Windows, WebView2's msedgewebview2 processes are Chromium anyway.
  - **Networking:** this is Electron's decisive advantage. App-level downloads in Electron go through Chromium's stack (PAC, WPAD, NTLM/Kerberos, OS root store). Tauri's documented reqwest system-proxy support says nothing about PAC or Kerberos.
  - **WebView2 risk:** small but real on frozen corporate images. Mitigating it with Fixed Version costs 180–250 MB and brings icacls and UNC quirks, which erases the size benefit.
  - **Developer ergonomics:** React/TypeScript is equivalent in both. Tauri adds Rust for the shell, while Electron keeps everything in TypeScript.
  - **When Tauri still makes sense:** the team prefers Rust, IT guarantees WebView2, and network access is via an explicit proxy rather than PAC.
- **Tooling:** electron-vite (dev, HMR, typed main/preload/renderer builds) plus electron-builder (NSIS, MSI, electron-updater, `signExts`, Azure signing). Forge plus `@electron-forge/plugin-vite` is the official alternative, but its Windows makers are centred on Squirrel. Pin electron-builder's major version, because the v26→v27 config schema changed.

#### Synthesis: recommended end-to-end stack (inferred from all sections)
1. **Shell:** Electron 45.x with React + TypeScript, `contextIsolation` and sandboxed renderers, built with electron-vite.
2. **Python:**
   - Use python-build-standalone `install_only_stripped` (CPython 3.12 or 3.13) in `extraResources/python`.
   - At build time, install pinned dependencies with uv into that tree (or a venv built from it) and pre-compile bytecode with `UV_COMPILE_BYTECODE=1`.
   - Launch with `python.exe -I -m worker` directly, with no shims.
   - Optional: a separately versioned, signed "runtime pack" for dependency updates outside app releases.
3. **IPC:** NDJSON JSON-RPC over stdio, following MCP conventions: progress notifications, cancel notification with a kill fallback, exit on stdin EOF, restart on crash. Use a single FIFO queue in the main process.
4. **Packaging:**
   - electron-builder NSIS one-click per-user (`perMachine: false`) for self-service installs.
   - MSI or NSIS per-machine for Intune/SCCM installs into Program Files, with auto-update disabled.
   - Do not use PyInstaller or a portable exe.
5. **Signing:** Azure Artifact Signing if the organization is eligible (US/CA/EU/UK organizations), otherwise an OV certificate on an HSM. Sign every PE file (`signExts: [".dll", ".pyd", ".exe"]`). On macOS, sign every Mach-O file with hardened runtime and notarize.
6. **Updates:** electron-updater with a generic HTTPS feed on a corporate-reachable host. It runs inside Electron, so it gets system proxy and OS trust (verify; see section 6).
7. **Network:** do all downloads in Electron's `net` and keep the Python worker offline by default. If Python must go online, call `truststore.inject_into_ssl()` and set `HTTPS_PROXY` from `session.resolveProxy()`.

### Gaps
- The maturity of Forge's Vite plugin as of Dec 2026 wasn't verified.
- No rigorous, reproducible Windows memory benchmark comparing Electron and Tauri on WebView2 was found.
- Tauri and reqwest PAC support isn't documented in the sources found; it was not verified as absent.
- electron-builder's exact current stable version in Dec 2026 is uncertain: 26.x appears in package listings (app-builder-lib 26.18.0 on unpkg), and v27 docs exist.

---

## 5. Corporate deployment: per-user install without admin, SmartScreen and code signing, auto-update behind a proxy, Intune/SCCM

### Takeaway
Plan for two deployment tracks.
- **Self-service:** electron-builder's default one-click NSIS installer, per-user into `%LOCALAPPDATA%\Programs\<app>`, needs no admin and works with electron-updater. It fails wherever AppLocker or WDAC enforces default path rules that block executables in the user profile, and that block applies to the bundled `python.exe` too.
- **IT-managed:** Intune or SCCM installs an MSI or per-machine NSIS package into Program Files in system context, and IT pushes the updates.

For signing, EV certificates no longer bypass SmartScreen (since 2024). Microsoft now recommends Azure Artifact Signing (formerly Trusted Signing) at about $9.99/month for organizations in the US, Canada, EU and UK. Reputation still builds over time, and public code-signing certificates have been capped at 460 days since March 1, 2026.

### Cited Findings
- **electron-builder NSIS defaults:**
  - `oneClick` defaults to `true`. `perMachine` defaults to `false`; for one-click installers it decides whether to install for all users. — [electron-builder NSIS docs](https://www.electron.build/nsis); [NsisOptions typings](https://unpkg.com/browse/app-builder-lib@26.18.0/out/targets/nsis/nsisOptions.d.ts)
  - An unattended one-click install without `perMachine` lands in `\AppData\Local\Programs\<app>`. — [electron-builder issue #6885](https://github.com/electron-userland/electron-builder/issues/6885)
  - ComfyUI's documented per-user path matches: `%LOCALAPPDATA%\Programs\ComfyUI`. — [Comfy-Org/desktop](https://github.com/Comfy-Org/desktop)
- **electron-builder and per-machine updates:** the elevate helper is packed "to support electron-updater if a per-machine installer is used or may be used in the future". — [NsisOptions typings](https://unpkg.com/browse/app-builder-lib@26.18.0/out/targets/nsis/nsisOptions.d.ts)
- **electron-builder upgrade bug:** one report describes an install-directory mismatch on upgrade, where the uninstall silently failed (`oneClick: false`, `perMachine: true`). — [electron-builder issue #9658](https://github.com/electron-userland/electron-builder/issues/9658)
- **Squirrel.Windows (Electron Forge):** a "no-admin method of installing Windows applications". It produces `Setup.exe`, `-full.nupkg` and `RELEASES`, and the app must handle Squirrel startup events with `electron-squirrel-startup`. — [Electron Forge: Squirrel.Windows maker](https://www.electronforge.io/config/makers/squirrel.windows)
- **Tauri NSIS:** current-user by default, no admin, installs to `%LOCALAPPDATA%`. — [Tauri: Windows installer](https://v2.tauri.app/distribute/windows-installer/)
- **AppLocker default rules:**
  - "Because AppLocker default rules deny applications outside of the Windows and Program Files folders, some legitimate enterprise applications may not run." — [Microsoft Learn: Working with AppLocker rules](https://learn.microsoft.com/en-us/windows/security/application-security/application-control/app-control-for-business/applocker/working-with-applocker-rules)
  - Creating the default rules prevents "all non-administrator users from running programs that are installed in their user profile folder". Administrators are exempt, and only enforced mode blocks (audit mode only logs). — [Microsoft: Preventing standard users from running per-user applications](https://technet.microsoft.com/library/dd723685(v=ws.10)); [Understanding AppLocker default rules](https://technet.microsoft.com/en-us/library/ee460941)
  - Microsoft advises against path rules for user-writable locations; publisher rules suit signed apps. — [Working with AppLocker rules](https://learn.microsoft.com/en-us/windows/security/application-security/application-control/app-control-for-business/applocker/working-with-applocker-rules)
- **Intune Win32 apps:**
  - Apps install in User or System context. User-context installs "doesn't succeed until the user signs in". — [Intune: Add a Win32 app](https://learn.microsoft.com/mem/intune/apps/apps-win32-add); [Intune: deploy Windows apps](https://learn.microsoft.com/en-us/intune/app-management/deployment/deploy-windows)
  - If a user-context app needs elevation, run it in system context or use an installer that supports non-admin per-user installation (community answer). — [Microsoft Q&A](https://learn.microsoft.com/en-us/answers/questions/5594980/how-can-i-install-an-app-on-user-context-using-int)
- **Microsoft's code-signing comparison** (updated 2026-11-10):

  | Option | Cost | SmartScreen | Notes |
  |---|---|---|---|
  | Azure Artifact Signing (formerly Trusted Signing) | ~$9.99/month | "Reputation builds over time; initial warnings expected" | Organizations in the USA, Canada, EU and UK; individuals in USA and Canada only |
  | OV certificate | $150–300/year | Same as Artifact Signing | Private key on an HSM or token since June 2023 |
  | EV certificate | $400+/year | Instant bypass "was removed in 2024" | "No longer recommended specifically for SmartScreen bypass" |
  | Self-signed | Free | Blocked for public users | Suitable only for dev, or for "enterprise internal distribution" where IT deploys the certificate as a trusted root via Intune or Group Policy |
  | Microsoft Store MSIX | Free | No warnings | Microsoft re-signs the package |

  — [Microsoft Learn: Code signing options for Windows app developers](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options)
- **ToDesktop PSA:** EV certificates no longer grant immediate reputation. — [ToDesktop blog](https://www.todesktop.com/blog/posts/windows-apps-psa-ev-certs-do-not-grant-immediate-reputation-anymore)
- **Artifact Signing FAQ** (updated 2026-11-20):
  - It doesn't issue EV certificates and has "no plan to issue EV certificates in the future".
  - SmartScreen reputation "builds up automatically. The prompt stops appearing once the file hash has sufficient download history."
  - It requires a paid Azure subscription and can sign all file types SignTool supports. It is FIPS 140-3 Level 3, and its timestamp service is `timestamp.acs.microsoft.com`.
  - In the anti-malware context it says issued Authenticode certificates are "valid for three days", so timestamping is essential.

  — [Artifact Signing FAQ](https://learn.microsoft.com/en-us/azure/artifact-signing/faq)
- **Reputation regression reports:** after Microsoft moved customers to new intermediate CAs around 2026-03-26, developers reported a SmartScreen reputation regression. These are community reports, not official confirmation. — [Microsoft Q&A: regression after new intermediate CA](https://learn.microsoft.com/en-us/answers/questions/5855708/trusted-signing-regression-in-smartscreen-reputati); [Microsoft Q&A: SmartScreen at each release](https://learn.microsoft.com/en-us/answers/questions/5929307/artifact-signing-account-is-giving-smartscreen-at)
- **Certificate validity cap:** CA/B Forum ballot CSC-31 cut the maximum validity of publicly trusted code-signing certificates from 39 months to 460 days, effective 2026-03-01. Some CAs issue slightly less; DigiCert issues 459 days. — [CA/B Forum ballot CSC-31](https://cabforum.org/2025/11/17/ballot-csc-31-maximum-validity-reduction); [DigiCert KB](https://knowledge.digicert.com/alerts/code-signing-certificates-459-day-validity)
- **electron-builder signing options:**
  - v26 supports `win.azureSignOptions` for Azure Trusted Signing. It can't be combined with `signtoolOptions`. — [electron-builder: Windows code signing (v26)](https://www.electron.build/v26/docs/features/code-signing/code-signing-win)
  - `signExts` adds extensions such as `.dll`. — [winOptions typings](https://cdn.jsdelivr.net/npm/app-builder-lib@26.8.1/out/options/winOptions.d.ts)

### Inferences
- **Before committing to per-user installs,** test the self-service installer on a real target laptop under the organization's AppLocker/WDAC policy. If default path rules are enforced, both `%LOCALAPPDATA%\Programs\<app>\<app>.exe` and the bundled `python.exe` will be blocked. The fix is either an IT-managed per-machine install or an AppLocker publisher rule for your signing identity. This argues for one stable signing identity and for signing python.exe, pythonw.exe, the DLLs and every `.pyd`.
- **IT-managed track:** build an MSI (electron-builder has `msi`/`msiWrapped` targets) or a per-machine NSIS package. Deploy it via Intune or SCCM in system context to Program Files, and disable or neuter electron-updater there. Per-machine updates need elevation, which standard users don't have.
- **Self-service track:** one-click per-user NSIS plus electron-updater with differential downloads. Avoid the `portable` target for a Python-bundled app, because it self-extracts on every launch: slow, and AV-suspicious like PyInstaller onefile.
- **SmartScreen:** if the app is internal-only and deployed by Intune, SmartScreen matters much less. SmartScreen prompts are driven by downloaded-file reputation, and Intune-delivered files are not browser downloads (an inference about Mark-of-the-Web; verify). An internal CA certificate trusted via Intune or Group Policy is also explicitly supported by Microsoft for enterprise internal distribution.
- **Signing volume:** a Python environment with OCR and PDF libraries can contain hundreds of `.pyd`/`.dll` files. Sign them once per runtime-pack build rather than on every app build, and cache the signed pack.

### Gaps
- No source was found on electron-updater's behaviour behind authenticated proxies.
- MSIX packaging of an Electron app that spawns a bundled python.exe (file-system virtualization, AppData redirection) wasn't researched.
- Artifact Signing signature quotas per pricing tier weren't verified. This matters if you sign hundreds of `.pyd` files per build.
- Whether AppLocker DLL rules (off by default) or WDAC policies would block unsigned `.pyd` files wasn't verified.
- The Squirrel install location and its machine-wide installer options weren't documented on the Forge page fetched.

---

## 6. Corporate network: system proxy and PAC in Electron, passing the proxy to Python and git, custom root CAs and TLS inspection

### Takeaway
Do all networking in Electron, through `net.fetch` or a session. Chromium's stack then handles system proxy, PAC/WPAD, NTLM/Kerberos/Negotiate and the OS trust store, which is where TLS-inspection root CAs are installed. Node's `https` and `fetch` do neither by default. In Electron 45 (Node 24), opt into `NODE_USE_SYSTEM_CA` or `tls.setDefaultCACertificates()` and `NODE_USE_ENV_PROXY`. Keep the Python worker offline where possible. If it must go online:
- Call `truststore.inject_into_ssl()`. pip 24.2+ already uses system certificates on Python 3.10+.
- For uv, set `UV_SYSTEM_CERTS=true`.
- Pass `HTTPS_PROXY`/`NO_PROXY` derived from `session.resolveProxy(url)`. PAC can't be passed to Python directly, and NTLM/Kerberos proxy authentication from Python is hard.

### Cited Findings
- **Electron `net`:** handles system proxy configuration, WPAD and PAC, and basic, digest, NTLM, Kerberos and negotiate proxy authentication. — [Electron net API](https://www.electronjs.org/docs/latest/api/net)
- **Electron session APIs:**
  - `ses.resolveProxy(url)` returns `Promise<string>` with "the proxy information for `url`".
  - `ses.setProxy(config)` sets the proxy; you "may need `ses.closeAllConnections`" afterwards.
  - `ses.forceReloadProxyConfig()` re-fetches the PAC script in `pac_script` mode.
  - `ses.setCertificateVerifyProc` provides custom certificate verification.

  — [Electron session API](https://www.electronjs.org/docs/latest/api/session)
- **ProxyConfig modes** include `system` (configuration "taken from the operating system") and `pac_script`. — [Electron ProxyConfig](https://www.electronjs.org/docs/latest/api/structures/proxy-config)
- **VS Code (Electron) on corporate networks:**
  - Proxy settings "should be picked up automatically" via Chromium. Switches include `--proxy-server`, `--proxy-pac-url`, `--proxy-bypass-list` and `--no-proxy-server`.
  - Proxy authentication supports Basic, Digest, NTLM and Negotiate. SOCKS5 authentication "isn't implemented yet".
  - Chromium "uses the OS's certificate trust infrastructure", so the fix for TLS inspection is to add the proxy's CA to the OS trust chain. `--ignore-certificate-errors` is "dangerous and not recommended".
  - "Extensions don't benefit yet from the same proxy support", which shows that Node-side code doesn't automatically inherit Chromium's proxy handling.

  — [VS Code: Network connections](https://code.visualstudio.com/docs/setup/network)
- **Node.js enterprise guidance:**
  - By default Node "uses Mozilla's bundled root CAs and does not consult the OS store".
  - `NODE_USE_SYSTEM_CA=1` / `--use-system-ca` trusts the Windows certificate store or the macOS Keychain. The current guide quotes v22.19.0 / v24.6.0+, but a mirrored copy of the same guide quotes v22.15.0 / v23.9.0 / v24.0.0, so the version numbers conflict. Possibly the flag and the env-var form landed at different times; either way Electron 45's Node 24.22 is newer than both.
  - `NODE_EXTRA_CA_CERTS` adds PEM bundles.
  - Programmatic: `tls.setDefaultCACertificates([...tls.getCACertificates('default'), ...tls.getCACertificates('system')])`.
  - Proxy: `NODE_USE_ENV_PROXY=1` / `--use-env-proxy` makes `node:http`/`https` (v22.21.0 / v24.5.0+) and `fetch()` (v22.21.0 / v24.0.0+) honour `HTTP_PROXY`, `HTTPS_PROXY` and `NO_PROXY`. PAC is not mentioned.

  — [Node.js: Enterprise network configuration](https://nodejs.org/en/learn/http/enterprise-network-configuration); [nodejs.cn mirror of the guide](https://nodejs.cn/en/learn/http/enterprise-network-configuration)
- **Electron and authenticating proxies:**
  - A community compatibility table claims Electron's `login` event isn't emitted for main-process requests through basic-auth proxies (Electron issue #44249). This is unverified. — [community proxy notes](https://mintlify.com/livrasand/desktop/configuration/proxies)
  - An Electron release note: injecting `Proxy-Authorization` through `webRequest.onBeforeSendHeaders` into `net.request`/`net.fetch` fails with `net::ERR_INVALID_ARGUMENT`. — [Electron release PR 49226](https://releases.electronjs.org/pr/49226)
- **electron-updater internals:** an older electron-updater diff shows an `ElectronHttpExecutor`, a dedicated `NET_SESSION_NAME` of "electron-updater" and a proxy login handler. This suggests it uses Electron's network stack, but it isn't documented. — [electron-updater 1.15.0 diff](https://socket.dev/npm/package/electron-updater/diff/1.15.0)
- **Python truststore:**
  - Uses native stores: Windows CryptoAPI, macOS Security framework, OpenSSL on Linux. Requires Python 3.10+.
  - Call `truststore.inject_into_ssl()` "as early as possible". It then works with urllib3, requests and aiohttp.
  - It must not be used by libraries, and it doesn't affect modules that already imported `ssl.SSLContext`.

  — [truststore docs](https://truststore.readthedocs.io/en/latest/)
- **pip:** on Python 3.10+, pip 24.2+ uses system certificates in addition to certifi by default. Opt out with `--use-deprecated=legacy-certs`. — [pip docs: HTTPS certificates](https://pip.pypa.io/en/latest/topics/https-certificates/); [pip 24.2 announcement](https://discuss.python.org/t/announcement-pip-24-2-release/59402/)
- **uv:** uses bundled Mozilla roots unless `--system-certs` / `UV_SYSTEM_CERTS=true`. `SSL_CERT_FILE`/`SSL_CERT_DIR` replace the defaults entirely. — [uv TLS certificates](https://docs.astral.sh/uv/concepts/authentication/certificates/)
- **Tauri updater:** uses reqwest `system-proxy` (Windows/macOS system settings) by default from updater 2.11.0, with no PAC mention. — [Tauri updater release notes](https://v2.tauri.app/release/updater/all-versions/)
- **git:** Comfy Desktop avoids depending on system git by bundling pygit2, with fallbacks. — [Comfy-Org/Comfy-Desktop](https://github.com/Comfy-Org/Comfy-Desktop)

### Inferences
- **Main process:** route update checks, model downloads and any API calls through `net.fetch` or `session.fetch`. At startup, also run `tls.setDefaultCACertificates([...default, ...system])` and set `NODE_USE_ENV_PROXY` for third-party Node SDKs that use `node:https` or `fetch`. Electron 45 bundles Node 24.22, which is newer than every version threshold quoted. Verify behaviour under Electron's BoringSSL build.
- **Python worker:**
  1. By default, give it no network. Electron downloads models and resources and passes file paths.
  2. If network is required, call `truststore.inject_into_ssl()` first thing in the worker.
  3. Before spawning, call `session.resolveProxy(targetUrl)` and translate the result. `PROXY host:port` becomes `HTTPS_PROXY=http://host:port`; `DIRECT` means no proxy. Always set `NO_PROXY=localhost,127.0.0.1`.
  4. Re-resolve whenever the PAC result might change, for example when the network changes or VPN connects.
- **Authenticated proxies:** for NTLM/Kerberos proxies, Python HTTP clients generally can't authenticate the way Chromium does. Prefer the "Electron downloads, Python consumes files" split. Alternatively, run a small local relay in the main process that forwards via `net`, but that is extra complexity.
- **git:** pass `HTTPS_PROXY`, or `http.proxy` via `git -c`, from the resolved proxy, and on Windows use the Schannel TLS backend so git uses the Windows store. This is general Git-for-Windows knowledge, not verified this session. A bundled pygit2/libgit2, as Comfy uses, avoids relying on system git but needs its own proxy and CA configuration.
- **Diagnostics:** add a screen showing the resolved proxy for key URLs, the TLS issuer chain seen and a connectivity self-test. TLS-inspection problems are the most common corporate support ticket, and this speeds triage.

### Gaps
- PAC support in Python (for example the `pypac` library) wasn't researched.
- Git's proxy, Schannel and `http.sslBackend` behaviour and libgit2/pygit2 proxy options weren't verified with sources.
- Whether Node's `--use-system-ca` and `tls.getCACertificates('system')` work identically inside Electron's BoringSSL-based Node wasn't verified.
- Whether `NODE_EXTRA_CA_CERTS` is read only at process start in Electron wasn't confirmed this session.
- Electron's handling of `login` events for main-process `net` requests through basic- or NTLM-auth proxies is unverified (issue #44249 claim).
- electron-updater's proxy behaviour wasn't confirmed from current source.

---

## 7. Performance hygiene on low-spec machines (memory of Electron plus Python worker, lazy start, model loading, avoiding UI freezes)

### Takeaway
On low-spec machines the cost comes mostly from the Python worker and its imports or models, not the shell. Concretely:
- Start the worker lazily on the first job and stop it after an idle timeout.
- Run one job at a time at below-normal priority, with capped native thread pools.
- Ship pre-compiled bytecode and call `python.exe` directly, not through venv or console-script shims. Avoid onefile extraction.
- Keep the Electron main process free of blocking work.

On Windows, Tauri doesn't materially change the memory picture because WebView2 is Chromium.

### Cited Findings
- **Electron vs Tauri memory on Windows:** a Tauri issue reports Tauri on WebView2 had memory similar to Electron, both being Chromium-based. One benchmark cited there found Electron at about 500 MB on Linux, double Tauri. — [tauri-apps/tauri#5889](https://github.com/tauri-apps/tauri/issues/5889)
- **WebView2 Evergreen:** binaries are hard-linked with Edge when versions match, "for disk footprint, memory, and performance". — [Microsoft: WebView2 distribution](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution)
- **Python startup on Windows:** venv startup can be 0.6–0.7 s against about 65 ms without a venv, and console-script exes add overhead (820 ms vs 250 ms for `python -m`). — [discuss.python.org](https://discuss.python.org/t/slow-startup-on-windows-for-virtual-environments/75758)
- **Bytecode:** uv doesn't byte-compile by default; `UV_COMPILE_BYTECODE` enables it. — [uv env reference](https://docs.astral.sh/uv/reference/environment/); [Plotly](https://plotly.com/blog/uv-python-package-manager-quirks/)
  - Precompiled bytecode cut one import-heavy startup from 12.20 s to 5.01 s. — [vLLM blog](https://vllm.ai/blog/2026-09-22-python-bytecode-startup)
  - The Windows embeddable package ships its stdlib as pre-compiled `.pyc` files. — [Python docs](https://docs.python.org/3/using/windows.html)
- **PyInstaller onefile** unpacks into a `_MEIxxxxxx` temp folder at each start. — [discuss.python.org](https://discuss.python.org/t/pyinstaller-false-positive/43171)
- **Crashed workers:** in the MCP precedent the client restarts a crashed stdio server, and in-flight requests can be retried. — [MCP stdio spec](https://modelcontextprotocol.io/specification/draft/basic/transports/stdio)
- **Pyodide:** no threads and a roughly 2 GB memory ceiling, so it can't run heavy conversion in the renderer. — [marimo WASM guide](https://docs.marimo.io/guides/wasm/); [Panel limitations](https://panel-extensions.github.io/panel-live/reference/known-limitations)

### Inferences
- **Worker lifecycle:**
  - Spawn it on the first job, or a few seconds after the UI is idle if pre-warming is desired.
  - Import heavy converters lazily, so a PDF-only job doesn't import OCR or torch.
  - Shut the worker down after N minutes idle to release RAM.
  - Show "warming up" as a distinct job stage so users don't read import time as a hang.
- **Resource caps:**
  - Run one job at a time.
  - Set worker priority to below-normal (`psutil.Process().nice(psutil.BELOW_NORMAL_PRIORITY_CLASS)` on Windows).
  - Cap native threads (`OMP_NUM_THREADS`, `MKL_NUM_THREADS`, `torch.set_num_threads`) to about half the cores on 4-core laptops.
  - Process documents page by page and write output incrementally, instead of holding whole documents or images in memory.
- **Model loading** (if OCR or ML is used):
  - Download models once through Electron `net` into `%LOCALAPPDATA%\<app>\models`, with hash verification.
  - Load models lazily and unload them when the worker idles out.
  - Prefer ONNX/CPU-friendly OCR over torch-based stacks on low-spec hardware. That is a size and memory inference; verify against the conversion-library research.
- **UI responsiveness:**
  - Never block the main process: no `sendSync`, no synchronous file I/O on large files, and no heavy parsing in main. Move CPU-heavy Node work to `utilityProcess` or worker threads.
  - Throttle progress events.
  - Render large Markdown previews incrementally or virtualized.
  - Keep a single BrowserWindow.
- **Startup:** spawn `python.exe -I -m worker` directly with a pre-compiled `.pyc` tree. Precompilation matters doubly in Program Files installs, because standard users can't write `__pycache__` there and Python would recompile in memory on every launch.

### Gaps
- No authoritative idle-memory numbers for a minimal Electron 45 app on Windows 11 were found.
- No measured memory or time figures for specific conversion stacks (PyMuPDF, MarkItDown, Docling, OCR engines) on low-spec laptops were collected here. That belongs to the conversion-library research.
- The impact of Defender real-time scanning on first-run imports of large site-packages wasn't quantified by any source found; it was only raised as a hypothesis.
