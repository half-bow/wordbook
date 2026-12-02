// Quiz helpers. Pure functions: no storage, no DOM.

const ENTITIES = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " " };

// Eudic's `exp` may carry <br> and other tags; turn it into plain lines.
export function cleanExp(exp) {
  return String(exp || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, m => ENTITIES[m])
    .split("\n").map(s => s.trim()).filter(Boolean).join("\n");
}

export function shortMeaning(exp, max = 48) {
  const first = cleanExp(exp).split("\n")[0] || "";
  return first.length > max ? first.slice(0, max - 1) + "…" : first;
}

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Blank out the word (and simple inflections like -s, -ed, -ing) in its saved sentence.
export function cloze(sentence, word) {
  if (!sentence || !word) return null;
  const stem = word.length > 4 && /e$/i.test(word) ? word.slice(0, -1) : word;
  const re = new RegExp(`\\b(${esc(stem)}[a-z]{0,4})\\b`, "i");
  const m = String(sentence).match(re);
  if (!m) return null;
  return { text: sentence.replace(re, "_____"), answer: m[1] };
}

export function sameWord(input, answer) {
  const n = s => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
  return n(input) !== "" && n(input) === n(answer);
}

// Which quiz to show. A word seen for the first time is a flashcard; later, a mix of what its data allows.
export function pickMode(w, pool, rnd = Math.random) {
  if (!w.card || w.card.reps === 0) return "flash";
  const modes = ["flash"];
  if (cleanExp(w.exp)) modes.push("type");
  if (cleanExp(w.exp) && pool.filter(p => p.key !== w.key && cleanExp(p.exp)).length >= 3) modes.push("choice");
  if (cloze(w.context, w.word)) modes.push("cloze", "cloze");
  return modes[Math.floor(rnd() * modes.length)];
}

// Four meanings: the right one and three others, shuffled.
export function choices(w, pool, rnd = Math.random) {
  const right = shortMeaning(w.exp);
  const others = [...new Set(pool.filter(p => p.key !== w.key).map(p => shortMeaning(p.exp)).filter(m => m && m !== right))];
  const picked = [];
  while (picked.length < 3 && others.length) picked.push(others.splice(Math.floor(rnd() * others.length), 1)[0]);
  const all = [right, ...picked];
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return { options: all, answer: all.indexOf(right) };
}
