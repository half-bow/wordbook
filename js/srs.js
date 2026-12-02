// Spaced repetition (a small SM-2 variant). Pure functions: no storage, no DOM.

export const MIN = 60 * 1000;
export const DAY = 24 * 60 * MIN;

export function newCard() {
  return { reps: 0, lapses: 0, ease: 2.5, interval: 0, due: 0 };
}

export function startOfDay(t) {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

// q: "again" | "hard" | "good" | "easy". Returns a new card.
export function grade(card, q, now) {
  const c = { ...newCard(), ...card };
  if (q === "again") {
    return { ...c, reps: 0, lapses: c.lapses + 1, ease: Math.max(1.3, c.ease - 0.2), interval: 0, due: now + 10 * MIN };
  }
  const reps = c.reps + 1;
  let interval;
  if (reps === 1) interval = q === "easy" ? 4 : 1;
  else if (reps === 2) interval = q === "hard" ? 3 : q === "easy" ? 8 : 6;
  else {
    const f = q === "hard" ? 1.2 : q === "easy" ? c.ease * 1.3 : c.ease;
    interval = Math.max(c.interval + 1, Math.round(c.interval * f));
  }
  const ease = Math.max(1.3, c.ease + (q === "hard" ? -0.15 : q === "easy" ? 0.15 : 0));
  return { ...c, reps, ease, interval, due: startOfDay(now) + interval * DAY };
}

export function isNew(card) {
  return !card || card.due === 0;
}

// Extra practice that doesn't touch the schedule: today's reviewed words, else the most recently reviewed ones.
export function practiceSet(words, now, max = 20) {
  // Words reviewed before `last` was recorded: estimate it from the schedule.
  const lastOf = w => w.last ?? (w.card.due - w.card.interval * DAY);
  const seen = words.filter(w => !w.removed && !isNew(w.card));
  const today = seen.filter(w => lastOf(w) >= startOfDay(now));
  const pick = today.length ? today : seen.sort((a, b) => lastOf(b) - lastOf(a));
  return pick.slice(0, max);
}

// Today's queue: every seen card that is due (oldest due first), then up to `newLeft` new words (newest added first).
export function buildQueue(words, now, newLeft) {
  const live = words.filter(w => !w.removed);
  const due = live.filter(w => !isNew(w.card) && w.card.due <= now).sort((a, b) => a.card.due - b.card.due);
  const fresh = live.filter(w => isNew(w.card))
    .sort((a, b) => String(b.add_time || "").localeCompare(String(a.add_time || "")))
    .slice(0, Math.max(0, newLeft));
  return [...due, ...fresh];
}
