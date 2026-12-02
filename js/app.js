import { grade, buildQueue, practiceSet, isNew, DAY } from "./srs.js";
import { cleanExp, shortMeaning, cloze, sameWord, pickMode, choices } from "./quiz.js";
import { load, save, getToken, setToken, mergeWords, markRemoved, todayCounter } from "./store.js";
import { listBooks, listWords, EudicError } from "./eudic.js";

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids.filter(k => k != null));
  return n;
};
let state = load();

function persist() {
  if (!save(state)) setStatus($("syncStatus"), "Couldn't save on this device (storage full or blocked).", true);
}
function setStatus(node, text, err = false) {
  node.textContent = text;
  node.classList.toggle("err", err);
}
const words = () => Object.values(state.words);
const live = () => words().filter(w => !w.removed);

// ---------- navigation ----------
const VIEWS = ["home", "review", "words", "settings"];
function show(view) {
  for (const v of VIEWS) $(v).hidden = v !== view;
  document.querySelectorAll("[data-go]").forEach(b => {
    if (b.dataset.go === view) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  if (view === "home") renderHome();
  if (view === "words") renderWords();
  if (view === "settings") renderSettings();
  window.scrollTo(0, 0);
}
document.querySelectorAll("[data-go]").forEach(b => b.addEventListener("click", () => show(b.dataset.go)));

// ---------- today ----------
function newLeft(now) {
  const t = todayCounter(state, now);
  return Math.max(0, state.settings.newPerDay + (t.extraNew || 0) - t.newDone);
}
function renderHome() {
  const now = Date.now();
  const all = live();
  const due = all.filter(w => !isNew(w.card) && w.card.due <= now).length;
  const fresh = Math.min(newLeft(now), all.filter(w => isNew(w.card)).length);
  $("dueN").textContent = due;
  $("newN").textContent = fresh;
  $("allN").textContent = all.length;
  $("start").disabled = due + fresh === 0;
  // Once today's review is done: practise again (schedule unchanged) or take more new words.
  const unlearned = all.filter(w => isNew(w.card)).length;
  $("moreRow").hidden = due + fresh > 0 || !all.length;
  $("practice").disabled = !practiceSet(all, now).length;
  $("learnMore").disabled = unlearned === 0;
  $("learnMore").textContent = unlearned ? `Learn ${Math.min(10, unlearned)} more` : "No new words left";
  let hint = "";
  if (!getToken()) hint = "Start in Settings: add your Eudic authorization, then sync.";
  else if (!all.length) hint = "No words yet. Tap Sync to pull your Eudic word books.";
  else if (due + fresh === 0) {
    const next = all.filter(w => !isNew(w.card)).map(w => w.card.due).sort((a, b) => a - b)[0];
    hint = next ? "All done for today. Next review: " + new Date(next).toLocaleDateString() + "." : "All done for today.";
  }
  $("homeHint").textContent = hint;
  if (state.lastSync && !$("syncStatus").textContent) setStatus($("syncStatus"), "Last synced " + new Date(state.lastSync).toLocaleString() + ".");
}

// ---------- sync ----------
const ERR = {
  auth: "Eudic refused the authorization. Copy it again from my.eudic.net (including \"NIS \") in Settings.",
  limited: "Eudic's rate limit was hit. Wait at least an hour before syncing again.",
  network: "Couldn't reach Eudic. Check the connection and try again.",
  http: "Eudic answered with an error. Try again later.",
};
let syncing = false;
async function sync() {
  const token = getToken();
  if (!token) return show("settings");
  if (syncing) return;
  syncing = true;
  $("sync").disabled = true;
  const st = $("syncStatus");
  try {
    if (!state.books.length) await refreshBooks(token, st);
    const chosen = state.books.filter(b => b.selected);
    if (!chosen.length) throw new Error("Choose at least one word book in Settings.");
    const syncId = Date.now();
    let complete = true;
    for (const [i, b] of chosen.entries()) {
      setStatus(st, `Syncing “${b.name}” (${i + 1}/${chosen.length})…`);
      const res = await listWords(token, b.id, n => setStatus(st, `Syncing “${b.name}” (${i + 1}/${chosen.length}): ${n} words…`));
      mergeWords(state, b.id, res.words, syncId);
      complete &&= res.complete;
    }
    if (complete) markRemoved(state, syncId);
    state.lastSync = Date.now();
    persist();
    setStatus(st, `Synced ${live().length} words.` + (complete ? "" : " Some books have more than 5,000 words; only the first 5,000 were read."));
  } catch (e) {
    setStatus(st, e instanceof EudicError ? ERR[e.kind] : e.message, true);
  } finally {
    syncing = false;
    $("sync").disabled = false;
    renderHome();
  }
}
$("sync").addEventListener("click", sync);

async function refreshBooks(token, st) {
  setStatus(st, "Loading your word books…");
  const list = await listBooks(token);
  const prev = new Map(state.books.map(b => [String(b.id), b.selected]));
  state.books = list.map(b => ({ id: String(b.id), name: String(b.name || "Untitled"), selected: prev.has(String(b.id)) ? prev.get(String(b.id)) : true }));
  persist();
}

// ---------- settings ----------
function renderSettings() {
  $("token").value = getToken();
  $("newPerDay").value = state.settings.newPerDay;
  const ul = $("books");
  ul.replaceChildren();
  if (!state.books.length) ul.append(el("li", { className: "hint", textContent: getToken() ? "Tap “Save and load word books”." : "Save your authorization to see your word books." }));
  for (const b of state.books) {
    const id = "book-" + b.id;
    const cb = el("input", { type: "checkbox", id, checked: b.selected });
    cb.addEventListener("change", () => { b.selected = cb.checked; persist(); });
    ul.append(el("li", {}, cb, el("label", { htmlFor: id, textContent: b.name, style: "margin:0;font-weight:500" })));
  }
}
$("saveToken").addEventListener("click", async () => {
  const t = $("token").value.trim();
  const st = $("setStatus");
  if (!t) return setStatus(st, "Paste the authorization first.", true);
  setToken(t.startsWith("NIS ") ? t : "NIS " + t);
  try {
    await refreshBooks(getToken(), st);
    setStatus(st, `Found ${state.books.length} word book(s). Go back and tap Sync.`);
  } catch (e) {
    setStatus(st, e instanceof EudicError ? ERR[e.kind] : "Couldn't load word books.", true);
  }
  renderSettings();
});
$("clearToken").addEventListener("click", () => { setToken(""); $("token").value = ""; setStatus($("setStatus"), "Authorization removed from this device."); });
$("newPerDay").addEventListener("change", () => {
  const n = Math.max(0, Math.min(200, Math.round(Number($("newPerDay").value) || 0)));
  state.settings.newPerDay = n;
  $("newPerDay").value = n;
  persist();
});

// ---------- words ----------
function renderWords() {
  const q = $("search").value.trim().toLowerCase();
  const list = live()
    .filter(w => !q || w.key.includes(q) || cleanExp(w.exp).toLowerCase().includes(q))
    .sort((a, b) => String(b.add_time).localeCompare(String(a.add_time)));
  $("wordsCount").textContent = `${list.length} word${list.length === 1 ? "" : "s"}`;
  const ul = $("wordList");
  ul.replaceChildren(...list.slice(0, 300).map(w => {
    const due = isNew(w.card) ? "new" : w.card.due <= Date.now() ? "due" : "in " + Math.ceil((w.card.due - Date.now()) / DAY) + "d";
    return el("li", {}, el("span", { className: "d", textContent: due }), el("div", { className: "w", textContent: w.word }), el("div", { className: "m", textContent: shortMeaning(w.exp, 80) }));
  }));
}
$("search").addEventListener("input", renderWords);

// ---------- English definitions (free dictionary, best effort) ----------
async function englishDefs(w) {
  if (Array.isArray(w.en)) return w.en;
  try {
    const r = await fetch("https://api.dictionaryapi.dev/api/v2/entries/en/" + encodeURIComponent(w.key));
    const data = r.ok ? await r.json() : [];
    const defs = [];
    for (const e of data) for (const m of e.meanings || []) for (const d of m.definitions || []) {
      if (defs.length < 2) defs.push(`${m.partOfSpeech}. ${d.definition}`);
    }
    w.en = defs;
    persist();
    return defs;
  } catch {
    return [];
  }
}
function say(word) {
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(word);
    u.lang = "en-US";
    speechSynthesis.speak(u);
  } catch {}
}

// ---------- review ----------
let session = null;
function startSession(queue, practice = false) {
  if (!queue.length) return;
  session = { queue, i: 0, total: queue.length, done: 0, practice };
  show("review");
  next();
}
$("start").addEventListener("click", () => {
  const now = Date.now();
  startSession(buildQueue(words(), now, newLeft(now)));
});
$("practice").addEventListener("click", () => {
  const set = practiceSet(live(), Date.now()).sort(() => Math.random() - 0.5);
  startSession(set, true);
});
$("learnMore").addEventListener("click", () => {
  const now = Date.now();
  todayCounter(state, now).extraNew = (state.today.extraNew || 0) + 10;
  persist();
  startSession(buildQueue(words(), now, newLeft(now)));
});

function next() {
  const s = session;
  $("bar").style.width = Math.round((s.done / s.total) * 100) + "%";
  if (s.i >= s.queue.length) return finish();
  $("left").textContent = `${s.queue.length - s.i} left`;
  const w = s.queue[s.i];
  const mode = pickMode(w, live());
  const card = $("card");
  card.replaceChildren();
  card.append(header(w, mode !== "type" && mode !== "cloze"));
  ({ flash, choice, type: typed, cloze: clozeQ })[mode](w, card);
}

function header(w, showWord) {
  const h = el("div", { className: "word" });
  if (showWord) {
    h.append(el("span", { textContent: w.word }));
    if (w.phon) h.append(el("span", { className: "phon", textContent: "/" + String(w.phon).replace(/^\/|\/$/g, "") + "/" }));
    const b = el("button", { className: "say", type: "button", textContent: "🔊", ariaLabel: "Say it" });
    b.addEventListener("click", () => say(w.word));
    h.append(b);
  }
  return h;
}

// The full answer: meaning, the sentence it came from, English definitions.
function answer(w, card, verdict) {
  const box = el("div", { className: "answer" });
  if (verdict != null) box.append(el("p", { className: "verdict " + (verdict ? "ok" : "no"), textContent: verdict ? "Correct" : "Not quite. The answer: " + w.word }));
  if (verdict != null) box.append(header(w, true));
  box.append(el("p", { className: "meaning", textContent: cleanExp(w.exp) || "(no meaning saved in Eudic)" }));
  if (w.context) box.append(sentence(w.context, w.word));
  const en = el("ul", { className: "en" });
  box.append(en);
  englishDefs(w).then(defs => en.append(...defs.map(d => el("li", { textContent: d }))));
  card.append(box);
  return box;
}
function sentence(text, word) {
  const p = el("p", { className: "sentence" });
  const c = cloze(text, word);
  if (!c) { p.textContent = text; return p; }
  const [a, b] = c.text.split("_____");
  p.append(a, el("b", { textContent: c.answer }), b);
  return p;
}

function grades(w, card) {
  const row = el("div", { className: "grades" });
  const opts = [["again", "Again", "<10 min"], ["hard", "Hard", ""], ["good", "Good", ""], ["easy", "Easy", ""]];
  for (const [q, label, sub] of opts) {
    const after = q === "again" ? sub : preview(w, q);
    const b = el("button", { type: "button" }, label, el("small", { textContent: after }));
    b.addEventListener("click", () => rate(w, q));
    row.append(b);
  }
  card.append(row);
}
function preview(w, q) {
  const d = grade(w.card, q, Date.now()).interval;
  return d === 1 ? "1 day" : d + " days";
}
function nextButton(w, card, ok) {
  const b = el("button", { className: "primary", type: "button", textContent: "Next" });
  b.addEventListener("click", () => rate(w, ok ? "good" : "again"));
  card.append(b);
  b.focus();
}

function rate(w, q) {
  const now = Date.now();
  const s = session;
  if (!s.practice) { // practice leaves the schedule alone
    if (isNew(w.card)) todayCounter(state, now).newDone++;
    w.card = grade(w.card, q, now);
    w.last = now;
    persist();
  }
  s.i++;
  if (q === "again") s.queue.push(w); // comes back later in this session
  else s.done++;
  next();
}

function flash(w, card) {
  const b = el("button", { className: "primary", type: "button", textContent: "Show meaning" });
  card.append(b);
  b.addEventListener("click", () => { b.remove(); answer(w, card); grades(w, card); });
  b.focus();
}

function choice(w, card) {
  card.append(el("p", { className: "prompt", textContent: "What does it mean?" }));
  const { options, answer: right } = choices(w, live());
  const box = el("div", { className: "opts" });
  const btns = options.map((o, i) => {
    const b = el("button", { type: "button", textContent: o });
    b.addEventListener("click", () => {
      btns.forEach((x, j) => { x.disabled = true; if (j === right) x.classList.add("right"); });
      if (i !== right) b.classList.add("wrong");
      answer(w, card);
      nextButton(w, card, i === right);
    });
    return b;
  });
  box.append(...btns);
  card.append(box);
}

function typedQuestion(w, card, promptNode, expected) {
  card.append(promptNode);
  const input = el("input", { type: "text", autocomplete: "off", autocapitalize: "off", spellcheck: false, placeholder: "Type the word", id: "typed" });
  const go = el("button", { className: "primary", type: "button", textContent: "Check" });
  const dunno = el("button", { type: "button", textContent: "I don't know" });
  const finish = ok => { input.disabled = true; go.remove(); dunno.remove(); answer(w, card, ok); nextButton(w, card, ok); };
  go.addEventListener("click", () => finish(sameWord(input.value, expected) || sameWord(input.value, w.word)));
  dunno.addEventListener("click", () => finish(false));
  input.addEventListener("keydown", e => { if (e.key === "Enter") go.click(); });
  card.append(input, el("div", { className: "row" }, go, dunno));
  input.focus();
}
function typed(w, card) {
  const p = el("div", {}, el("p", { className: "prompt", textContent: "Which word means:" }), el("p", { className: "meaning", textContent: shortMeaning(w.exp, 120) }));
  typedQuestion(w, card, p, w.word);
}
function clozeQ(w, card) {
  const c = cloze(w.context, w.word);
  const p = el("div", {}, el("p", { className: "prompt", textContent: "Fill in the blank (" + shortMeaning(w.exp, 40) + "):" }), el("p", { className: "sentence", textContent: c.text }));
  typedQuestion(w, card, p, c.answer);
}

function finish() {
  const s = session;
  $("left").textContent = "";
  $("bar").style.width = "100%";
  const back = el("button", { className: "primary big", type: "button", textContent: "Back to today" });
  back.addEventListener("click", () => show("home"));
  $("card").replaceChildren(el("div", { className: "done" }, el("div", { className: "num", textContent: String(s.total) }), el("p", { textContent: s.practice ? "words practised. Your schedule is unchanged." : "words reviewed." })), back);
  session = null;
}

// ---------- start ----------
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
show("home");
