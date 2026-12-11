#!/usr/bin/env python3
"""Otter Warrior security guard bot — heartbeat every 10s."""

from __future__ import annotations

import getpass
import json
import os
import platform
import socket
import sys
import time
import urllib.error
import urllib.request

try:
    from dotenv import load_dotenv

    load_dotenv()
except ImportError:
    pass

POLL_SEC = 10

BOT_SERVER_API = os.environ.get("OTTER_BOT_SERVER_API", "http://localhost:4000/api").rstrip(
    "/"
)
BOT_TOKEN = os.environ.get("OTTER_BOT_TOKEN", "")
TARGET_KEY = os.environ.get("OTTER_TARGET_KEY", "")
DISPLAY_NAME = os.environ.get("OTTER_TARGET_NAME", "")
USERNAME = os.environ.get("OTTER_USERNAME", "")
PUBLIC_IP_TTL_SEC = 3600
_public_ip_cache: tuple[str | None, float] = (None, 0.0)


def local_ip() -> str | None:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8", 80))
            return s.getsockname()[0]
    except OSError:
        return None


def current_username() -> str | None:
    if USERNAME.strip():
        return USERNAME.strip()
    try:
        return getpass.getuser() or None
    except Exception:
        pass
    for key in ("USERNAME", "USER"):
        val = os.environ.get(key, "").strip()
        if val:
            return val
    return None


def default_target_key() -> str:
    if TARGET_KEY.strip():
        return TARGET_KEY.strip()
    hostname = socket.gethostname().strip() or "unknown-host"
    username = (current_username() or "").strip()
    return f"{hostname}#{username}" if username else hostname


def public_ip() -> str | None:
    global _public_ip_cache
    cached_ip, fetched_at = _public_ip_cache
    if cached_ip and (time.time() - fetched_at) < PUBLIC_IP_TTL_SEC:
        return cached_ip
    try:
        req = urllib.request.Request(
            "https://api.ipify.org?format=json",
            headers={"Accept": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=4) as res:
            data = json.loads(res.read().decode())
        ip = str(data.get("ip", "")).strip() or None
        _public_ip_cache = (ip, time.time())
        return ip
    except (urllib.error.URLError, OSError, json.JSONDecodeError, ValueError):
        return cached_ip


def post_heartbeat() -> None:
    if not BOT_TOKEN:
        print("Set OTTER_BOT_TOKEN", file=sys.stderr)
        sys.exit(1)

    hostname = socket.gethostname()
    payload = {
        "targetKey": default_target_key(),
        "displayName": DISPLAY_NAME.strip() or hostname,
        "hostname": hostname,
        "username": current_username(),
        "osType": platform.system(),
        "ipAddress": local_ip(),
        "publicIpAddress": public_ip(),
    }

    url = f"{BOT_SERVER_API}/bot/heartbeat"
    body = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=body,
        method="POST",
        headers={
            "Authorization": f"Bearer {BOT_TOKEN}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
    )

    with urllib.request.urlopen(req, timeout=15) as res:
        res.read()


def main() -> None:
    print(f"Security bot heartbeat → {BOT_SERVER_API}/bot/heartbeat every {POLL_SEC}s")
    while True:
        try:
            post_heartbeat()
            print(f"[ok] {time.strftime('%H:%M:%S')} heartbeat sent for {default_target_key()}")
        except urllib.error.HTTPError as exc:
            print(f"[error] HTTP {exc.code}: {exc.read().decode()}", file=sys.stderr)
        except urllib.error.URLError as exc:
            print(f"[error] {exc.reason}", file=sys.stderr)
        time.sleep(POLL_SEC)


if __name__ == "__main__":
    main()
