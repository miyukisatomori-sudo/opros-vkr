{
const $ = id => document.getElementById(id), KEY = "kuda-v1";
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} };
const newId = () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, "0")).join("");
// Откуда пришёл человек: ссылка вида …/?from=itmo
const from = (new URLSearchParams(location.search).get("from") || "").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 24);
let s = read() || { id: newId(), a: {}, at: -1, from, spent: 0 }, tick = Date.now();
const main = $("main");
$("demo").hidden = !!CONFIG.endpoint;

const code = () => s.id.slice(0, 5).toUpperCase();
// Свой порядок вариантов у каждого человека, но постоянный: «Другое» и «Ничего» всегда в конце
const order = q => {
  const l = q.options.map((_, i) => i), n = q.mix || 0;
  let x = parseInt(s.id.slice(0, 7), 16) + 1;
  for (let i = n - 1; i > 0; i--) { x = x * 16807 % 2147483647; const j = x % (i + 1); [l[i], l[j]] = [l[j], l[i]]; }
  return l;
};
const byId = id => QUESTIONS.find(q => q.id === id);
const spend = () => { const n = Date.now(); s.spent += Math.min(n - tick, 120000); tick = n; };
// Только ответы, которые остались на пути человека
const clean = () => Object.fromEntries(PATH(s.a).filter(id => s.a[id] !== undefined && s.a[id] !== "").map(id => [id, s.a[id]]));

async function send(done) {
  if (!CONFIG.endpoint) return;
  const r = await fetch(CONFIG.endpoint, { method: "POST", body: JSON.stringify({ action: "save", id: s.id, from: s.from, sec: Math.round(s.spent / 1000), done, answers: clean() }) });
  if (!(await r.json()).ok) throw Error("save");
}
// Отправляем по очереди, чтобы ранний ответ не перезаписал поздний
let line = Promise.resolve();
const queue = done => (line = line.catch(() => {}).then(() => send(done)));

function el(tag, props = {}, ...kids) { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; }
function show(...kids) { main.replaceChildren(...kids); scrollTo(0, 0); main.querySelector("h2").focus({ preventScroll: true }); }
const title = (t, m) => { const h = el("h2", { tabIndex: -1 }), i = m ? t.indexOf(m) : -1; i < 0 ? h.append(t) : h.append(t.slice(0, i), el("mark", { textContent: m }), t.slice(i + m.length)); return h; };
const pic = (n, alt, cls = "") => el("img", { src: n + ".webp", alt, className: cls });
const tag = t => el("span", { className: "tag", textContent: t });

// Плавная смена экрана: ответ подсвечивается, старый вопрос уезжает, новый приезжает.
// Пока идёт переход, лишние нажатия не считаются
const calm = matchMedia("(prefers-reduced-motion: reduce)"), wait = ms => new Promise(r => setTimeout(r, ms));
let busy = false;
async function turn(dir, change, hold = 0) {
  if (busy) return;
  if (calm.matches || !main.animate) return change();
  busy = true;
  try {
    if (hold) await wait(hold);
    const old = $("intro").hidden ? main : $("intro");
    const out = old.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: `translateX(${-48 * dir}px)` }], { duration: 220, easing: "ease-in", fill: "forwards" });
    await wait(230);
    change(); out.cancel();
    const now = $("intro").hidden ? main : $("intro");
    now.animate([{ opacity: 0, transform: `translateX(${64 * dir}px)` }, { opacity: 1, transform: "none" }], { duration: 380, easing: "cubic-bezier(.2,.8,.3,1)" });
    await wait(300);
  } finally { busy = false; }
}
function draw() {
  store();
  const path = PATH(s.a);
  $("intro").hidden = s.at >= 0; main.hidden = s.at < 0; $("top").hidden = s.at < 0 || s.done || s.young;
  if (s.at < 0) return;
  if (s.young) return show(tag("18+"), title("Спасибо за интерес!"), el("p", { textContent: "Опрос только для взрослых, поэтому дальше вопросов не будет. Ваш ответ не сохранён." }), pic("alpa", "Альпака", "bird"));
  if (s.done) return finish();
  const q = byId(path[s.at]), pct = Math.round(s.at / path.length * 100);
  $("prog").style.width = pct + "%"; $("prog").parentNode.setAttribute("aria-valuenow", pct);
  if (s.pause) {
    const p = PAUSES[s.pause], next = el("button", { className: "btn next", textContent: "Дальше" });
    next.onclick = () => turn(1, () => { s.pause = ""; tick = Date.now(); draw(); });
    return show(el("div", { className: "pause" }, tag(p.tag), pic(p.img, p.alt, "bird"), title(p.text), next));
  }
  const box = el("div", { className: "opts" }), num = el("div", { className: "ghost", textContent: s.at + 1 }), head = [num, tag(`${s.at + 1} из ${path.length}`), title(q.text, q.mark)];
  num.setAttribute("aria-hidden", "true");
  if (q.open) {
    const t = el("textarea", { id: "story", maxLength: 500, value: s.a[q.id] || "" }), next = el("button", { className: "btn next" });
    const name = () => next.textContent = t.value.trim() ? "Дальше" : "Пропустить";
    t.setAttribute("aria-label", q.text); name();
    t.oninput = () => { s.a[q.id] = t.value; name(); store(); };
    next.onclick = () => turn(1, () => { s.a[q.id] = t.value.trim(); advance(); });
    return show(...head, el("p", { className: "hint", textContent: "По желанию, пары фраз хватит. Не пишите имена и контакты" }), t, next);
  }
  if (q.multi) {
    const picked = new Set(s.a[q.id] || []), next = el("button", { className: "btn next", textContent: "Дальше", disabled: !picked.size });
    const boxes = [], sync = () => boxes.forEach(([c, i]) => { c.checked = picked.has(i); c.disabled = !c.checked && !!q.max && picked.size >= q.max && i !== q.none; });
    order(q).forEach(i => {
      const t = q.options[i], c = el("input", { type: "checkbox", id: q.id + i, checked: picked.has(i) });
      c.onchange = () => { if (!c.checked) picked.delete(i); else { if (i === q.none) picked.clear(); else picked.delete(q.none); picked.add(i); } sync(); s.a[q.id] = [...picked].sort((x, y) => x - y); next.disabled = !picked.size; store(); };
      boxes.push([c, i]); box.append(el("label", { className: "opt" }, c, t));
    });
    sync();
    next.onclick = () => turn(1, advance);
    show(...head, el("p", { className: "hint", textContent: q.max ? `Можно выбрать до ${q.max}` : "Можно выбрать несколько" }), box, next);
  } else {
    order(q).forEach(i => {
      const b = el("button", { className: "opt", textContent: q.options[i] });
      b.setAttribute("aria-pressed", s.a[q.id] === i);
      b.onclick = () => {
        if (busy) return;
        box.querySelectorAll(".opt").forEach(o => o.setAttribute("aria-pressed", o === b)); b.classList.add("picked");
        turn(1, () => { s.a[q.id] = i; if (q.id === "age" && i === 0) { s.young = true; s.a = {}; return draw(); } advance(); }, 380);
      };
      box.append(b);
    });
    show(...head, el("p", { className: "hint" }), box);
  }
}
// В демо ответы складываются в этом браузере, статистика читает их отсюда
function keep() {
  if (CONFIG.endpoint) return;
  try { const l = JSON.parse(localStorage.getItem("kuda-demo") || "[]").filter(r => r.id !== s.id); l.unshift({ id: s.id, code: code(), start: s.end, from: s.from, sec: Math.round(s.spent / 1000), done: true, a: clean() }); localStorage.setItem("kuda-demo", JSON.stringify(l.slice(0, 200))); } catch {}
}
function advance() {
  spend(); const was = PATH(s.a)[s.at]; s.at++;
  if (PAUSES[was]) s.pause = was;
  if (s.at >= PATH(s.a).length) return submit();
  queue(false).catch(() => {});
  draw();
}
async function submit() {
  store(); $("prog").style.width = "100%";
  show(title("Сохраняем ответы…"));
  try { await queue(true); s.done = true; s.end = new Date().toISOString(); keep(); draw(); }
  catch {
    const again = el("button", { className: "btn next", textContent: "Отправить ещё раз" }); again.onclick = submit;
    show(title("Не получилось отправить"), el("p", { className: "err", textContent: "Ответы остались на вашем устройстве. Проверьте интернет и нажмите кнопку ещё раз. Альпака уже пошла проверять провода." }), pic("alpa", "Альпака", "bird"), again);
  }
}
// Шутки по теме показываем только здесь, когда ответы уже сохранены: раньше они подсказали бы ответ
const PLACES = [["Поле", "Опять?"], ["Парикмахер", "Тебе бы не помешало"], ["Шаурмичная", "Вот это я понимаю"], ["Памятник", "Он нас уже узнаёт"], ["Балкон", "Там кот"], ["Другое поле", "Хоть что-то новое"], ["Вокзал", "И куда поедем?"], ["Пекарня", "Идём, пока не передумала"]];
function memes() {
  const N = PLACES.length, step = 360 / N, NS = "http://www.w3.org/2000/svg", xy = (r, d) => [r * Math.sin(d * Math.PI / 180), -r * Math.cos(d * Math.PI / 180)].map(v => v.toFixed(1)).join(" ");
  const box = el("div", { className: "wheel" });
  box.innerHTML = `<svg viewBox="-110 -118 220 228" role="img" aria-label="Барабан с местами для лам и альпак"><g id="disk">${PLACES.map(([t], i) => { const a = i * step - step / 2; return `<path d="M0 0L${xy(100, a)}A100 100 0 0 1 ${xy(100, a + step)}Z" fill="${i % 2 ? "#fff" : "#cbf02f"}" stroke="#1b1b1d" stroke-width="2.5"/><text transform="rotate(${i * step - 90}) translate(94 0)" text-anchor="end" dominant-baseline="central">${t}</text>`; }).join("")}<circle r="13" fill="#1b1b1d"/></g><path d="M-10 -116H10L0 -92Z" fill="#1b1b1d"/></svg>`;
  const disk = box.querySelector("#disk"), line = el("p", { className: "say", textContent: "Лама и альпака не могут решить, куда идти. Помогите им" }), go = el("button", { className: "btn", textContent: "Крутить барабан" });
  line.setAttribute("aria-live", "polite");
  let at = 0, last = -1;
  go.onclick = async () => {
    let k; do k = Math.floor(Math.random() * N); while (k === last); last = k;
    const to = Math.ceil(at / 360) * 360 + 1440 - k * step;
    go.disabled = true; line.textContent = "Крутится…";
    if (!calm.matches && disk.animate) { disk.animate([{ transform: `rotate(${at}deg)` }, { transform: `rotate(${to}deg)` }], { duration: 2600, easing: "cubic-bezier(.12,.7,.1,1)" }); await wait(2600); }
    disk.style.transform = `rotate(${to}deg)`; at = to;
    line.textContent = `${PLACES[k][0]}. «${PLACES[k][1]}»`; go.textContent = "Крутить ещё"; go.disabled = false;
  };
  const say = (who, t) => el("p", { className: who }, t);
  return el("section", { className: "memes" }, el("h3", { textContent: "А теперь можно выдохнуть" }),
    el("figure", {}, el("figcaption", {}, line), box, el("div", { className: "two" }, go)),
    el("figure", {}, el("figcaption", { textContent: "Чат «Идём гулять», 47 сообщений" }), el("div", { className: "chat" }, say("l", "Куда пойдём?"), say("r", "Мне всё равно, выбирай ты"), say("l", "Тогда в поле"), say("r", "Только не в поле"), pic("spor", "Альпака и лама недовольны друг другом")), el("div", { className: "clock" }, "Прошло ", tag("3 часа"))));
}
function finish() {
  const again = el("button", { className: "btn next light", textContent: "Пройти ещё раз (только в демо)" });
  again.onclick = () => { s = { id: newId(), a: {}, at: -1, from, spent: 0 }; draw(); scrollTo(0, 0); };
  const tail = [memes(), ...(CONFIG.endpoint ? [] : [again])];
  if (s.a.talk !== 0) return show(title("Спасибо, ответы записаны!"), el("p", { textContent: "Это всё, страницу можно закрывать." }), ...tail);
  const text = `Здравствуйте! Готов(а) к интервью о том, как мы выбираем, куда пойти. Мой код: ${code()}`;
  show(title("Спасибо! Ответы записаны"),
    el("p", { textContent: "Вы согласились на интервью. Нажмите кнопку, откроется Telegram с готовым сообщением, его нужно только отправить. Я отвечу, и договоримся о времени." }),
    el("a", { className: "btn next", textContent: "Записаться на интервью в Telegram", href: `https://t.me/${CONFIG.telegram}?text=${encodeURIComponent(text)}`, target: "_blank", rel: "noopener" }),
    el("p", { className: "why" }, "Код ", el("b", { className: "code", textContent: code() }), " уже вписан в сообщение. Опрос анонимный, и по коду я пойму, какие ответы ваши."),
    el("p", { className: "why", textContent: `Кнопка не сработала? Напишите @${CONFIG.telegram} и укажите код.` }), ...tail);
}
$("burst").setAttribute("d", "M" + Array.from({ length: 24 }, (_, i) => { const r = i % 2 ? 26 : 46, t = i * Math.PI / 12; return (r * Math.cos(t)).toFixed(1) + " " + (r * Math.sin(t)).toFixed(1); }).join("L") + "Z");
$("start").onclick = () => turn(1, () => { tick = Date.now(); s.at = 0; draw(); });
$("back").onclick = () => turn(-1, () => { spend(); s.pause = ""; s.at--; draw(); });
if (s.done && !s.end) { s.end = new Date().toISOString(); keep(); } // прошли до этого обновления
if (s.at >= PATH(s.a).length && !s.done) { s.at = PATH(s.a).length - 1; }
draw();
}
