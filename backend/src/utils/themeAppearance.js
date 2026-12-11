function normalizeThemeAppearance(value) {
  return value === 'dark' ? 'dark' : 'light';
}

module.exports = { normalizeThemeAppearance };
