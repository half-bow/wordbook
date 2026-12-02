// What the app keeps on this device (localStorage): words with their review cards, word books, settings.

const KEY = "wordbook.v1";
const TOKEN_KEY = "wordbook.token";

export function emptyState() {
  return { words: {}, books: [], settings: { newPerDay: 15 }, today: { date: "", newDone: 0 }, lastSync: 0 };
}

export function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || "null");
    return s ? { ...emptyState(), ...s, settings: { ...emptyState().settings, ...s.settings } } : emptyState();
  } catch {
    return emptyState();
  }
}

export function save(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function getToken() {
  try { return localStorage.getItem(TOKEN_KEY) || ""; } catch { return ""; }
}
export function setToken(t) {
  try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch {}
}

export const wordKey = w => String(w || "").trim().toLowerCase();

// Merge one book's words from Eudic into the state. Review cards are kept; Eudic's fields win.
export function mergeWords(state, bookId, items, syncId) {
  for (const it of items) {
    const key = wordKey(it.word);
    if (!key) continue;
    const old = state.words[key];
    const books = new Set(old?.books || []);
    books.add(String(bookId));
    state.words[key] = {
      ...old,
      key,
      word: String(it.word).trim(),
      phon: it.phon ?? old?.phon ?? "",
      exp: it.exp ?? old?.exp ?? "",
      context: it.context_line ?? old?.context ?? "",
      add_time: it.add_time ?? old?.add_time ?? "",
      star: it.star ?? old?.star ?? 0,
      books: [...books],
      seen: syncId,
      removed: false,
    };
  }
}

// After a complete sync of the chosen books: a word none of them returned was deleted in Eudic.
export function markRemoved(state, syncId) {
  for (const w of Object.values(state.words)) if (w.seen !== syncId) w.removed = true;
}

export function todayCounter(state, now) {
  const d = new Date(now).toDateString();
  if (state.today.date !== d) state.today = { date: d, newDone: 0, extraNew: 0 };
  return state.today;
}
