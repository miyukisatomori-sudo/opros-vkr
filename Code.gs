/**
 * @OnlyCurrentDoc скрипт видит только эту таблицу, остальные файлы ему недоступны
 *
 * Приём ответов и статистика. Вставить в Google Таблицу: Расширения → Apps Script.
 * 1. Запустить setup() один раз: создаст лист и покажет ключ статистики в журнале.
 * 2. Развернуть → Новое развёртывание → Веб-приложение: запуск от моего имени, доступ у всех.
 */
const SHEET = "Куда пойдём"; // ответы прошлого опроса остаются на листе «Ответы»
const Q = {
  age: ["До 18", "18–24", "25–35", "36–45", "46 и старше"],
  who: ["С партнёром", "С одним другом или подругой", "С компанией друзей", "С семьёй", "Чаще всего в одиночку"],
  last: ["Один предложил, остальные согласились", "Обсуждали, пока не нашли общий вариант", "Голосовали или кинули жребий", "Выбрали то же, что обычно", "Нас позвали, решать не пришлось", "Так и не решили", "Не помню"],
  result: ["Попробовали новое для всех", "Попробовали новое для кого-то из нас", "Сходили в знакомое место", "Остались дома", "Встреча не состоялась", "Не помню"],
  liked: ["Всем", "Больше мне", "Больше другим", "Никому особенно", "Не знаю"],
  hard: ["Не знаем, что вообще есть", "Слишком много вариантов", "Разные вкусы", "Никто не хочет предлагать первым", "Боюсь предложить неудачное", "Не совпадает свободное время", "Разный бюджет", "Далеко ехать", "Ничего не мешает"],
  match: ["Почти полностью", "Во многом", "Примерно наполовину", "Мало в чём", "Почти ни в чём"],
  clash: ["Находим то, что понравится всем", "Уступаю я", "Уступают мне", "Делаем по очереди", "Каждый идёт по своим делам", "Откладываем встречу", "Такого не бывает"],
  new: ["Раз в неделю или чаще", "Раз в месяц", "Несколько раз в год", "Раз в год или реже", "Почти никогда"],
  stop: ["Вдруг не понравится", "Жалко денег", "Жалко времени", "Непонятно, чего ожидать", "Другие не захотят", "Лень искать и узнавать", "Неловко быть новичком", "Ничего не останавливает"],
  push: ["Понимать, чем это понравится мне", "Понимать, чем это понравится каждому из нас", "Фото и отзывы", "Совет знакомого", "Недорогой пробный вариант", "Возможность легко отменить", "Компания, которая уже согласна", "Ничего, я и так пробую новое"],
  save: ["В заметках", "В переписке", "В картах или закладках", "В сохранённом в соцсетях", "В голове", "Нигде не храню"],
  want: ["Подбор мест по интересам каждого", "Общий список, куда хочется сходить", "Случайный выбор из того, что всех устраивает", "Тайное голосование", "Поиск дня, когда все свободны", "Подсказка, что здесь понравится каждому", "Ничего из этого"],
  story: [],
  talk: ["Да", "Нет"]
};
const MULTI = ["hard", "stop", "push", "save", "want"];
const OPEN = ["story"];
const IDS = Object.keys(Q);
const HEAD = ["id", "Код", "Начат", "Обновлён", "Источник", "Секунд", "Завершён"].concat(["Возраст", "С кем отдыхают", "Как решили", "Что получилось", "Кому понравилось", "Что мешает договориться", "Совпадают ли интересы", "Когда хочется разного", "Как часто пробуют новое", "Что останавливает", "Что поможет решиться", "Где хранят идеи", "Что попробовали бы", "История", "Готовы к интервью"]);
const LIMIT = 5000;

function setup() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = book.getSheetByName(SHEET) || book.insertSheet(SHEET);
  if (!sheet.getLastRow()) {
    sheet.getRange(1, 1, sheet.getMaxRows(), HEAD.length).setNumberFormat("@");
    sheet.appendRow(HEAD);
    sheet.setFrozenRows(1);
  }
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty("KEY")) props.setProperty("KEY", (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, "").slice(0, 24));
  console.log("Ключ статистики: " + props.getProperty("KEY"));
}

function doPost(e) {
  try {
    const b = JSON.parse(e.postData.contents);
    if (b.action === "save") return out(save(b));
    const key = PropertiesService.getScriptProperties().getProperty("KEY");
    if (!key || b.key !== key) return out({ ok: false, error: "key" });
    if (b.action === "stats") return out({ ok: true, rows: rows() });
    if (b.action === "delete") return out(remove(b.id));
    return out({ ok: false, error: "action" });
  } catch (err) {
    console.error(err);
    return out({ ok: false, error: "server" });
  }
}
function doGet() { return out({ ok: true }); }
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function sheet_() { return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET); }

// Пропускает номера существующих вариантов и текст открытого вопроса, остальное отбрасывает
function answers_(raw) {
  const a = {};
  IDS.forEach(id => {
    const v = raw && raw[id], ok = i => Number.isInteger(i) && i >= 0 && i < Q[id].length;
    if (OPEN.includes(id)) { if (typeof v === "string" && v.trim()) a[id] = v.trim().slice(0, 500).replace(/^(?=[=+\-@])/, " "); }
    else if (MULTI.includes(id)) { if (Array.isArray(v)) { const l = [...new Set(v.filter(ok))]; if (l.length) a[id] = l; } }
    else if (ok(v)) a[id] = v;
  });
  return a;
}
function save(b) {
  if (!/^[0-9a-f]{24}$/.test(b.id)) return { ok: false, error: "id" };
  const a = answers_(b.answers);
  if (!a.age) return { ok: false, error: "age" }; // нет возраста или младше 18: не храним
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sheet = sheet_(), n = find_(sheet, b.id), now = new Date().toISOString();
    if (!n && sheet.getLastRow() > LIMIT) return { ok: false, error: "limit" };
    const old = n ? sheet.getRange(n, 1, 1, HEAD.length).getDisplayValues()[0] : null;
    if (old && old[6] === "да" && !b.done) return { ok: true };
    const from = String(b.from || "").replace(/[^a-z0-9_-]/g, "").slice(0, 24);
    const row = [b.id, b.id.slice(0, 5).toUpperCase(), old ? old[2] : now, now, from, String(Math.min(Math.max(Math.round(+b.sec) || 0, 0), 86400)), b.done === true ? "да" : "нет"]
      .concat(IDS.map(id => a[id] === undefined ? "" : OPEN.includes(id) ? a[id] : [].concat(a[id]).map(i => Q[id][i]).join("; ")));
    sheet.getRange(n || sheet.getLastRow() + 1, 1, 1, HEAD.length).setNumberFormat("@").setValues([row]);
    SpreadsheetApp.flush();
    return { ok: true };
  } finally { lock.releaseLock(); }
}
function find_(sheet, id) {
  const last = sheet.getLastRow();
  if (last < 2) return 0;
  const i = sheet.getRange(2, 1, last - 1, 1).getDisplayValues().findIndex(r => r[0] === id);
  return i < 0 ? 0 : i + 2;
}
function rows() {
  const sheet = sheet_(), last = sheet.getLastRow();
  if (last < 2) return [];
  return sheet.getRange(2, 1, last - 1, HEAD.length).getDisplayValues().filter(r => r[0]).map(r => {
    const a = {};
    IDS.forEach((id, k) => {
      if (OPEN.includes(id)) { if (r[7 + k]) a[id] = r[7 + k].trim(); return; }
      const l = r[7 + k].split("; ").map(t => Q[id].indexOf(t)).filter(i => i >= 0);
      if (l.length) a[id] = MULTI.includes(id) ? l : l[0];
    });
    return { id: r[0], code: r[1], start: r[2], from: r[4], sec: +r[5], done: r[6] === "да", a };
  });
}
function remove(id) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { const sheet = sheet_(), n = find_(sheet, id); if (n) sheet.deleteRow(n); return { ok: !!n }; }
  finally { lock.releaseLock(); }
}
