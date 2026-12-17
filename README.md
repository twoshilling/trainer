# trainer

A personal language practice page.

- `lessons.json`: every sentence, note and swap. The page and the Home Screen widget both read it, so a change here reaches both. Keep each `key` and `id`: progress hangs on them.
- `engine.js`: the lesson rules. The widget carries a copy, so a change here needs a new version of the widget too.
- `index.html`, `sw.js`: the page and its offline copy. After a change to the page or to `engine.js`, change the name in `CACHE` in `sw.js`.

No progress is kept here.
