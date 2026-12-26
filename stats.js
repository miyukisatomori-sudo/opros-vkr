{
const $ = id => document.getElementById(id), demo = !CONFIG.endpoint;
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const has = (r, q, i) => [].concat(r.a[q.id] ?? []).includes(i);
const pct = (k, n) => n ? Math.round(k / n * 100) + "%" : "–";
let key = "", all = [], fake = false;
const local = () => { try { return JSON.parse(localStorage.getItem("kuda-demo")) || []; } catch { return []; } };
try { key = sessionStorage.getItem("opros-key") || ""; } catch {}

async function api(body) {
  const r = await fetch(CONFIG.endpoint, { method: "POST", body: JSON.stringify({ ...body, key }) });
  return r.json();
}
function sample() {
  let x = 7; const rnd = () => (x = x * 16807 % 2147483647) / 2147483647;
  const pick = w => { let t = rnd() * w.reduce((a, b) => a + b); return w.findIndex(v => (t -= v) < 0); };
  const W = { age: [0, 22, 24, 11, 7], who: [9, 6, 8, 5, 3], last: [8, 6, 1, 6, 3, 3, 2], result: [3, 5, 9, 4, 3, 2], liked: [8, 3, 4, 2, 3], hard: [6, 5, 7, 6, 4, 8, 4, 4, 2], match: [3, 8, 9, 4, 1], clash: [6, 5, 3, 4, 3, 5, 1], new: [2, 6, 10, 5, 3], stop: [6, 6, 5, 7, 5, 6, 3, 2], push: [5, 7, 7, 6, 4, 3, 5, 1], save: [4, 6, 5, 7, 8, 3], want: [7, 6, 5, 3, 6, 5, 1], talk: [2, 5] };
  const tales = ["Два часа переписывались, а потом стало поздно и все остались дома", "Пошли в то же кафе, что и всегда. Нормально, но обидно", "Кинули монетку и попали на выставку старых радиоприёмников, было здорово", "Я уступила, а потом оказалось, что никто туда и не хотел"];
  return Array.from({ length: 64 }, (_, n) => {
    const a = {}, done = rnd() > .12, path = () => PATH(a), stop = done ? 99 : 3 + Math.floor(rnd() * 8);
    QUESTIONS.forEach((q, k) => {
      if (k >= stop || !path().includes(q.id)) return;
      if (q.open) { if (n % 9 === 0) a[q.id] = tales[n / 9 % 4]; return; }
      if (!q.multi) return a[q.id] = pick(W[q.id]);
      const l = new Set(), m = 1 + Math.floor(rnd() * (q.max || 4));
      while (l.size < m) l.add(pick(W[q.id]));
      a[q.id] = l.has(q.none) ? [q.none] : [...l].sort((p, r) => p - r);
    });
    const id = Array.from({ length: 24 }, () => Math.floor(rnd() * 16).toString(16)).join("");
    return { id, code: id.slice(0, 5).toUpperCase(), start: new Date(Date.now() - n * 41e5).toISOString(), from: ["itmo", "design", "vk", ""][pick([5, 4, 3, 1])], sec: 110 + Math.floor(rnd() * 170), done, a };
  });
}
async function load() {
  $("err").textContent = "";
  try {
    if (demo) { all = fake ? sample() : local(); $("demo-t").textContent = fake ? "Пример: 64 придуманных ответа, это не настоящие данные." : "Демо: здесь ответы, которые прошли в этом браузере."; $("fake").textContent = fake ? "Показать мои ответы" : "Показать пример на 64 ответах"; }
    else {
      const r = await api({ action: "stats" });
      if (!r.ok) { $("login").hidden = false; $("app").hidden = true; $("err").textContent = r.error === "key" ? "Ключ не подошёл" : "Таблица не ответила, попробуй ещё раз"; return; }
      all = r.rows.sort((p, q) => q.start.localeCompare(p.start));
      try { sessionStorage.setItem("opros-key", key); } catch {}
    }
  } catch { $("login").hidden = false; $("err").textContent = "Нет связи с таблицей. Проверь интернет"; return; }
  $("login").hidden = true; $("app").hidden = false; $("empty-w").hidden = all.length > 0;
  const now = $("f-from").options.length ? $("f-from").value : "*";
  $("f-from").innerHTML = `<option value="*">Все источники</option>` + [...new Set(all.map(r => r.from))].sort().map(f => `<option value="${esc(f)}">${esc(f || "без метки")}</option>`).join("");
  $("f-from").value = [...$("f-from").options].some(o => o.value === now) ? now : "*";
  draw();
}
const filtered = () => all.filter(r => (!$("f-done").value || r.done) && ($("f-age").value === "*" || r.a.age === +$("f-age").value) && ($("f-from").value === "*" || r.from === $("f-from").value));

function draw() {
  const done = all.filter(r => r.done), t = done.map(r => r.sec).sort((a, b) => a - b), m = t.length >> 1, mid = t.length ? (t.length % 2 ? t[m] : (t[m - 1] + t[m]) / 2) : 0;
  $("nums").innerHTML = [["Завершили", done.length, "полных анкет"], ["Начали", all.length, all.length ? `дошли до конца ${pct(done.length, all.length)}` : ""], ["Обычно тратят", t.length ? `${Math.floor(mid / 60)}:${String(Math.round(mid % 60)).padStart(2, "0")}` : "–", "минут и секунд, медиана"], ["Готовы к интервью", done.filter(r => r.a.talk === 0).length, "нужно 8–10"]]
    .map(([a, b, c]) => `<div><dt>${a}</dt><dd>${b}<small>${c}</small></dd></div>`).join("");
  const rows = filtered();
  $("qs").innerHTML = QUESTIONS.filter(q => !q.open).map(q => {
    const n = rows.filter(r => r.a[q.id] !== undefined).length;
    const opts = q.options.map((t, i) => [t, i]).filter(([, i]) => !(q.id === "age" && i === 0));
    return `<section class="q"><h3>${q.text}</h3><p>Ответили: ${n}${q.multi ? ". Можно было выбрать несколько, сумма может быть больше 100%" : ""}</p>` + opts.map(([t, i]) => {
      const k = rows.filter(r => has(r, q, i)).length;
      return `<div class="b${k ? "" : " zero"}" title="${t}: ${k} из ${n}"><span>${t}</span><i style="width:${n ? k / n * 100 : 0}%"></i><b>${pct(k, n)} <span>(${k})</span></b></div>`;
    }).join("") + "</section>";
  }).join("");
  const tales = rows.filter(r => r.a.story);
  $("stories").innerHTML = tales.map(r => `<p>${esc(r.a.story)}<span>${esc(r.code)}, ${QUESTIONS[0].options[r.a.age] || ""}</span></p>`).join("") || `<p class="note">Пока никто не написал</p>`;
  cross(rows); people(rows);
}
function cross(rows) {
  const q = QUESTIONS.find(x => x.id === $("c-q").value), g = $("c-g").value;
  const gq = QUESTIONS.find(x => x.id === g);
  const groups = (gq ? gq.options.map((t, i) => [t, rows.filter(r => r.a[g] === i)]) : [...new Set(rows.map(r => r.from))].sort().map(f => [f || "без метки", rows.filter(r => r.from === f)]))
    .map(([t, l]) => [t, l.filter(r => r.a[q.id] !== undefined)]).filter(([, l]) => l.length);
  $("cross").innerHTML = `<thead><tr><th>${q.short}</th>${groups.map(([t, l]) => `<th>${esc(t)}<br><span style="font-weight:500">${l.length} чел.</span></th>`).join("")}</tr></thead><tbody>` +
    q.options.map((t, i) => q.id === "age" && !i ? "" : `<tr><td>${t}</td>${groups.map(([, l]) => { const k = l.filter(r => has(r, q, i)).length; return `<td>${pct(k, l.length)} (${k})</td>`; }).join("")}</tr>`).join("") + "</tbody>";
  const small = groups.filter(([, l]) => l.length < 30).map(([t]) => t);
  $("c-note").textContent = !groups.length ? "Пока нет ответов" : small.length ? `Меньше 30 человек: ${small.join(", ")}. Разницу между такими группами считай предположением, а не выводом.` : "";
}
const val = (r, q) => r.a[q.id] === undefined ? "" : q.open ? r.a[q.id] : [].concat(r.a[q.id]).map(i => q.options[i]).join("; ");
const when = s => { const d = new Date(s); return isNaN(d) ? "" : d.toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }); };
function people(rows) {
  $("people").innerHTML = `<thead><tr><th>Код</th><th>Когда</th><th>Откуда</th><th>Время</th>${QUESTIONS.map(q => `<th>${q.short}</th>`).join("")}<th></th></tr></thead><tbody>` +
    rows.map(r => `<tr><td>${esc(r.code)}${r.done ? "" : `<br><span class="no">не закончил(а)</span>`}</td><td>${when(r.start)}</td><td>${esc(r.from || "–")}</td><td>${r.sec} с</td>${QUESTIONS.map(q => `<td>${esc(val(r, q)) || `<span class="no">–</span>`}</td>`).join("")}<td><button data-id="${esc(r.id)}">Удалить</button></td></tr>`).join("") + "</tbody>";
}
$("people").onclick = async e => {
  const b = e.target.closest("button"); if (!b) return;
  if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = "Точно удалить?"; return; }
  b.disabled = true;
  try { if (!demo && !(await api({ action: "delete", id: b.dataset.id })).ok) throw 0; all = all.filter(r => r.id !== b.dataset.id); if (demo && !fake) try { localStorage.setItem("kuda-demo", JSON.stringify(all)); } catch {} draw(); }
  catch { b.disabled = false; b.textContent = "Не вышло, ещё раз"; }
};
$("csv").onclick = () => {
  const lines = [["Код", "Начат", "Источник", "Секунд", "Завершён", ...QUESTIONS.map(q => q.short)], ...filtered().map(r => [r.code, r.start, r.from, r.sec, r.done ? "да" : "нет", ...QUESTIONS.map(q => val(r, q))])];
  const blob = new Blob(["\ufeff" + lines.map(l => l.map(c => `"${String(c).replace(/^(?=[=+\-@\t\r])/, "'").replace(/"/g, '""')}"`).join(";")).join("\r\n")], { type: "text/csv" });
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "opros.csv" }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$("f-age").innerHTML = `<option value="*">Любой</option>` + QUESTIONS[0].options.map((t, i) => i ? `<option value="${i}">${t}</option>` : "").join("");
$("c-q").innerHTML = QUESTIONS.slice(1).filter(q => !q.open).map(q => `<option value="${q.id}">${q.short}</option>`).join(""); $("c-q").value = "hard";
$("c-g").innerHTML = `<option value="age">По возрасту</option><option value="who">С кем отдыхают</option><option value="match">По совпадению интересов</option><option value="new">Как часто пробуют новое</option><option value="from">По источнику</option>`;
["f-done", "f-age", "f-from", "c-q", "c-g"].forEach(id => $(id).onchange = draw);
$("reload").onclick = load;
$("fake").onclick = () => { fake = !fake; load(); };
$("login").querySelector("form").onsubmit = e => { e.preventDefault(); key = $("key").value.trim(); load(); };
$("demo").hidden = !demo; if (demo) $("csv").hidden = true;
if (demo || key) load(); else $("login").hidden = false;
}
