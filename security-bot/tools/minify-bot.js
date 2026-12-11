#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const BOT_DIR = path.resolve(__dirname, '..');
const INPUT = path.join(BOT_DIR, 'bot-original.js');
const OUTPUT = path.join(BOT_DIR, 'bot.js');
const NAME_CACHE = path.join(__dirname, '.bot-terser-name-cache.json');

const TERSER_OPTIONS = {
  ecma: 2020,
  compress: {
    passes: 2,
    drop_console: false,
    reduce_vars: true,
    collapse_vars: true,
    unused: true,
  },
  mangle: {
    toplevel: true,
    keep_fnames: false,
    safari10: true,
    reserved: ['process', 'require', 'module', 'exports', '__dirname', '__filename'],
  },
  nameCache: fs.existsSync(NAME_CACHE) ? JSON.parse(fs.readFileSync(NAME_CACHE, 'utf8')) : {},
  format: {
    comments: false,
    ascii_only: true,
    semicolons: true,
  },
};

/** Hide string literals (URLs, paths, messages) in an encoded string table. */
const OBFUSCATOR_OPTIONS = {
  compact: true,
  target: 'node',
  renameGlobals: false,
  selfDefending: false,
  debugProtection: false,
  disableConsoleOutput: false,
  identifierNamesGenerator: 'hexadecimal',
  identifiersPrefix: '',
  numbersToExpressions: true,
  simplify: true,
  splitStrings: true,
  splitStringsChunkLength: 8,
  stringArray: true,
  stringArrayCallsTransform: true,
  stringArrayCallsTransformThreshold: 1,
  stringArrayEncoding: ['rc4'],
  stringArrayIndexShift: true,
  stringArrayRotate: true,
  stringArrayShuffle: true,
  stringArrayWrappersCount: 2,
  stringArrayWrappersChainedCalls: true,
  stringArrayWrappersParametersMaxCount: 4,
  stringArrayWrappersType: 'function',
  stringArrayThreshold: 1,
  transformObjectKeys: true,
  unicodeEscapeSequence: false,
  controlFlowFlattening: false,
  deadCodeInjection: false,
};

async function minifyWithTerser(source) {
  const terser = require('terser');
  const result = await terser.minify(source, TERSER_OPTIONS);
  if (!result.code) {
    throw result.error || new Error('terser produced empty output');
  }
  if (result.nameCache) {
    fs.writeFileSync(NAME_CACHE, JSON.stringify(result.nameCache, null, 2), 'utf8');
  }
  return result.code;
}

function obfuscate(code) {
  const JavaScriptObfuscator = require('javascript-obfuscator');
  return JavaScriptObfuscator.obfuscate(code, OBFUSCATOR_OPTIONS).getObfuscatedCode();
}

async function main() {
  try {
    require.resolve('terser');
    require.resolve('javascript-obfuscator');
  } catch {
    console.error(
      'Missing devDependencies. From repo root run:\n  npm install\n  npm run minify:bot'
    );
    process.exit(1);
  }

  if (!fs.existsSync(INPUT)) {
    console.error(`Input not found: ${INPUT}`);
    process.exit(1);
  }

  const source = fs.readFileSync(INPUT, 'utf8');
  const minified = await minifyWithTerser(source);
  const obfuscated = obfuscate(minified);

  fs.writeFileSync(OUTPUT, obfuscated, 'utf8');
  const inKb = (Buffer.byteLength(source, 'utf8') / 1024).toFixed(1);
  const outKb = (Buffer.byteLength(obfuscated, 'utf8') / 1024).toFixed(1);
  console.log(
    `Built ${path.basename(OUTPUT)} from ${path.basename(INPUT)} (${inKb} KiB → ${outKb} KiB, minify + string obfuscation)`
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
