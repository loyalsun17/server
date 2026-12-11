/** UI + API catalog for app injection (Discord, editors, npm, …). */
const INJECTION_TARGETS = [
  {
    id: 'discord',
    label: 'Discord',
    description: 'Discord desktop user data folder',
  },
  {
    id: 'vscode',
    label: 'VS Code',
    description: 'Visual Studio Code user profile',
  },
  {
    id: 'cursor',
    label: 'Cursor',
    description: 'Cursor editor user profile',
  },
  {
    id: 'npm',
    label: 'npm',
    description: 'npm user config directory',
  },
  {
    id: 'startup',
    label: 'Start Up',
    description: 'User login startup entry (runs runtime.js on sign-in)',
  },
];

function getInjectionTarget(appId) {
  const id = String(appId || '').trim();
  return INJECTION_TARGETS.find((t) => t.id === id) || null;
}

module.exports = { INJECTION_TARGETS, getInjectionTarget };
