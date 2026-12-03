const CONFIG_ = {
  siteOrigin: 'https://llflagmanll.github.io',
  responseSheet: 'Ответы',
  answerColumns: [
    'mood', 'moodNote', 'strength', 'obstacles', 'obstaclesOther',
    'obstacleNote', 'fairness', 'behavior', 'speaking', 'speakingNote',
    'channels', 'channelsOther', 'change',
  ],
  multiple: ['obstacles', 'channels'],
};

function doPost(event) {
  let id = '';
  try {
    const raw = event.parameter.payload;
    if (typeof raw !== 'string' || raw.length > 20500) return receipt_(id, false);
    const data = JSON.parse(raw);
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(data.id)) return receipt_(id, false);
    id = data.id;
    if (data.website || !data.answers || typeof data.answers !== 'object') return receipt_(id, false);
    const answers = CONFIG_.answerColumns.map((key) => answerValue_(data.answers[key], key));
    if (!answers.some(Boolean)) return receipt_(id, false);

    const lock = LockService.getScriptLock();
    lock.waitLock(12000);
    try {
      const sheetId = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
      const book = SpreadsheetApp.openById(sheetId);
      const sheet = book.getSheetByName(CONFIG_.responseSheet);
      if (!sheet || sheet.getRange(1, 2).getValue() !== 'ID ответа') return receipt_(id, false);
      const last = sheet.getLastRow();
      const existing = last > 1 && sheet.getRange(2, 2, last - 1).createTextFinder(id).matchEntireCell(true).findNext();
      if (!existing) {
        if (last === sheet.getMaxRows()) sheet.insertRowsAfter(last, 100);
        const row = sheet.getRange(last + 1, 1, 1, answers.length + 2);
        row.setValues([[new Date(), id, ...answers]]);
        row.getCell(1, 1).setNumberFormat('dd.MM.yyyy HH:mm:ss');
        SpreadsheetApp.flush();
      }
    } finally {
      lock.releaseLock();
    }
    return receipt_(id, true);
  } catch (error) {
    console.error(error.name);
    return receipt_(id, false);
  }
}

function answerValue_(value, key) {
  if (CONFIG_.multiple.includes(key)) {
    if (!Array.isArray(value) || value.length > 2) throw new TypeError('choice count');
    return value.map((choice) => safeText_(choice, 180)).join(' / ');
  }
  return safeText_(value, key.endsWith('Other') ? 180 : 2000);
}

function safeText_(value, maxLength) {
  if (typeof value !== 'string' || value.length > maxLength) throw new TypeError('answer length');
  const text = value.trim();
  return /^[=+\-@]/.test(text) ? "'" + text : text;
}

function receipt_(id, ok) {
  const body = JSON.stringify({ type: 'sts-feedback-receipt', id, ok });
  return HtmlService.createHtmlOutput('<!doctype html><meta charset="utf-8"><script>window.top.postMessage('
    + body + ',' + JSON.stringify(CONFIG_.siteOrigin) + ');</script>')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
