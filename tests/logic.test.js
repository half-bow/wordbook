import { test } from "node:test";
import assert from "node:assert/strict";
import { grade, buildQueue, practiceSet, newCard, DAY, MIN, startOfDay } from "../js/srs.js";
import { cleanExp, shortMeaning, cloze, sameWord, pickMode, choices } from "../js/quiz.js";
import { emptyState, mergeWords, markRemoved } from "../js/store.js";

const NOW = new Date(2026, 11, 2, 21, 0).getTime();

test("grade: again comes back in 10 minutes and counts a lapse", () => {
  const c = grade({ ...newCard(), reps: 3, interval: 10, due: NOW }, "again", NOW);
  assert.equal(c.due, NOW + 10 * MIN);
  assert.equal(c.reps, 0);
  assert.equal(c.lapses, 1);
});

test("grade: good grows 1 -> 6 -> ~15 days", () => {
  let c = grade(newCard(), "good", NOW);
  assert.equal(c.interval, 1);
  assert.equal(c.due, startOfDay(NOW) + DAY);
  c = grade(c, "good", NOW);
  assert.equal(c.interval, 6);
  c = grade(c, "good", NOW);
  assert.equal(c.interval, 15);
});

test("grade: hard grows slower and lowers ease; easy faster", () => {
  const base = { ...newCard(), reps: 2, interval: 6, due: NOW };
  const hard = grade(base, "hard", NOW), good = grade(base, "good", NOW), easy = grade(base, "easy", NOW);
  assert.ok(hard.interval < good.interval && good.interval < easy.interval);
  assert.ok(hard.ease < 2.5 && easy.ease > 2.5);
});

test("buildQueue: due cards first, new words capped, removed skipped", () => {
  const w = (key, card, add_time = "2026-01-01", removed = false) => ({ key, card, add_time, removed });
  const words = [
    w("a", { ...newCard(), due: NOW - DAY, reps: 1 }),
    w("b", { ...newCard(), due: NOW + DAY, reps: 1 }),
    w("c", undefined, "2026-03-01"),
    w("d", undefined, "2026-05-01"),
    w("e", undefined, "2026-06-01", true),
  ];
  assert.deepEqual(buildQueue(words, NOW, 1).map(x => x.key), ["a", "d"]);
  assert.deepEqual(buildQueue(words, NOW, 0).map(x => x.key), ["a"]);
});

test("practiceSet: today's reviewed words, else the latest reviewed", () => {
  const seen = { ...newCard(), reps: 1, due: NOW + DAY };
  const words = [
    { key: "a", card: seen, last: NOW - 60 * MIN },
    { key: "b", card: seen, last: NOW - 2 * DAY },
    { key: "c", card: undefined },
    { key: "d", card: seen, last: NOW - 30 * MIN, removed: true },
  ];
  assert.deepEqual(practiceSet(words, NOW).map(w => w.key), ["a"]);
  assert.deepEqual(practiceSet(words, NOW + 2 * DAY).map(w => w.key), ["a", "b"]);
  assert.deepEqual(practiceSet([{ key: "c" }], NOW), []);
});

test("cleanExp / shortMeaning strip Eudic markup", () => {
  assert.equal(cleanExp("n. 苹果<br>adj. 苹果的 &amp; 红"), "n. 苹果\nadj. 苹果的 & 红");
  assert.equal(shortMeaning("n. 苹果<br>adj. x"), "n. 苹果");
});

test("cloze blanks the word and simple inflections", () => {
  assert.deepEqual(cloze("She ameliorated the pain.", "ameliorate"), { text: "She _____ the pain.", answer: "ameliorated" });
  assert.deepEqual(cloze("Two apples here", "apple"), { text: "Two _____ here", answer: "apples" });
  assert.equal(cloze("Nothing here", "apple"), null);
  assert.equal(cloze("", "apple"), null);
});

test("sameWord ignores case and spaces, rejects empty", () => {
  assert.ok(sameWord("  Apple ", "apple"));
  assert.ok(!sameWord("", ""));
  assert.ok(!sameWord("apples", "apple"));
});

test("pickMode: first sight is a flashcard; cloze only with a matching sentence", () => {
  const pool = ["a", "b", "c", "d"].map(k => ({ key: k, word: k, exp: "m" + k }));
  assert.equal(pickMode({ key: "x", word: "x", exp: "m", card: newCard() }, pool), "flash");
  const seen = { key: "apple", word: "apple", exp: "n. 苹果", context: "an apple a day", card: { ...newCard(), reps: 1, due: 1 } };
  const modes = new Set([0, 0.2, 0.4, 0.6, 0.8, 0.99].map(r => pickMode(seen, pool, () => r)));
  assert.deepEqual([...modes].sort(), ["choice", "cloze", "flash", "type"]);
  const noCtx = { ...seen, context: "" };
  assert.ok(![0, 0.5, 0.99].map(r => pickMode(noCtx, pool, () => r)).includes("cloze"));
});

test("choices: four distinct options containing the right meaning", () => {
  const pool = ["a", "b", "c", "d", "e"].map(k => ({ key: k, exp: "meaning " + k }));
  const { options, answer } = choices(pool[0], pool, () => 0.3);
  assert.equal(options.length, 4);
  assert.equal(new Set(options).size, 4);
  assert.equal(options[answer], "meaning a");
});

test("mergeWords keeps review cards; markRemoved flags words gone from Eudic", () => {
  const s = emptyState();
  mergeWords(s, "b1", [{ word: "Apple", exp: "n. 苹果", context_line: "an apple" }, { word: "pear", exp: "梨" }], 1);
  s.words.apple.card = { ...newCard(), reps: 2, due: 5 };
  mergeWords(s, "b1", [{ word: "apple", exp: "n. 苹果（新）" }], 2);
  markRemoved(s, 2);
  assert.equal(s.words.apple.exp, "n. 苹果（新）");
  assert.equal(s.words.apple.context, "an apple");
  assert.equal(s.words.apple.card.reps, 2);
  assert.equal(s.words.pear.removed, true);
});
