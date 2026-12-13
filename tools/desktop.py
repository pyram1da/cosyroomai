"""Build HTML and the macOS bundle. Windows launcher is opt-in."""
import argparse
import hashlib
import os
from pathlib import Path
import plistlib
import shutil
import stat
import struct
import subprocess
from tempfile import mkdtemp
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

import standalone

ROOT = standalone.ROOT
VERSION = "2.0.1"
OUT = ROOT / "tmp" / "desktop"
WIN = OUT / "CosyRoomAI-Windows-x64.exe"
MAC = OUT / "CosyRoomAI-macOS-Universal.zip"
HTML = standalone.OUT
BINARY = "CosyRoomAI"


def run(*cmd, cwd=ROOT, **env):
    subprocess.run(cmd, check=True, cwd=cwd, env={**os.environ, **env})


def compile_go(src, system, cpu, dest):
    flags = "-s -w" + (" -H=windowsgui" if system == "windows" else "")
    run("go", "build", "-trimpath", "-buildvcs=false", "-ldflags", flags,
        "-o", dest, ".", cwd=src, CGO_ENABLED="0", GOOS=system, GOARCH=cpu,
        GO111MODULE="off", GOPROXY="off")


def universal(slices):
    # FAT_MAGIC + two fat_arch records. Use 16 KiB alignment for both CPUs.
    buf = bytearray(struct.pack(">II", 0xCAFEBABE, 2) + bytes(40))
    for i, (arch, file) in enumerate(slices):
        data = file.read_bytes()
        magic, cpu, subtype, kind = struct.unpack_from("<4I", data)
        if (magic, cpu, kind) != (0xFEEDFACF, arch, 2):
            raise ValueError(f"Bad Mach-O architecture for {file}")
        buf.extend(bytes(-len(buf) % 16384))
        struct.pack_into(">5I", buf, 8 + 20*i, cpu, subtype, len(buf), len(data), 14)
        buf.extend(data)
    return bytes(buf)


def check_integrity(binary, contents):
    """Verify pages and bundle digests for an ad-hoc (no CMS identity) Mach-O."""
    cursor = 32
    for _ in range(struct.unpack_from("<I", binary, 16)[0]):
        code, length = struct.unpack_from("<II", binary, cursor)
        if code == 0x1D:  # LC_CODE_SIGNATURE
            start, size = struct.unpack_from("<II", binary, cursor+8)
            break
        cursor += length
    else:
        raise ValueError("Missing code signature")
    signature = binary[start:start+size]
    magic, _, count = struct.unpack_from(">3I", signature)
    if magic != 0xFADE0CC0:
        raise ValueError("Not a signature superblob")
    slots = {}
    for i in range(count):
        key, offset = struct.unpack_from(">II", signature, 12+i*8)
        length = struct.unpack_from(">I", signature, offset+4)[0]
        slots[key] = signature[offset:offset+length]
    cd = slots[0]
    magic, _, _, flags, table, _, special, pages, limit = struct.unpack_from(">9I", cd)
    step = 1 << cd[39]
    if (magic != 0xFADE0C02 or not flags & 2 or cd[36:38] != bytes([32, 2])
            or start != limit or pages != (limit+step-1)//step or special != 3):
        raise ValueError("Unexpected ad-hoc CodeDirectory")
    segments = [(contents / "_CodeSignature/CodeResources").read_bytes(),
                slots[2], (contents / "Info.plist").read_bytes()]
    segments.extend(binary[i:min(i+step, limit)] for i in range(0, limit, step))
    digests = b"".join(hashlib.sha256(data).digest() for data in segments)
    if cd[table-32*special:table+32*pages] != digests:
        raise ValueError("CodeDirectory digest mismatch")


def package_mac(src, work):
    bundle = work / "Cosy Room AI.app"
    contents = bundle / "Contents"
    resources = contents / "Resources"
    resources.mkdir(parents=True)
    exe = contents / "MacOS" / BINARY
    exe.parent.mkdir()
    plist = {
        "CFBundleName": "Cosy Room AI",
        "CFBundleDisplayName": "Cosy Room AI",
        "CFBundlePackageType": "APPL",
        "CFBundleExecutable": BINARY,
        "CFBundleShortVersionString": VERSION,
        "CFBundleVersion": VERSION,
        "CFBundleIconFile": BINARY + ".icns",
        "CFBundleIdentifier": "io.github.pyram1da.cosyroomai",
        "CFBundleDevelopmentRegion": "ru",
        "CFBundleInfoDictionaryVersion": "6.0",
        "LSMinimumSystemVersion": "13.0",
    }
    (contents / "Info.plist").write_bytes(plistlib.dumps(plist))
    for asset in (HTML, OUT / "CosyRoomAI.icns"):
        shutil.copyfile(asset, resources / asset.name)
    compile_go(src, "darwin", "amd64", work / "intel")
    compile_go(src, "darwin", "arm64", work / "apple")
    exe.write_bytes(universal([(0x01000007, work / "intel"), (0x0100000C, work / "apple")]))

    # Ad-hoc integrity signature only. Never read a local developer identity.
    empty = work / "empty.toml"
    empty.touch()
    run("rcodesign", "sign", "-C", empty, "--timestamp-url", "none", bundle)
    with ZipFile(MAC, "w") as archive:
        for path in sorted(bundle.rglob("*")):
            if not path.is_file():
                continue
            entry = ZipInfo(path.relative_to(work).as_posix())
            entry.create_system = 3
            entry.external_attr = (stat.S_IFREG | (0o755 if path == exe else 0o644)) << 16
            archive.writestr(entry, path.read_bytes(), compress_type=ZIP_DEFLATED)
    with ZipFile(MAC) as archive:
        name = exe.relative_to(work).as_posix()
        if archive.testzip() or archive.getinfo(name).external_attr >> 16 != 0o100755:
            raise ValueError("Invalid archive or lost execute permissions")
        app = archive.read(name)
        if struct.unpack_from(">II", app) != (0xCAFEBABE, 2):
            raise ValueError("Not a universal executable")
        for i, expected in enumerate((0x01000007, 0x0100000C)):
            cpu, _, offset, size, power = struct.unpack_from(">5I", app, 8 + i*20)
            if (cpu != expected or offset % (1 << power) or offset + size > len(app)
                    or struct.unpack_from("<I", app, offset+4)[0] != cpu):
                raise ValueError("Bad architecture or offset")
            check_integrity(app[offset:offset+size], contents)
        prefix = bundle.name + "/Contents/"
        if archive.read(prefix + "Resources/" + HTML.name) != HTML.read_bytes():
            raise ValueError("Unexpected Mac payload")
        signed = plistlib.loads(archive.read(prefix + "_CodeSignature/CodeResources"))
        for file in ("CosyRoomAI.html", "CosyRoomAI.icns"):
            key = "Resources/" + file
            if signed["files2"][key]["hash2"] != hashlib.sha256(archive.read(prefix + key)).digest():
                raise ValueError("Resource digest mismatch")


def build(windows=False):
    standalone.build()
    run("node", "tools/desktop-icons.cjs")
    work = Path(mkdtemp(prefix="build-", dir=OUT))
    src = work / "src"
    src.mkdir()
    for path in (ROOT / "desktop").glob("*.go"):
        shutil.copyfile(path, src / path.name)
    package_mac(src, work)
    files = [MAC, HTML]
    if windows:
        package_windows(src, work)
        files.append(WIN)
    checks = [f"{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.name}\n" for p in files]
    (OUT / "SHA256SUMS.txt").write_bytes("".join(checks).encode("ascii"))
    print("".join(checks))


def package_windows(src, work):
    shutil.copyfile(HTML, src / HTML.name)
    run("go-winres", "simply", "--arch", "amd64", "--manifest", "gui",
        "--icon", OUT / "CosyRoomAI.ico", "--product-name", "Cosy Room AI",
        "--product-version", VERSION, "--file-version", VERSION,
        "--file-description", "Cosy Room AI", "--original-filename", WIN.name, cwd=src)
    compile_go(src, "windows", "amd64", WIN)
    # Exercise the real packaged binary without changing the user's profile.
    profile = work / "Проверка запуска"
    for _ in range(2):
        run(WIN, "--prepare-only", LOCALAPPDATA=str(profile))
        if (profile / "CosyRoomAI/web/index.html").read_bytes() != HTML.read_bytes():
            raise ValueError("Unexpected Windows payload")
    print("Verified Windows payload:", profile / "CosyRoomAI/web/index.html")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--windows", action="store_true", help="Also build the Windows launcher")
    build(windows=parser.parse_args().windows)
