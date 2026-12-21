# DSA with LeetCode

A small offline-first web app (PWA) for practising data structures and algorithms in Python.

- **Practice**: all 108 coding exercises from the Udemy course *Data Structures & Algorithms in Python*, my LeetCode practice history, and questions I add myself. Each one opens on a Problem tab with the full problem statement and examples, then has hints (revealed one at a time), pseudocode and a full Python solution. Duplicates between the course and LeetCode are cross-linked.
- **Learn**: 56 beginner-friendly lessons for quick revision: Python fundamentals and OOP A to Z, plus every topic from both courses (*DSA in Python* and *In-Depth DSA using Python*) plus the extra patterns that show up in contests: two pointers, sliding window, prefix sums, intervals, tries, union-find, topological sort, DP, backtracking and more. Each topic has a complexity table, Python code, common mistakes, step-by-step traces, pro tips, self-check questions and links to practice questions.
- **Guide**: a 14-phase roadmap from beginner to advanced that shows where you stand (what to watch in each course, what to read, what to practise here and on LeetCode, and when you are ready to move on), plus how to use the app and add your own questions.

Progress (solved, revisit, topics understood) and added questions are stored in the browser (`localStorage`). Use **Back up my data** to save a JSON file and **Restore backup** to load it on another device.

Hints, pseudocode and solutions are original; they don't copy course material.

## Run it

It's a static site, no build step:

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

### Publish with GitHub Pages

Repo **Settings → Pages → Build and deployment → Source: Deploy from a branch**, branch `main`, folder `/ (root)`. The app will be at `https://<user>.github.io/dsa-with-leetcode/`. Open it on your phone and choose **Install app** / **Add to Home Screen**.

## Adding questions permanently

Questions added in the app live on that device. To ship them with the app, add them to `data/my-questions.json` (a JSON list). The easiest way: press **Back up my data**, copy the entries from its `custom` list, paste them into `data/my-questions.json`, and commit.

Each entry looks like this:

```json
{
  "id": "u-3sum",
  "title": "15. 3Sum",
  "lc": 15,
  "diff": "Medium",
  "topic": "Two pointers",
  "link": "https://leetcode.com/problems/3sum/",
  "statement": "Return all unique triplets in nums that add up to 0.\n\n```text\nnums = [-1, 0, 1, 2, -1, -4]  ->  [[-1, -1, 2], [-1, 0, 1]]\n```",
  "hints": ["Sort the array first.", "Fix one number, then two-pointer the rest."],
  "pseudo": "sort nums\nfor each i: two pointers on i+1..end",
  "code": "class Solution:\n    def threeSum(self, nums): ...",
  "notes": "Skip duplicate anchors. O(n^2) time.",
  "date": "2026-11-28"
}
```

`id` must be unique and should start with `u`. `statement` is optional Markdown shown on the Problem tab. `diff` is `Easy`, `Medium` or `Hard`.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | The page: markup and styles |
| `app.js` | All app logic (rendering, routing, storage, add/edit form) |
| `data/questions.json` | Course exercises and LeetCode history |
| `data/topics.json` | Learn tab content |
| `data/roadmap.json` | Guide tab roadmap phases |
| `data/my-questions.json` | Your own questions, shipped with the app |
| `sw.js` | Service worker for offline use |
| `manifest.webmanifest`, `icons/` | PWA install metadata and icons |

After changing `index.html`, `app.js` or anything in `data/`, bump the `CACHE` name in `sw.js` so installed copies pick up the update.
