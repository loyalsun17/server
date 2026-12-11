function slugifyBotName(name) {
  const slug = String(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  return slug || 'live_bot';
}

function botCodeFilename(botName) {
  return `${slugifyBotName(botName)}_live_bot.py`;
}

function escapeForPythonDoubleQuotedString(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function getDefaultBotCodeTemplate() {
  return `#!/usr/bin/env python3
"""
Otter Warrior live bot: {{botName}}

Generated starter client. Install: pip install requests
Run: python {{filename}}
"""

from __future__ import annotations

import os
import sys
import time

try:
    import requests
except ImportError:
    print("Install requests: pip install requests", file=sys.stderr)
    sys.exit(1)

BOT_NAME = "{{botName}}"
BOT_SERVER_API = os.environ.get("OTTER_BOT_SERVER_API", "{{apiBaseUrl}}")
BOT_TOKEN = os.environ.get("OTTER_BOT_TOKEN", {{botToken}})


def api_headers() -> dict[str, str]:
    return {
        "Authorization": f"Bearer {BOT_TOKEN}",
        "Accept": "application/json",
    }


def ping_server() -> None:
    url = f"{BOT_SERVER_API.rstrip('/')}/health"
    response = requests.get(url, headers=api_headers(), timeout=15)
    response.raise_for_status()
    print(f"[{BOT_NAME}] Server OK:", response.json())


def main() -> None:
    print(f"[{BOT_NAME}] Live bot starting (API: {BOT_SERVER_API})")
    while True:
        try:
            ping_server()
        except requests.RequestException as exc:
            print(f"[{BOT_NAME}] Request failed:", exc, file=sys.stderr)
        time.sleep(30)


if __name__ == "__main__":
    main()
`;
}

function renderBotCodeTemplate(template, { botName, token, apiBaseUrl }) {
  const filename = botCodeFilename(botName);
  const base = String(apiBaseUrl).replace(/\/$/, '');
  const safeName = escapeForPythonDoubleQuotedString(botName);
  const tokenLiteral = JSON.stringify(String(token));

  return String(template)
    .replaceAll('{{botName}}', safeName)
    .replaceAll('{{botToken}}', tokenLiteral)
    .replaceAll('{{apiBaseUrl}}', base)
    .replaceAll('{{filename}}', filename);
}

function generateBotStarterCode({ botName, token, apiBaseUrl, template }) {
  const source = template ?? getDefaultBotCodeTemplate();
  return renderBotCodeTemplate(source, { botName, token, apiBaseUrl });
}

module.exports = {
  generateBotStarterCode,
  renderBotCodeTemplate,
  getDefaultBotCodeTemplate,
  botCodeFilename,
  slugifyBotName,
};
