# Wordbook

Daily review of the words you save in Eudic (欧路词典), on an Android phone or a computer.

- Look words up while reading, in Eudic, as usual; they go to your Eudic 生词本.
- Wordbook pulls those words (meaning, phonetic, the sentence you saved) through Eudic's OpenAPI
  and quizzes you on a spaced-repetition schedule: flashcards, meaning → word, multiple choice,
  and fill-in-the-blank from your own sentence. English definitions come from dictionaryapi.dev.
- A static web app: no server. Your Eudic authorization and review progress stay in the browser
  of the device you use (localStorage).

## Use

1. Open the app, go to **Settings**, paste the authorization from
   <https://my.eudic.net/OpenAPI/Authorization> (it starts with `NIS `), and pick word books.
2. Tap **Sync from Eudic**, then **Start review**.
3. On Android Chrome: menu → **Add to Home screen**.

Eudic allows 30 API calls a minute and 500 per 30 minutes (over that: locked for 1 h / 24 h).
Sync spaces calls 2.5 s apart and reads 100 words per call.

## Develop

```bash
python3 -m http.server 8765   # then open http://127.0.0.1:8765
npm test                      # node --test, no dependencies
```

- `js/srs.js` scheduling, `js/quiz.js` quiz helpers, `js/store.js` local data, `js/eudic.js` API,
  `js/app.js` UI, `sw.js` offline cache.
- After changing app files, bump `CACHE` in `sw.js` so installed copies update.
