#!/usr/bin/env python3
"""Monta apps/desktop/resources/python, o Python embutido no app empacotado.

Para a plataforma de --target, o script:

1. baixa o python-build-standalone travado em python-runtime.json e confere o
   SHA-256 com o valor travado e com o SHA256SUMS da release;
2. extrai em resources/python e apaga o que o worker não usa (testes, Tk, IDLE e pip);
3. instala as wheels travadas em requirements-runtime.txt com `pip install
   --target --platform`, que funciona também de um Mac para o Windows;
4. copia o okfbro_worker para o site-packages;
5. pré-compila o bytecode no modo unchecked-hash, que não depende da data dos
   arquivos depois da instalação;
6. grava resources/python/okfbro-runtime.json, que o empacotamento confere.

Precisa de um Python 3.12 com pip na máquina que monta, porque o bytecode tem
que ser da mesma versão do Python embutido. Os downloads ficam em
apps/desktop/.cache/python e não são baixados de novo.

    python3.12 apps/desktop/scripts/prepare-python.py --target win-x64
"""

from __future__ import annotations

import argparse
import compileall
import hashlib
import importlib.metadata
import json
import os
import platform
import py_compile
import re
import shutil
import stat
import subprocess
import sys
import tarfile
import tempfile
import urllib.parse
import urllib.request
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parent
DESKTOP = SCRIPTS.parent
REPO = DESKTOP.parent.parent
RESOURCES = DESKTOP / "resources"
RUNTIME = RESOURCES / "python"
CACHE = DESKTOP / ".cache" / "python"
LOCK = SCRIPTS / "python-runtime.json"
REQUIREMENTS = SCRIPTS / "requirements-runtime.txt"
WORKER = REPO / "python" / "worker" / "okfbro_worker"
MANIFEST = "okfbro-runtime.json"

# O que o worker não usa, relativo a resources/python. {lib} é a pasta da biblioteca padrão.
# Também sai todo executável ou módulo nativo dispensável: cada um é mais um arquivo
# para o AppLocker ou o WDAC liberarem e para a assinatura cobrir.
STRIP_COMMON = [
    "{lib}/test",
    "{lib}/idlelib",
    "{lib}/tkinter",
    "{lib}/turtledemo",
    "{lib}/turtle.py",
    "{lib}/ensurepip",
    "{lib}/lib2to3/tests",
    "{lib}/venv/scripts/nt/*.exe",
    "{lib}/site-packages/pip",
    "{lib}/site-packages/pip-*.dist-info",
]
STRIP_WINDOWS = [
    "Scripts",
    "include",
    "libs",
    "tcl",
    "pythonw.exe",
    "DLLs/_tkinter.pyd",
    "DLLs/tcl*.dll",
    "DLLs/tk*.dll",
    "DLLs/_test*.pyd",
    "DLLs/_ctypes_test.pyd",
    "DLLs/xxlimited*.pyd",
]
STRIP_UNIX = [
    "include",
    "share",
    "bin/idle3*",
    "bin/pydoc3*",
    "bin/pip*",
    "bin/2to3*",
    "bin/python3*-config",
    "lib/pkgconfig",
    "lib/itcl*",
    "lib/tcl*",
    "lib/tk*",
    "lib/thread*",
    "lib/libtcl*",
    "lib/libtk*",
    "{lib}/config-*",
    "{lib}/lib-dynload/_tkinter*",
    "{lib}/lib-dynload/_test*",
    "{lib}/lib-dynload/_ctypes_test*",
    "{lib}/lib-dynload/xxlimited*",
    "{lib}/lib-dynload/_xxtestfuzz*",
]


def say(message: str) -> None:
    print(f"[prepare-python] {message}", flush=True)


def fail(message: str) -> SystemExit:
    return SystemExit(f"[prepare-python] erro: {message}")


def shown(path: Path) -> str:
    try:
        return str(path.relative_to(REPO))
    except ValueError:
        return str(path)


def megabytes(size: int) -> str:
    return f"{size / 1_000_000:.1f} MB"


def size_of(path: Path) -> int:
    if path.is_symlink() or path.is_file():
        return path.lstat().st_size
    return sum(item.lstat().st_size for item in path.rglob("*") if item.is_file() and not item.is_symlink())


def remove(path: Path) -> None:
    def retry(function, target, _error) -> None:  # arquivo somente leitura no Windows
        os.chmod(target, stat.S_IWRITE)
        function(target)

    if path.is_dir() and not path.is_symlink():
        shutil.rmtree(path, onexc=retry)
    elif path.exists() or path.is_symlink():
        path.unlink()


def host_target() -> str:
    machine = platform.machine().lower()
    arch = {"amd64": "x64", "x86_64": "x64", "aarch64": "arm64"}.get(machine, machine)
    system = {"win32": "win", "darwin": "mac"}.get(sys.platform, sys.platform)
    return f"{system}-{arch}"


def sha256_of(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        while chunk := handle.read(1 << 20):
            digest.update(chunk)
    return digest.hexdigest()


def fetch(url: str, destination: Path) -> None:
    """Baixa para um .part e só renomeia no fim. Usa o proxy de HTTPS_PROXY (ou do Windows)."""
    destination.parent.mkdir(parents=True, exist_ok=True)
    partial = destination.with_name(destination.name + ".part")
    request = urllib.request.Request(url, headers={"User-Agent": "okfbro-build"})
    say(f"baixando {url}")
    with urllib.request.urlopen(request, timeout=60) as response, partial.open("wb") as out:
        total = int(response.headers.get("Content-Length") or 0)
        done, reported = 0, 0
        while chunk := response.read(1 << 20):
            out.write(chunk)
            done += len(chunk)
            if total and done * 4 // total > reported:
                reported = done * 4 // total
                say(f"  {megabytes(done)} de {megabytes(total)}")
    partial.replace(destination)


def runtime_archive(lock: dict, target: str) -> Path:
    """O .tar.gz do Python, conferido com o hash travado e com o SHA256SUMS da release."""
    spec = lock["targets"][target]
    folder = CACHE / lock["release"]
    archive = folder / spec["archive"]
    sums_file = folder / "SHA256SUMS"
    if not sums_file.exists():
        fetch(f"{lock['url']}/SHA256SUMS", sums_file)
    sums = {}
    for line in sums_file.read_text(encoding="utf-8").splitlines():
        parts = line.split()
        if len(parts) == 2:
            sums[parts[1].lstrip("*")] = parts[0].lower()
    official = sums.get(spec["archive"])
    if official is None:
        raise fail(f"{spec['archive']} não aparece no SHA256SUMS da release {lock['release']}")
    if official != spec["sha256"]:
        raise fail(f"o SHA256SUMS da release diz {official}, mas python-runtime.json trava {spec['sha256']}")

    if archive.exists() and sha256_of(archive) == spec["sha256"]:
        say(f"usando o download em cache: {shown(archive)}")
        return archive
    fetch(f"{lock['url']}/{urllib.parse.quote(spec['archive'])}", archive)
    actual = sha256_of(archive)
    if actual != spec["sha256"]:
        archive.unlink()
        raise fail(f"o SHA-256 de {spec['archive']} não confere: veio {actual}, esperado {spec['sha256']}")
    say(f"SHA-256 conferido: {actual}")
    return archive


def extract(archive: Path) -> None:
    """Extrai a pasta python/ do arquivo em resources/python, sem nada fora dela (filter='data')."""
    CACHE.mkdir(parents=True, exist_ok=True)
    staging = Path(tempfile.mkdtemp(prefix="extract-", dir=CACHE))
    try:
        with tarfile.open(archive, "r:gz") as tar:
            tar.extractall(staging, filter="data")
        root = staging / "python"
        if not root.is_dir():
            raise fail(f"{archive.name} não tem a pasta python/ esperada")
        if RUNTIME.exists():
            remove(RUNTIME)
        RESOURCES.mkdir(parents=True, exist_ok=True)
        root.rename(RUNTIME)
    finally:
        remove(staging)


def layout(target: str, minor: str) -> dict:
    if target.startswith("win-"):
        lib = RUNTIME / "Lib"
        return {"python": RUNTIME / "python.exe", "lib": lib, "lib_relative": "Lib", "strip": STRIP_WINDOWS}
    lib = RUNTIME / "lib" / f"python{minor}"
    return {"python": RUNTIME / "bin" / "python3", "lib": lib, "lib_relative": f"lib/python{minor}", "strip": STRIP_UNIX}


def strip(paths: dict) -> int:
    freed = 0
    for pattern in STRIP_COMMON + paths["strip"]:
        for match in sorted(RUNTIME.glob(pattern.format(lib=paths["lib_relative"]))):
            freed += size_of(match)
            remove(match)
    return freed


# O que as wheels trazem e o worker nunca carrega: pastas de teste (de todas as
# bibliotecas) e as ferramentas do onnxruntime (quantização, transformers, datasets).
# Cada arquivo a menos também é um a menos para o AppLocker e o WDAC liberarem.
PRUNE_ONNXRUNTIME = ("tools", "quantization", "transformers", "datasets")


def prune_packages(site: Path) -> int:
    doomed = [path for path in site.rglob("*") if path.is_dir() and path.name in ("tests", "test")]
    doomed += [site / "onnxruntime" / name for name in PRUNE_ONNXRUNTIME]
    freed = 0
    for path in doomed:
        if path.exists():
            freed += size_of(path)
            remove(path)
    return freed


def install_wheels(spec: dict, site: Path, minor: str) -> None:
    command = [
        sys.executable, "-m", "pip", "install",
        "--target", str(site),
        "--platform", spec["pipPlatform"],
        "--python-version", minor,
        "--implementation", "cp",
        "--only-binary=:all:",
        "--no-deps",
        "--require-hashes",
        "--no-compile",
        "--disable-pip-version-check",
        "--no-input",
        "--requirement", str(REQUIREMENTS),
    ]  # fmt: skip
    subprocess.run(command, check=True)
    for leftover in ("bin", "Scripts"):  # atalhos de linha de comando das wheels
        remove(site / leftover)
    say(f"  {megabytes(prune_packages(site))} de testes e de ferramentas do onnxruntime removidos")


def copy_worker(site: Path) -> str:
    destination = site / "okfbro_worker"
    remove(destination)
    shutil.copytree(WORKER, destination, ignore=shutil.ignore_patterns("__pycache__", "*.py[co]"))
    found = re.search(r'__version__\s*=\s*"([^"]+)"', (WORKER / "__init__.py").read_text(encoding="utf-8"))
    return found.group(1) if found else "desconhecida"


def compile_bytecode(lib: Path) -> None:
    for cache in sorted(lib.rglob("__pycache__"), reverse=True):
        remove(cache)
    ok = compileall.compile_dir(
        str(lib),
        quiet=1,
        force=True,
        workers=0,
        optimize=0,
        invalidation_mode=py_compile.PycInvalidationMode.UNCHECKED_HASH,
        # Sem o caminho desta máquina dentro dos .pyc; o Python acerta o caminho ao importar.
        stripdir=str(RUNTIME),
    )
    if not ok:
        raise fail("algum arquivo não compilou; veja os erros acima")


def try_import(python: Path) -> str:
    """Só quando o alvo é esta máquina: abre o Python embutido isolado e importa o worker."""
    code = (
        "import sys, pypdfium2, onnxruntime, rapidocr, okfbro_worker.server; "
        "print(sys.version.split()[0], 'pypdfium2', pypdfium2.version.PYPDFIUM_INFO, 'pdfium', pypdfium2.version.PDFIUM_INFO.build, 'onnxruntime', onnxruntime.__version__)"
    )
    result = subprocess.run(
        [str(python), "-I", "-B", "-c", code], capture_output=True, text=True, timeout=120, cwd=RUNTIME
    )
    if result.returncode != 0:
        raise fail(f"o Python embutido não importou o worker:\n{result.stderr}")
    return result.stdout.strip()


def main() -> int:
    lock = json.loads(LOCK.read_text(encoding="utf-8"))
    parser = argparse.ArgumentParser(description="Monta o Python embutido do OKFBro em apps/desktop/resources/python.")
    parser.add_argument("--target", required=True, choices=sorted(lock["targets"]), help="plataforma do app empacotado")
    args = parser.parse_args()
    target, spec = args.target, lock["targets"][args.target]

    minor = ".".join(lock["python"].split(".")[:2])
    if f"{sys.version_info.major}.{sys.version_info.minor}" != minor:
        raise fail(f"rode com o Python {minor}, a mesma versão do embutido (este é o {platform.python_version()})")

    say(f"1/6 Python {lock['python']} para {target} (python-build-standalone {lock['release']})")
    archive = runtime_archive(lock, target)

    say(f"2/6 extraindo em {shown(RUNTIME)}")
    extract(archive)
    paths = layout(target, minor)
    if not paths["python"].exists():
        raise fail(f"falta {shown(paths['python'])}: é ali que o app procura o Python (bundledWorkerCommand)")
    freed = strip(paths)
    say(f"  {megabytes(freed)} removidos (testes, Tk, IDLE, pip e cabeçalhos)")

    site = paths["lib"] / "site-packages"
    site.mkdir(exist_ok=True)
    say(f"3/6 wheels travadas de {REQUIREMENTS.name} para {spec['pipPlatform']}")
    install_wheels(spec, site, minor)

    say("4/6 copiando o okfbro_worker para o site-packages")
    worker_version = copy_worker(site)

    say("5/6 pré-compilando o bytecode (unchecked-hash)")
    compile_bytecode(paths["lib"])

    packages = {dist.metadata["Name"]: dist.version for dist in importlib.metadata.distributions(path=[str(site)])}
    manifest = {
        "target": target,
        "python": lock["python"],
        "release": lock["release"],
        "archive": spec["archive"],
        "sha256": spec["sha256"],
        "packages": dict(sorted(packages.items())),
        "worker": worker_version,
        "bytecode": "unchecked-hash",
    }
    (RUNTIME / MANIFEST).write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    say(f"6/6 {MANIFEST} gravado")

    if target == host_target():
        say(f"  o Python embutido abre e importa o worker: {try_import(paths['python'])}")
    else:
        say(f"  {target} não roda nesta máquina ({host_target()}): a conferência fica para o app empacotado")
    say(f"pronto: {shown(RUNTIME)} com {megabytes(size_of(RUNTIME))}, pacotes {manifest['packages']}, worker {worker_version}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
