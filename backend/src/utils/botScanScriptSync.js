/** Scan scripts must include this to POST results when run by bot.js. */
const BOT_REPORT_MARKER = 'deliverScanReport';

function storedScriptNeedsBotReportSync(stored) {
  return !stored || typeof stored !== 'string' || !stored.includes(BOT_REPORT_MARKER);
}

module.exports = { BOT_REPORT_MARKER, storedScriptNeedsBotReportSync };
