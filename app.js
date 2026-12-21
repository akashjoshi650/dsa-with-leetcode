(() => {
  "use strict";
  // ---------- state ----------
  let Q = [], TOPICS = [], REPO_MINE = [], ROADMAP = { phases: [], lcNames: {} };
  let state = { solved: {}, star: {}, read: {}, custom: [] };
  let revealed = {}, cur = null, tab = "problem", view = "practice", openTopic = null, mode = "view";
  const filt = { q: "", topic: "", diff: "", kind: "", status: "" };
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const GROUP_ORDER = ["0. Basics of Python", "Start here", "Python fundamentals", "Object-oriented programming", "Foundations", "Linear structures", "Hashing", "Searching and sorting", "Trees", "Graphs", "Algorithm design", "Problem-solving patterns"];
  const secOf = n => n <= 2 ? "Big O" : n <= 21 ? "Linked Lists" : n <= 35 ? "Doubly Linked Lists" : n <= 49 ? "Stacks & Queues" : n <= 52 ? "Trees (BST)" : n <= 66 ? "Hash Tables & Sets" : n <= 70 ? "Graphs" : n <= 78 ? "Heaps" : n <= 84 ? "Recursive BST" : n <= 90 ? "Tree Traversal" : n <= 96 ? "Basic Sorts" : n <= 99 ? "Merge Sort" : n <= 101 ? "Quick Sort" : "Other challenge questions";
  const SECTION = x => x.kind === "Mine" ? "My added questions" : x.kind === "LeetCode" ? "My LeetCode practice" : "Course: " + secOf(x.n);
  const KIND_LABEL = { Mine: "Added by me", LeetCode: "LeetCode", Interview: "Challenge", Coding: "Coding" };

  function toast(msg) { const t = $("toast"); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, 2200); }

  // ---------- storage: this device, plus the Claude account when available ----------
  let docRef = null, saveT = null;
  const LS = "dsa-practice-v1";
  const norm = s => ({ solved: s.solved || {}, star: s.star || {}, read: s.read || {}, custom: Array.isArray(s.custom) ? s.custom : [] });
  try { const s = JSON.parse(localStorage.getItem(LS) || "null"); if (s) state = norm(s); } catch (e) {}
  function mergeCustom(a, b) {
    const m = new Map();
    [...a, ...b].forEach(q => { if (!q || !q.id) return; const old = m.get(q.id); if (!old || (q.updated || 0) >= (old.updated || 0)) m.set(q.id, q); });
    return [...m.values()];
  }
  function mergeState(other) {
    other = norm(other);
    state = {
      solved: Object.assign({}, state.solved, other.solved),
      star: Object.assign({}, state.star, other.star),
      read: Object.assign({}, state.read, other.read),
      custom: mergeCustom(state.custom, other.custom).filter(q => !q.deleted)
    };
  }
  function save() {
    try { localStorage.setItem(LS, JSON.stringify(state)); } catch (e) {}
    if (!docRef) return;
    clearTimeout(saveT);
    $("sync").textContent = "Saving…";
    saveT = setTimeout(() => docRef.set({ ...state, updated: Date.now() })
      .then(() => $("sync").textContent = "Saved to your account")
      .catch(() => $("sync").textContent = "Saved on this device only"), 500);
  }
  (async () => {
    try {
      if (!window.claude || !window.claude.use) return;
      const [db, user] = await Promise.all([window.claude.use("db"), window.claude.use("user")]);
      if (!db || !user) return;
      const id = await user.id(); if (!id) return;
      const ref = db.doc("data/users/" + id + "/progress");
      const snap = await ref.get();
      if (snap.exists) mergeState(snap.data() || {});
      docRef = ref;
      save(); rebuild();
    } catch (e) {}
  })();

  // ---------- python highlighter ----------
  const KW = new Set("def class return if elif else while for in not and or is None True False import from as with try except pass break continue lambda yield del global nonlocal raise".split(" "));
  function hl(src) {
    const re = /(#.*$)|("""[\s\S]*?"""|'[^'\n]*'|"[^"\n]*")|\b(\d+(?:\.\d+)?)\b|\b([A-Za-z_]\w*)\b(?=\s*\()|\b([A-Za-z_]\w*)\b/gm;
    let out = "", last = 0, m;
    while ((m = re.exec(src))) {
      out += esc(src.slice(last, m.index)); last = re.lastIndex;
      if (m[1]) out += '<span class="tc">' + esc(m[1]) + "</span>";
      else if (m[2]) out += '<span class="ts">' + esc(m[2]) + "</span>";
      else if (m[3]) out += '<span class="tn">' + m[3] + "</span>";
      else { const w = m[4] || m[5]; out += KW.has(w) ? '<span class="tk">' + w + "</span>" : m[4] ? '<span class="tf">' + w + "</span>" : w; }
    }
    return out + esc(src.slice(last));
  }
  const codeBox = src => `<div class="codebox"><button class="copy" data-copy>Copy</button><pre><code>${hl(src)}</code></pre></div>`;

  // ---------- tiny markdown (headings, lists, bold, italics, code) ----------
  function inline(s) {
    return esc(s).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/\*([^*]+)\*/g, "<i>$1</i>");
  }
  function md(src, opts = {}) {
    const lines = src.split("\n"); let html = "", list = null, para = [], fence = null, table = null, flang = "";
    const emitFence = () => { html += flang === "widget" ? `<div class="widget" data-widget="${esc(fence.join("").trim())}"></div>` : flang === "text" ? `<pre class="diagram">${esc(fence.join("\n"))}</pre>` : codeBox(fence.join("\n")); fence = null; };
    const flushP = () => { if (para.length) { html += "<p>" + inline(para.join(" ")) + "</p>"; para = []; } };
    const closeL = () => { if (list) { html += `</${list}>`; list = null; } };
    const closeT = () => { if (table) { const [head, ...rows] = table; html += `<div class="cxwrap"><table class="mdt"><thead><tr>${head.map(c => `<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`; table = null; } };
    for (const raw of lines) {
      if (fence !== null) {
        if (/^```/.test(raw.trim())) emitFence(); else fence.push(raw);
        continue;
      }
      const line = raw.replace(/\s+$/, "");
      let m;
      if (/^```/.test(line.trim())) { flushP(); closeL(); closeT(); flang = line.trim().slice(3).trim(); fence = []; continue; }
      if (/^\|.*\|$/.test(line.trim())) {
        flushP(); closeL();
        const cells = line.trim().slice(1, -1).split("|").map(c => c.trim());
        if (cells.every(c => /^:?-{2,}:?$/.test(c))) continue;
        (table = table || []).push(cells); continue;
      }
      closeT();
      if ((m = /^>\s?(.*)/.exec(line))) { flushP(); closeL(); html += `<div class="callout">${inline(m[1])}</div>`; continue; }
      if (!line.trim()) { flushP(); closeL(); continue; }
      if ((m = /^####\s+(.*)/.exec(line))) { flushP(); closeL(); html += "<h4>" + inline(m[1]) + "</h4>"; continue; }
      if ((m = /^###\s+(.*)/.exec(line))) { flushP(); closeL(); html += "<h3>" + inline(m[1]) + "</h3>"; continue; }
      if ((m = /^(\s*)-\s+(.*)/.exec(line)) || (m = /^(\s*)\d+\.\s+(.*)/.exec(line))) {
        flushP();
        const type = /^\s*-/.test(line) ? "ul" : "ol";
        const sub = m[1].length >= 2;
        if (!list) { list = sub ? "ul" : type; html += `<${list}>`; }
        html += `<li${sub ? ' class="sub"' : ""}>` + (opts.item ? opts.item(m[2]) : inline(m[2])) + "</li>";
        continue;
      }
      closeL(); para.push(line.trim());
    }
    if (fence) emitFence();
    flushP(); closeL(); closeT();
    return html;
  }

  // ---------- questions ----------
  function customToQ(c) {
    return {
      id: c.id, kind: "Mine", title: c.title || "Untitled", lc: c.lc ? +c.lc : null, diff: c.diff || "Medium", topic: c.topic || "Other",
      hints: Array.isArray(c.hints) ? c.hints : String(c.hints || "").split("\n").map(s => s.trim()).filter(Boolean),
      pseudo: c.pseudo || "", code: c.code || "", explain: c.explain || "", statement: c.statement || "",
      notes: c.notes || "", link: c.link || "", date: c.date || "", fromRepo: !!c.fromRepo
    };
  }
  let BASE = [];
  function rebuild() {
    const mine = mergeCustom(REPO_MINE.map(q => ({ ...q, fromRepo: true })), state.custom).map(customToQ);
    Q = mine.concat(BASE);
    fillTopicFilter();
    if (view === "practice") render();
    if (view === "learn") renderLearn();
    if (view === "guide") renderGuide();
    stats();
  }
  function fillTopicFilter() {
    const sel = $("topic"), keep = sel.value;
    const topics = [...new Set(Q.map(x => x.topic))].sort();
    sel.innerHTML = '<option value="">All topics</option>' + topics.map(t => `<option>${esc(t)}</option>`).join("");
    sel.value = topics.includes(keep) ? keep : "";
  }
  function match(x) {
    const q = filt.q.trim().toLowerCase();
    if (q && !(x.title.toLowerCase().includes(q) || x.topic.toLowerCase().includes(q) || String(x.lc || "") === q.replace(/^lc\s*/, "") || x.id === q)) return false;
    if (filt.topic && x.topic !== filt.topic) return false;
    if (filt.diff && x.diff !== filt.diff) return false;
    if (filt.kind && x.kind !== filt.kind) return false;
    if (filt.status === "done" && !state.solved[x.id]) return false;
    if (filt.status === "todo" && state.solved[x.id]) return false;
    if (filt.status === "star" && !state.star[x.id]) return false;
    return true;
  }
  const fmtDate = d => { try { return new Date(d + "T00:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short" }); } catch (e) { return d; } };
  const related = x => {
    if (x.kind === "LeetCode") return (x.dup || []).map(String);
    if (x.kind === "Mine") return x.lc ? Q.filter(y => y.id !== x.id && y.lc === x.lc && y.kind !== "Mine").map(y => y.id) : [];
    return (x.lcDup || []).map(n => "lc" + n).concat(Q.filter(y => y.kind === "Mine" && y.lc && y.lc === x.lc).map(y => y.id));
  };
  function metaExtra(x) {
    let h = "";
    if (x.kind === "LeetCode") {
      h += x.attempts ? `<span class="tag ${x.lcStatus === "Accepted" ? "ok" : "bad"}">${esc(x.lcStatus)} · ${x.attempts} ${x.attempts === 1 ? "try" : "tries"} · ${fmtDate(x.date)}</span>` : `<span class="tag">${esc(x.lcStatus || "Not tried yet")} · added ${fmtDate(x.date)}</span>`;
      if (x.dup.length) h += `<span class="tag dup">Duplicate of course #${x.dup.join(", #")}</span>`;
    } else if (x.kind === "Mine") {
      if (x.lc) h += `<span class="tag">LC ${x.lc}</span>`;
      if (related(x).length) h += `<span class="tag dup">Duplicate</span>`;
    } else {
      if (x.lc) h += `<span class="tag">LC ${x.lc}</span>`;
      if (x.lcDup && x.lcDup.length) h += `<span class="tag dup">Done on LeetCode</span>`;
    }
    return h;
  }
  function dupLinks(x) {
    const items = related(x).map(id => Q.find(y => y.id === id)).filter(Boolean);
    if (!items.length) return "";
    const label = y => y.kind === "LeetCode" ? y.title : y.kind === "Mine" ? y.title + " (yours)" : "#" + y.n + " " + y.title;
    return `<div class="dupnote"><b>Duplicate note:</b> this problem also appears as ` +
      items.map(y => `<button class="linkish" data-goto="${esc(y.id)}">${esc(label(y))}</button>`).join(" and ") +
      `. Course versions may use their own class (head, tail, length) and 0-based indexes, so compare both.</div>`;
  }
  function render() {
    const vis = Q.filter(match), groups = new Map();
    vis.forEach(x => { const s = SECTION(x); if (!groups.has(s)) groups.set(s, []); groups.get(s).push(x); });
    let h = "";
    for (const [s, items] of groups) {
      const all = Q.filter(x => SECTION(x) === s), d = all.filter(x => state.solved[x.id]).length;
      h += `<section class="grp"><h2>${esc(s)}<small>${d}/${all.length} solved</small></h2><ol class="list">`;
      for (const x of items) {
        h += `<li class="item${state.solved[x.id] ? " done" : ""}" tabindex="0" data-id="${esc(x.id)}">
          <input type="checkbox" class="chk" data-act="done" aria-label="Solved" ${state.solved[x.id] ? "checked" : ""}>
          <span class="num">${x.kind === "LeetCode" ? "LC" : x.kind === "Mine" ? "Me" : "#" + x.n}</span>
          <div class="t">${esc(x.title)}<div class="meta"><span class="tag${x.kind !== "Coding" ? " iv" : ""}">${KIND_LABEL[x.kind]}</span><span class="tag">${esc(x.topic)}</span>${metaExtra(x)}</div></div>
          <span class="row" style="flex-wrap:nowrap;gap:10px"><button class="star" data-act="star" aria-label="Revisit" aria-pressed="${!!state.star[x.id]}">★</button><span class="pill ${esc(x.diff)}">${esc(x.diff)}</span></span>
        </li>`;
      }
      h += "</ol></section>";
    }
    if (!Q.some(x => x.kind === "Mine") && !filt.kind && !filt.q && !filt.status) {
      h = `<section class="grp"><h2>My added questions<small>0</small></h2><p class="empty" style="padding:16px 0;text-align:left">Questions you solve on your own go here. Press <b>+ Add question</b> to add your first one.</p></section>` + h;
    }
    $("main").innerHTML = h || '<p class="empty">No questions match these filters.</p>';
    $("count").textContent = `${vis.length} of ${Q.length} shown`;
  }
  function stats() {
    const done = Q.filter(x => state.solved[x.id]);
    $("sDone").textContent = `${done.length}/${Q.length}`;
    $("sStar").textContent = Q.filter(x => state.star[x.id]).length;
    $("sMine").textContent = Q.filter(x => x.kind === "Mine").length;
    const by = d => done.filter(x => x.diff === d).length, tot = d => Q.filter(x => x.diff === d).length;
    $("track").innerHTML = `<i class="e" style="width:${by("Easy") / Q.length * 100}%"></i><i class="m" style="width:${by("Medium") / Q.length * 100}%"></i><i class="h" style="width:${by("Hard") / Q.length * 100}%"></i>`;
    $("barTxt").textContent = `Easy ${by("Easy")}/${tot("Easy")} · Medium ${by("Medium")}/${tot("Medium")}` + (tot("Hard") ? ` · Hard ${by("Hard")}/${tot("Hard")}` : "");
    $("lDone").textContent = `${TOPICS.filter(t => state.read[t.id]).length}/${TOPICS.length}`;
  }
  function toggle(kind, id, val) {
    const map = kind === "done" ? state.solved : state.star;
    if (val ?? !map[id]) map[id] = true; else delete map[id];
    save(); if (view === "practice") render(); if (view === "guide") renderGuide(); stats(); if (cur && cur.id === id) syncDrawerChecks();
  }
  $("main").addEventListener("click", e => {
    const li = e.target.closest(".item"); if (!li) return;
    const id = li.dataset.id, act = e.target.dataset.act;
    if (act === "done") return toggle("done", id, e.target.checked);
    if (act === "star") return toggle("star", id);
    open(id);
  });
  $("main").addEventListener("keydown", e => { const li = e.target.closest(".item"); if (li && e.target === li && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); open(li.dataset.id); } });

  // ---------- drawer ----------
  function showDrawer(show) { $("scrim").hidden = !show; $("drawer").hidden = !show; }
  function open(id, keepTab) {
    const q = Q.find(x => x.id === id); if (!q) return;
    cur = q; mode = "view";
    revealed[id] = revealed[id] || { hints: 0, pseudo: false, code: false, explain: false };
    if (!keepTab) tab = "problem";
    $("dTabs").hidden = false; $("dFoot").hidden = false;
    $("dEyebrow").textContent = q.kind === "LeetCode" ? `LeetCode ${q.lc} · your practice history` : q.kind === "Mine" ? (q.fromRepo ? "Your question · saved in the repo" : "Your question · saved on this device") : `Exercise ${q.n} · ${secOf(q.n)}`;
    $("dTitle").textContent = q.title;
    const lcLink = q.link && /^https:\/\//.test(q.link) ? q.link : q.lc ? `https://leetcode.com/problemset/?search=${q.lc}` : "";
    $("dMeta").innerHTML = `<span class="pill ${esc(q.diff)}">${esc(q.diff)}</span><span class="tag${q.kind !== "Coding" ? " iv" : ""}">${q.kind === "Interview" ? "Challenge question" : q.kind === "Coding" ? "Coding exercise" : KIND_LABEL[q.kind]}</span><span class="tag">${esc(q.topic)}</span>` +
      (q.kind === "LeetCode" ? metaExtra(q) : "") +
      (lcLink ? `<a href="${esc(lcLink)}" target="_blank" rel="noopener">${q.kind === "LeetCode" || q.kind === "Mine" ? "Open problem" : "Similar to LeetCode " + q.lc} ↗</a>` : "") +
      (q.kind === "Mine" && !q.fromRepo ? `<button class="btn ghost sm" data-edit>Edit</button><button class="btn ghost sm" data-del>Delete</button>` : "") +
      dupLinks(q);
    showDrawer(true); syncDrawerChecks(); drawTab();
    setHash("q" + id, true);
    $("dClose").focus();
  }
  function close() { showDrawer(false); cur = null; mode = "view"; setHash(view === "learn" && openTopic ? "t-" + openTopic : view, true); }
  function syncDrawerChecks() { if (!cur) return; $("dDone").checked = !!state.solved[cur.id]; $("dStar").checked = !!state.star[cur.id]; }
  function drawTab() {
    document.querySelectorAll("#dTabs button").forEach(b => b.setAttribute("aria-selected", b.dataset.tab === tab));
    const r = revealed[cur.id], b = $("dBody");
    const notes = cur.notes ? `<div class="notes"><b>My notes</b>\n${esc(cur.notes)}</div>` : "";
    if (tab === "problem") {
      if (!cur.statement) { b.innerHTML = `<p class="note">No problem statement written for this one yet.${cur.kind === "Mine" && !cur.fromRepo ? " Use Edit to add one." : ""}</p>`; return; }
      b.innerHTML = `<div class="prose statement">${md(cur.statement)}</div><p class="note">Ready? Try it yourself, then use Hints if you get stuck.</p>`;
    } else if (tab === "hints") {
      if (!cur.hints.length) { b.innerHTML = `<p class="note">No hints written for this one yet.${cur.kind === "Mine" && !cur.fromRepo ? " Use Edit to add some." : ""}</p>`; return; }
      const shown = cur.hints.slice(0, r.hints);
      b.innerHTML = (shown.length ? `<ol class="hints">${shown.map((h, i) => `<li><b>${i + 1}</b><span>${esc(h)}</span></li>`).join("")}</ol>` : "") +
        (r.hints < cur.hints.length
          ? `<div class="lock" style="margin-top:${shown.length ? 14 : 0}px"><p>${shown.length ? "Still stuck?" : "Try it on your own first. Hints come one at a time."}</p><button class="btn" data-more>Show hint ${r.hints + 1} of ${cur.hints.length}</button></div>`
          : `<p class="note">That's every hint. Next step: the Pseudocode tab.</p>`);
    } else if (tab === "explain") {
      if (!cur.explain) { b.innerHTML = `<p class="note">No explanation written for this one yet.${cur.kind === "Mine" && !cur.fromRepo ? " Use Edit to add one." : ""}</p>`; return; }
      b.innerHTML = r.explain
        ? `<div class="prose explain">${md(cur.explain)}</div>` + (cur.code ? `<h4 class="exh">The solution, for reference</h4>` + codeBox(cur.code) : "") + notes
        : `<div class="lock"><p>The explanation walks through the solution step by step, so it's hidden until you want it.</p><button class="btn" data-reveal>Reveal explanation</button></div>`;
    } else {
      const key = tab, label = tab === "pseudo" ? "pseudocode" : "full Python solution", src = tab === "pseudo" ? cur.pseudo : cur.code;
      if (!src) { b.innerHTML = `<p class="note">Nothing written here yet.</p>` + (tab === "code" ? notes : ""); return; }
      b.innerHTML = r[key] ? codeBox(src) + (tab === "code" ? notes : "") +
        (tab === "code" && (cur.kind === "Coding" || cur.kind === "Interview") ? `<p class="note">Method-only snippets assume the class from that section's constructor exercise (Node with value/next, head, tail, length).</p>` : "")
        : `<div class="lock"><p>The ${label} is hidden so you don't see it by accident.</p><button class="btn" data-reveal>Reveal ${label}</button></div>`;
    }
  }
  $("dBody").addEventListener("click", e => {
    if (mode !== "view") return;
    const r = revealed[cur.id];
    if (e.target.matches("[data-more]")) { r.hints++; drawTab(); }
    else if (e.target.matches("[data-reveal]")) { r[tab] = true; drawTab(); }
    else if (e.target.matches("[data-copy]")) copyFrom(e.target);
  });
  function copyFrom(btn) {
    const pre = btn.nextElementSibling, t = pre.textContent;
    const fallback = () => { selectText(pre); btn.textContent = "Press Ctrl+C"; };
    try { navigator.clipboard.writeText(t).then(() => { btn.textContent = "Copied"; setTimeout(() => btn.textContent = "Copy", 1200); }, fallback); } catch (err) { fallback(); }
  }
  function selectText(el) { const s = getSelection(), rg = document.createRange(); rg.selectNodeContents(el); s.removeAllRanges(); s.addRange(rg); }
  $("dTabs").addEventListener("click", e => { const b = e.target.closest("button"); if (b && mode === "view") { tab = b.dataset.tab; drawTab(); } });
  $("dMeta").addEventListener("click", e => {
    const g = e.target.closest("[data-goto]"); if (g) return open(g.dataset.goto);
    if (e.target.matches("[data-edit]")) return openForm(cur);
    if (e.target.matches("[data-del]")) {
      if ($("dMeta").querySelector(".confirm")) return;
      const c = document.createElement("div"); c.className = "confirm";
      c.innerHTML = `Delete this question for good? <button class="btn sm" data-yes>Delete</button><button class="btn ghost sm" data-no>Keep it</button>`;
      $("dMeta").appendChild(c);
    }
    if (e.target.matches("[data-yes]")) {
      const id = cur.id;
      state.custom = state.custom.filter(q => q.id !== id);
      delete state.solved[id]; delete state.star[id];
      save(); close(); rebuild(); toast("Question deleted");
    }
    if (e.target.matches("[data-no]")) e.target.closest(".confirm").remove();
  });
  $("dClose").onclick = close; $("scrim").onclick = close;
  $("dDone").onchange = e => toggle("done", cur.id, e.target.checked);
  $("dStar").onchange = e => toggle("star", cur.id, e.target.checked);
  function step(d) { const vis = Q.filter(match); const i = vis.findIndex(x => x.id === cur.id); const nx = vis[i + d] || (i < 0 ? vis[0] : null); if (nx) open(nx.id); }
  $("dPrev").onclick = () => step(-1); $("dNext").onclick = () => step(1);
  document.addEventListener("keydown", e => { if (!$("drawer").hidden && e.key === "Escape") close(); });

  // ---------- add / edit form ----------
  function openForm(existing) {
    mode = "form"; cur = existing || null;
    const c = existing || { title: "", lc: "", diff: "Medium", topic: "", link: "", statement: "", hints: [], pseudo: "", code: "", notes: "" };
    $("dEyebrow").textContent = existing ? "Edit your question" : "Add a question you solved";
    $("dTitle").textContent = existing ? existing.title : "New question";
    $("dMeta").innerHTML = ""; $("dTabs").hidden = true; $("dFoot").hidden = true;
    const topicOpts = [...new Set(TOPICS.map(t => t.title).concat(Q.map(x => x.topic)))].sort();
    $("dBody").innerHTML = `<form class="qform" id="qform" novalidate>
      <label>Title <input id="f-title" required placeholder="15. 3Sum" value="${esc(c.title)}"></label>
      <div class="grid2">
        <label>LeetCode number <input id="f-lc" inputmode="numeric" placeholder="15" value="${esc(c.lc || "")}"></label>
        <label>Difficulty <select id="f-diff">${["Easy", "Medium", "Hard"].map(d => `<option${d === c.diff ? " selected" : ""}>${d}</option>`).join("")}</select></label>
      </div>
      <label>Topic <input id="f-topic" list="f-topics" placeholder="Two pointers" value="${esc(c.topic)}"><datalist id="f-topics">${topicOpts.map(t => `<option value="${esc(t)}">`).join("")}</datalist></label>
      <label>Link (optional) <input id="f-link" type="url" placeholder="https://leetcode.com/problems/3sum/" value="${esc(c.link)}"></label>
      <label>Problem statement (Markdown: - lists, \`\`\`text examples) <textarea id="f-statement" style="min-height:120px;font-family:var(--body)" placeholder="Given an array of numbers and a target, return the indices of the two numbers that add up to the target.\n\n\`\`\`text\nInput:  nums = [2, 7, 11, 15], target = 9\nOutput: [0, 1]\n\`\`\`">${esc(c.statement || "")}</textarea></label>
      <label>Hints, one per line <textarea id="f-hints" placeholder="Sort the array first.\nFix one number, then use two pointers on the rest.">${esc((c.hints || []).join("\n"))}</textarea></label>
      <label>Pseudocode <textarea id="f-pseudo">${esc(c.pseudo)}</textarea></label>
      <label>Python solution <textarea id="f-code" style="min-height:160px">${esc(c.code)}</textarea></label>
      <label>Explanation (optional, Markdown: ### headings, - lists, \`\`\`python code) <textarea id="f-explain" style="min-height:140px;font-family:var(--body)" placeholder="### Why the simple way is too slow\n...\n### The idea that makes it fast\n...">${esc(c.explain || "")}</textarea></label>
      <label>Notes: the trick, the edge case, the complexity <textarea id="f-notes" style="font-family:var(--body)">${esc(c.notes)}</textarea></label>
      <label style="display:flex;gap:8px;align-items:center;font-weight:600"><input type="checkbox" class="chk" id="f-solved" ${existing ? (state.solved[existing.id] ? "checked" : "") : "checked"} style="width:20px"> I solved it on my own</label>
      <div class="formerr" id="f-err"></div>
      <div class="row"><button class="btn" type="submit">${existing ? "Save changes" : "Add question"}</button><button class="btn ghost" type="button" id="f-cancel">Cancel</button></div>
    </form>`;
    showDrawer(true);
    $("f-title").focus();
    $("f-lc").addEventListener("change", () => {
      const n = +$("f-lc").value, hit = Q.find(x => x.lc === n && x.kind !== "Mine");
      if (hit && !$("f-topic").value) $("f-topic").value = hit.topic;
    });
    $("f-cancel").onclick = () => existing ? open(existing.id) : close();
    $("qform").onsubmit = e => {
      e.preventDefault();
      const title = $("f-title").value.trim(), lcv = $("f-lc").value.trim(), link = $("f-link").value.trim();
      if (!title) { $("f-err").textContent = "Give the question a title."; return; }
      if (lcv && !/^\d+$/.test(lcv)) { $("f-err").textContent = "The LeetCode number should be digits only, like 15."; return; }
      if (link && !/^https:\/\//.test(link)) { $("f-err").textContent = "The link should start with https://"; return; }
      const id = existing ? existing.id : "u" + Date.now().toString(36);
      const rec = {
        id, title, lc: lcv ? +lcv : null, diff: $("f-diff").value, topic: $("f-topic").value.trim() || "Other", link,
        statement: $("f-statement").value.replace(/\s+$/, ""),
        hints: $("f-hints").value.split("\n").map(s => s.trim()).filter(Boolean),
        pseudo: $("f-pseudo").value.replace(/\s+$/, ""), code: $("f-code").value.replace(/\s+$/, ""), explain: $("f-explain").value.replace(/\s+$/, ""), notes: $("f-notes").value.trim(),
        date: existing && existing.date ? existing.date : new Date().toISOString().slice(0, 10), updated: Date.now()
      };
      state.custom = state.custom.filter(q => q.id !== id).concat([rec]);
      if ($("f-solved").checked) state.solved[id] = true; else delete state.solved[id];
      save(); rebuild(); open(id); toast(existing ? "Changes saved" : "Question added");
    };
  }
  $("addBtn").onclick = () => openForm(null);

  // ---------- backup / restore ----------
  $("exportBtn").onclick = async () => {
    const data = JSON.stringify({ app: "dsa-with-leetcode", version: 1, exported: new Date().toISOString(), ...state }, null, 2);
    const filename = `dsa-backup-${new Date().toISOString().slice(0, 10)}.json`;
    try {
      const dl = window.claude && window.claude.use ? await window.claude.use("downloads") : null;
      if (dl) { await dl.save({ filename, data }); toast("Backup saved"); return; }
    } catch (e) { if (e && e.code && e.code !== "unavailable") { toast("Backup not saved"); return; } }
    try {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([data], { type: "application/json" }));
      a.download = filename; document.body.appendChild(a); a.click(); a.remove();
      toast("Backup saved");
    } catch (e) { toast("This browser blocked the download"); }
  };
  $("importFile").onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const d = JSON.parse(r.result);
        if (!d || typeof d !== "object") throw 0;
        const before = state.custom.length;
        mergeState(d); save(); rebuild();
        toast(`Backup restored · ${state.custom.length - before} new questions`);
      } catch (err) { toast("That file isn't a backup from this app"); }
      e.target.value = "";
    };
    r.readAsText(f);
  };

  // ---------- filters ----------
  $("q").oninput = e => { filt.q = e.target.value; render(); };
  $("topic").onchange = e => { filt.topic = e.target.value; render(); };
  $("kind").onchange = e => { filt.kind = e.target.value; render(); };
  $("status").onchange = e => { filt.status = e.target.value; render(); };
  $("diffSeg").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; filt.diff = b.dataset.v; $("diffSeg").querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b)); render(); });

  // ---------- learn ----------
  // ---------- interactive widgets inside lessons (```widget fences) ----------
  function mountWidgets(root) {
    root.querySelectorAll(".widget[data-widget]").forEach(el => {
      if (el.dataset.mounted) return; el.dataset.mounted = "1";
      if (el.dataset.widget === "fib") fibLab(el);
    });
  }

  function fibLab(el) {
    const N = 30, SVGNS = "http://www.w3.org/2000/svg";
    const naive = [1, 1]; for (let i = 2; i <= 45; i++) naive[i] = 1 + naive[i - 1] + naive[i - 2];
    const fibv = [0, 1]; for (let i = 2; i <= 90; i++) fibv[i] = fibv[i - 1] + fibv[i - 2];
    const memoCalls = n => n < 1 ? 1 : 2 * n - 1;
    const loopSteps = n => Math.max(0, n - 1);
    const fmt = x => x.toLocaleString("en-US");

    el.innerHTML = `
      <div class="fl">
        <div class="fl-head"><b>Fibonacci lab</b><span>Count the function calls each method makes</span></div>

        <section class="fl-sec">
          <h5>1. Call counter</h5>
          <label class="fl-n">n = <output id="flN">12</output><input type="range" id="flRange" min="1" max="${N}" value="12" aria-label="n"></label>
          <div class="fl-cards" aria-live="polite">
            <div class="fl-card naive"><small>Plain recursion</small><b id="flNaive"></b><span>function calls</span></div>
            <div class="fl-card memo"><small>Memoisation</small><b id="flMemo"></b><span id="flMemoSub">calls</span></div>
            <div class="fl-card bottom"><small>Bottom-up</small><b id="flBottom"></b><span>loop steps, 1 call</span></div>
          </div>
          <p class="fl-note" id="flNote"></p>
        </section>

        <section class="fl-sec">
          <h5>2. Graph: work done as n grows (log scale)</h5>
          <div class="fl-chart" id="flChart"></div>
          <div class="fl-legend"><span class="naive">Plain recursion</span><span class="memo">Memoisation</span><span class="bottom">Bottom-up</span></div>
        </section>

        <section class="fl-sec">
          <h5>3. Recursion tree, one call at a time</h5>
          <div class="fl-ctrls">
            <div class="seg" role="group" aria-label="Method"><button type="button" data-mode="naive" aria-pressed="true">Plain</button><button type="button" data-mode="memo" aria-pressed="false">Memoised</button></div>
            <label>fib(<select id="flTreeN">${[3, 4, 5, 6].map(k => `<option${k === 5 ? " selected" : ""}>${k}</option>`).join("")}</select>)</label>
            <button type="button" class="btn ghost" id="flStep">Step</button>
            <button type="button" class="btn ghost" id="flPlay">Play</button>
            <button type="button" class="btn ghost" id="flReset">Reset</button>
          </div>
          <div class="fl-count" aria-live="polite">Calls so far: <b id="flCalls">0</b> <span id="flCallsOf"></span> <span id="flLast"></span></div>
          <div class="fl-tree" id="flTree"></div>
          <div class="fl-key"><span class="k-calc">computed</span><span class="k-base">base case</span><span class="k-rep">repeated work</span><span class="k-hit">memo hit</span><span class="k-now">current call</span></div>
        </section>

        <section class="fl-sec">
          <h5>4. Bottom-up table, one cell at a time</h5>
          <div class="fl-ctrls">
            <label>fib(<select id="flTabN">${[5, 6, 7, 8, 9, 10, 12].map(k => `<option${k === 8 ? " selected" : ""}>${k}</option>`).join("")}</select>)</label>
            <button type="button" class="btn ghost" id="flTStep">Step</button>
            <button type="button" class="btn ghost" id="flTPlay">Play</button>
            <button type="button" class="btn ghost" id="flTReset">Reset</button>
          </div>
          <div class="fl-count" aria-live="polite">Loop steps: <b id="flTSteps">0</b> <span id="flTEq"></span></div>
          <div class="fl-tab" id="flTab"></div>
        </section>
      </div>`;
    const q = s => el.querySelector(s);

    // ----- 1 + 2: counter and chart -----
    function chart(sel) {
      const W = 560, H = 230, L = 48, R = 12, T = 10, B = 30, maxLog = 7;
      const x = n => L + (n - 1) / (N - 1) * (W - L - R);
      const y = v => T + (1 - Math.log10(Math.max(1, v)) / maxLog) * (H - T - B);
      const path = f => Array.from({ length: N }, (_, i) => `${i ? "L" : "M"}${x(i + 1).toFixed(1)},${y(f(i + 1)).toFixed(1)}`).join("");
      let g = "";
      for (let d = 0; d <= maxLog; d++) g += `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(10 ** d)}" y2="${y(10 ** d)}"/><text class="ax" x="${L - 6}" y="${y(10 ** d) + 4}" text-anchor="end">${d === 0 ? "1" : "10" + (d === 1 ? "" : "<tspan dy='-5' font-size='9'>" + d + "</tspan>")}</text>`;
      for (let n = 5; n <= N; n += 5) g += `<text class="ax" x="${x(n)}" y="${H - B + 16}" text-anchor="middle">${n}</text>`;
      g += `<text class="ax" x="${W - R}" y="${H - 2}" text-anchor="end">n</text>`;
      g += `<path class="ln naive" d="${path(n => naive[n])}"/><path class="ln memo" d="${path(memoCalls)}"/><path class="ln bottom" d="${path(loopSteps)}"/>`;
      g += `<line class="mark" x1="${x(sel)}" x2="${x(sel)}" y1="${T}" y2="${H - B}"/>`;
      [["naive", naive[sel]], ["memo", memoCalls(sel)], ["bottom", loopSteps(sel)]].forEach(([c, v]) => g += `<circle class="dot ${c}" cx="${x(sel)}" cy="${y(v)}" r="4.5"><title>${fmt(v)}</title></circle>`);
      q("#flChart").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Calls against n on a log scale: plain recursion grows exponentially, memoisation and bottom-up grow in a straight line">${g}</svg>`;
    }
    function counter() {
      const n = +q("#flRange").value;
      q("#flN").textContent = n;
      q("#flNaive").textContent = fmt(naive[n]);
      q("#flMemo").textContent = fmt(memoCalls(n));
      q("#flMemoSub").textContent = n >= 2 ? `calls (${n - 2} memo hit${n - 2 === 1 ? "" : "s"})` : "calls";
      q("#flBottom").textContent = fmt(loopSteps(n));
      const ratio = naive[n] / memoCalls(n);
      q("#flNote").innerHTML = `fib(${n}) = <b>${fmt(fibv[n])}</b>. Plain recursion makes <b>${ratio >= 10 ? fmt(Math.round(ratio)) : ratio.toFixed(1)}×</b> as many calls as memoisation${n >= 25 ? " (and it keeps multiplying by about 1.6 for every +1 in n)" : ""}.`;
      chart(n);
    }
    q("#flRange").addEventListener("input", counter);
    counter();

    // ----- 3: recursion tree -----
    let mode = "naive", nodes = [], order = [], pos = 0, timer = null;
    function buildTree(n) {
      nodes = []; order = [];
      const seen = new Set(), memo = new Set();
      let leaf = 0;
      function go(k, depth) {
        const node = { k, depth, kids: [], id: nodes.length }; nodes.push(node); order.push(node);
        if (mode === "memo" && memo.has(k)) { node.kind = "hit"; node.val = fibv[k]; }
        else {
          node.kind = k < 2 ? "base" : "calc";
          if (mode === "naive" && seen.has(k)) node.rep = true;
          seen.add(k);
          if (k >= 2) { node.kids.push(go(k - 1, depth + 1)); node.kids.push(go(k - 2, depth + 1)); }
          node.val = fibv[k]; memo.add(k);
        }
        if (!node.kids.length) node.x = leaf++;
        else node.x = (node.kids[0].x + node.kids[node.kids.length - 1].x) / 2;
        return node;
      }
      go(n, 0);
      return leaf;
    }
    function drawTree() {
      const n = +q("#flTreeN").value, leaves = buildTree(n), depth = Math.max(...nodes.map(d => d.depth));
      const gx = 64, gy = 64, padX = 34, padY = 26, W = Math.max(leaves - 1, 1) * gx + padX * 2, H = depth * gy + padY * 2;
      const X = d => padX + d.x * gx, Y = d => padY + d.depth * gy;
      const visited = new Set(order.slice(0, pos).map(d => d.id)), now = pos ? order[pos - 1].id : -1;
      let g = "";
      nodes.forEach(d => d.kids.forEach(c => g += `<line class="edge${visited.has(c.id) ? " on" : ""}" x1="${X(d)}" y1="${Y(d)}" x2="${X(c)}" y2="${Y(c)}"/>`));
      nodes.forEach(d => {
        const cls = ["nd", d.kind, d.rep ? "rep" : "", visited.has(d.id) ? "on" : "", d.id === now ? "now" : ""].join(" ");
        g += `<g class="${cls}"><rect x="${X(d) - 26}" y="${Y(d) - 14}" width="52" height="28" rx="8"/><text x="${X(d)}" y="${Y(d) + 4}" text-anchor="middle">f(${d.k})</text>` +
          (visited.has(d.id) ? `<text class="val" x="${X(d)}" y="${Y(d) + 27}" text-anchor="middle">${d.kind === "hit" ? "✓ " : ""}${d.val}</text>` : "") + `</g>`;
      });
      q("#flTree").innerHTML = `<svg viewBox="0 0 ${W} ${H + 8}" style="max-width:${W * 1.15}px" role="img" aria-label="Recursion tree for fib(${n})">${g}</svg>`;
      q("#flCalls").textContent = pos;
      const hits = nodes.filter(d => d.kind === "hit").length;
      q("#flCallsOf").textContent = `of ${order.length}` + (mode === "memo" ? ` (${order.length - hits} computed + ${hits} hits)` : ` (only ${n + 1} different values)`);
      const cur = pos ? order[pos - 1] : null;
      q("#flLast").textContent = cur ? `· now calling fib(${cur.k})${cur.kind === "hit" ? ": found in memo" : cur.rep ? ": already worked out before!" : cur.kind === "base" ? ": base case" : ""}` : "";
      q("#flStep").disabled = pos >= order.length;
    }
    function stop() { clearInterval(timer); timer = null; q("#flPlay").textContent = "Play"; }
    function resetTree() { stop(); pos = 0; drawTree(); }
    el.querySelectorAll("[data-mode]").forEach(b => b.addEventListener("click", () => {
      mode = b.dataset.mode; el.querySelectorAll("[data-mode]").forEach(x => x.setAttribute("aria-pressed", x === b ? "true" : "false")); resetTree();
    }));
    q("#flTreeN").addEventListener("change", resetTree);
    q("#flReset").addEventListener("click", resetTree);
    q("#flStep").addEventListener("click", () => { stop(); if (pos < order.length) { pos++; drawTree(); } });
    q("#flPlay").addEventListener("click", () => {
      if (timer) return stop();
      if (pos >= order.length) pos = 0;
      q("#flPlay").textContent = "Pause";
      timer = setInterval(() => { if (!el.isConnected || pos >= order.length) return stop(); pos++; drawTree(); }, 650);
    });
    drawTree();

    // ----- 4: bottom-up table -----
    let tpos = 1, ttimer = null;  // tpos = last filled index
    function drawTab() {
      const m = +q("#flTabN").value;
      let cells = "";
      for (let i = 0; i <= m; i++) {
        const filled = i <= tpos, cls = ["cell", filled ? "on" : "", i === tpos && tpos >= 2 ? "now" : "", tpos >= 2 && (i === tpos - 1 || i === tpos - 2) ? "src" : ""].join(" ");
        cells += `<div class="${cls}"><small>dp[${i}]</small><b>${filled ? fibv[i] : "·"}</b></div>`;
      }
      q("#flTab").innerHTML = cells;
      q("#flTSteps").textContent = Math.max(0, tpos - 1);
      q("#flTEq").innerHTML = tpos >= 2 ? `· dp[${tpos}] = dp[${tpos - 1}] + dp[${tpos - 2}] = ${fibv[tpos - 1]} + ${fibv[tpos - 2]} = <b>${fibv[tpos]}</b>` : "· start: dp[0] = 0 and dp[1] = 1 are the base cases";
      q("#flTStep").disabled = tpos >= m;
    }
    function tstop() { clearInterval(ttimer); ttimer = null; q("#flTPlay").textContent = "Play"; }
    function treset() { tstop(); tpos = 1; drawTab(); }
    q("#flTabN").addEventListener("change", treset);
    q("#flTReset").addEventListener("click", treset);
    q("#flTStep").addEventListener("click", () => { tstop(); if (tpos < +q("#flTabN").value) { tpos++; drawTab(); } });
    q("#flTPlay").addEventListener("click", () => {
      if (ttimer) return tstop();
      if (tpos >= +q("#flTabN").value) tpos = 1;
      q("#flTPlay").textContent = "Pause";
      ttimer = setInterval(() => { if (!el.isConnected || tpos >= +q("#flTabN").value) return tstop(); tpos++; drawTab(); }, 800);
    });
    drawTab();
  }

  // ---------- lesson search ----------
  const plain = s => String(s || "").replace(/```\w*\n?/g, " ").replace(/[*`#>|]+/g, " ").replace(/\s+/g, " ").trim();
  let lessonText = null;   // id -> plain searchable text of the whole lesson, built on first search
  function lessonHay(t) {
    if (!lessonText) lessonText = {};
    if (!lessonText[t.id]) lessonText[t.id] = plain([t.body, (t.pitfalls || []).join(" "), (t.interview || []).join(" "), (t.qa || []).flat().join(" "), t.code, (t.cx || []).flat().join(" ")].join(" "));
    return lessonText[t.id];
  }
  const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // match terms at the start of a word, so "heap" finds "heaps" but not "cheap"
  const wordRe = (w, flags) => new RegExp("(?<![a-z0-9])" + reEsc(w), flags || "i");
  const has = (txt, w) => wordRe(w).test(txt);
  function mark(text, terms) {
    if (!terms.length) return esc(text);
    const re = new RegExp("(?<![a-z0-9])(" + terms.map(reEsc).join("|") + ")", "gi");
    return String(text).split(re).map((part, i) => i % 2 ? `<mark>${esc(part)}</mark>` : esc(part)).join("");
  }
  function snippet(text, terms) {
    let at = -1;
    for (const w of terms) { const k = text.search(wordRe(w)); if (k >= 0 && (at < 0 || k < at)) at = k; }
    if (at < 0) return "";
    const s = Math.max(0, at - 60), e = Math.min(text.length, at + 110);
    return (s ? "…" : "") + mark(text.slice(s, e), terms) + (e < text.length ? "…" : "");
  }
  function renderLearn() {
    const terms = ($("lq").value || "").toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    const groups = GROUP_ORDER.map(g => [g, TOPICS.filter(t => t.group === g)]).filter(([, ts]) => ts.length).map(([g, ts]) => {
      if (!terms.length) return [g, ts.map(t => [t, 0, ""])];
      const hits = ts.map(t => {
        const head = t.title + " " + t.summary + " " + t.group + " " + t.level, body = lessonHay(t);
        if (!terms.every(w => has(head, w) || has(body, w))) return null;
        const inTitle = terms.filter(w => has(t.title, w)).length, inHead = terms.filter(w => has(head, w)).length;
        const score = (t.title.toLowerCase().startsWith(terms[0]) ? 50 : 0) + inTitle * 100 + inHead * 10 + terms.reduce((n, w) => n + Math.min(9, (body.match(wordRe(w, "gi")) || []).length), 0);
        return [t, score, inHead === terms.length ? "" : snippet(body, terms.filter(w => !has(head, w)))];
      }).filter(Boolean).sort((x, y) => y[1] - x[1]);
      return [g, hits];
    }).filter(([, hs]) => hs.length);
    if (terms.length) groups.sort((x, y) => y[1][0][1] - x[1][0][1]);
    $("lgroups").innerHTML = groups.map(([g, hs]) => {
      shown += hs.length;
      const all = TOPICS.filter(t => t.group === g);
      return `<section class="lgroup"><h2>${esc(g)}<small>${terms.length ? `${hs.length} match${hs.length === 1 ? "" : "es"}` : `${all.filter(t => state.read[t.id]).length}/${all.length} understood`}</small></h2><div class="cards">` +
        hs.map(([t, , snip]) => `<button class="card" data-topic="${t.id}"><b>${mark(t.title, terms)}</b><p>${mark(t.summary, terms)}</p>${snip ? `<p class="snip">${snip}</p>` : ""}<span class="meta"><span class="lvl-tag">${esc(t.level)}</span>${state.read[t.id] ? '<span class="lvl-tag done">✓ understood</span>' : ""}</span></button>`).join("") +
        "</div></section>";
    }).join("") || `<p class="empty">No lessons mention “${esc(terms.join(" "))}”. Try a shorter word, like “heap” or “sort”.</p>`;
    $("lCount").textContent = terms.length ? `${shown} of ${TOPICS.length} lessons` : `${TOPICS.length} lessons`;
    stats();
  }
  $("lq").addEventListener("input", renderLearn);
  $("lq").addEventListener("keydown", e => { if (e.key === "Escape" && e.target.value) { e.target.value = ""; renderLearn(); } });
  $("lgroups").addEventListener("click", e => { const c = e.target.closest("[data-topic]"); if (c) setHash("t-" + c.dataset.topic); });
  function solvedLc(n) { return Q.some(x => x.lc === n && (state.solved[x.id] || (x.kind === "LeetCode" && x.lcStatus === "Accepted"))); }
  function renderTopic(id) {
    const i = TOPICS.findIndex(t => t.id === id), t = TOPICS[i];
    if (!t) { setHash("learn"); return; }
    openTopic = id;
    const itemFn = t.id === "must-do-list" ? (txt => txt.split(/,\s*/).map(p => {
      const m = /^(\d+)\s+(.+)$/.exec(p.trim());
      if (!m) return inline(p);
      const n = +m[1], ok = solvedLc(n), mine = Q.find(x => x.lc === n);
      return mine ? `<button class="chip${ok ? " ok" : ""}" data-q="${esc(mine.id)}">${ok ? "✓ " : ""}${n} ${esc(m[2])}</button>`
        : `<a class="chip" href="https://leetcode.com/problemset/?search=${n}" target="_blank" rel="noopener">${n} ${esc(m[2])} ↗</a>`;
    }).join(" ")) : null;
    const prev = TOPICS[i - 1], next = TOPICS[i + 1];
    const prac = t.practice.map(pid => Q.find(x => x.id === pid)).filter(Boolean);
    $("topicBody").innerHTML = `<button class="back" data-back>← All topics</button>
      <div class="eyebrow" style="margin-top:14px">${esc(t.group)} · ${esc(t.level)} · from ${esc(t.src)}</div>
      <h1>${esc(t.title)}</h1>
      <p class="lede">${esc(t.summary)}</p>
      <div class="prose">${md(t.body, itemFn ? { item: itemFn } : {})}</div>
      ${t.cx.length ? `<div class="panel"><h4>Time and space at a glance</h4><div class="cxwrap"><table class="cx">${t.cx.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join("")}</table></div></div>` : ""}
      ${t.code ? `<div class="panel" style="padding:0;border:0;background:none"><h4>In Python</h4>${codeBox(t.code)}</div>` : ""}
      ${t.pitfalls.length ? `<div class="panel"><h4>Common mistakes</h4><ul class="prose">${t.pitfalls.map(p => `<li>${inline(p)}</li>`).join("")}</ul></div>` : ""}
      ${t.interview.length ? `<div class="panel"><h4>Pro tips</h4><ul class="prose">${t.interview.map(p => `<li>${inline(p)}</li>`).join("")}</ul></div>` : ""}
      ${prac.length ? `<div class="panel"><h4>Practise it here</h4><div class="chips">${prac.map(x => `<button class="chip${state.solved[x.id] ? " ok" : ""}" data-q="${esc(x.id)}">${state.solved[x.id] ? "✓ " : ""}${x.kind === "LeetCode" ? "" : x.kind === "Mine" ? "" : "#" + x.n + " "}${esc(x.title)}</button>`).join("")}</div></div>` : ""}
      ${t.qa && t.qa.length ? `<div class="panel"><h4>Check yourself (${t.qa.length} questions)</h4><div class="qa">${t.qa.map(([q, a], i) => `<details><summary><b>${i + 1}.</b> ${inline(q)}</summary><div class="prose">${md(a)}</div></details>`).join("")}</div></div>` : ""}
      <label class="understood"><input type="checkbox" class="chk" id="readChk" ${state.read[t.id] ? "checked" : ""}> I understand this topic</label>
      <div class="topicnav">${prev ? `<button class="btn ghost" data-t="${prev.id}">← ${esc(prev.title)}</button>` : "<span></span>"}${next ? `<button class="btn ghost" data-t="${next.id}">${esc(next.title)} →</button>` : ""}</div>`;
    mountWidgets($("topicBody"));
    $("learnList").hidden = true; $("topicPage").hidden = false;
    window.scrollTo(0, 0);
  }
  $("topicBody").addEventListener("click", e => {
    if (e.target.matches("[data-back]")) return setHash("learn");
    const t = e.target.closest("[data-t]"); if (t) return setHash("t-" + t.dataset.t);
    const q = e.target.closest("[data-q]"); if (q) return open(q.dataset.q);
    if (e.target.matches("[data-copy]")) copyFrom(e.target);
  });
  $("topicBody").addEventListener("change", e => {
    if (e.target.id === "readChk") { if (e.target.checked) state.read[openTopic] = true; else delete state.read[openTopic]; save(); stats(); }
  });

  // ---------- guide / roadmap ----------
  const guideOpen = new Set([0, 1]);
  function renderGuide() {
    const P = ROADMAP.phases; if (!P.length) return;
    const tById = id => TOPICS.find(t => t.id === id);
    const allT = [...new Set(P.flatMap(p => p.topics))], allL = [...new Set(P.flatMap(p => p.lc))];
    const tDone = allT.filter(id => state.read[id]).length, lDone = allL.filter(solvedLc).length;
    $("gTopics").textContent = `${tDone}/${allT.length}`;
    $("gLc").textContent = `${lDone}/${allL.length}`;
    $("gTrack").innerHTML = `<i class="e" style="width:${(tDone + lDone) / (allT.length + allL.length) * 100}%"></i>`;
    const doneP = P.filter(p => p.topics.every(id => state.read[id])).length;
    $("gTxt").textContent = `${doneP} of ${P.length} phases with every lesson understood`;
    $("roadmap").innerHTML = P.map((p, i) => {
      const tR = p.topics.filter(id => state.read[id]).length, lS = p.lc.filter(solvedLc).length, complete = p.topics.length && tR === p.topics.length;
      const lcChip = n => { const ok = solvedLc(n), q = Q.find(x => x.lc === n), name = ROADMAP.lcNames[n] || ""; 
        return q ? `<button class="chip${ok ? " ok" : ""}" data-q="${esc(q.id)}">${ok ? "✓ " : ""}${n} ${esc(name)}</button>`
          : `<a class="chip" href="https://leetcode.com/problemset/?search=${n}" target="_blank" rel="noopener">${n} ${esc(name)} ↗</a>`; };
      return `<li><details class="phase${complete ? " complete" : ""}" data-i="${i}"${guideOpen.has(i) ? " open" : ""}>
        <summary><span class="pn">${complete ? "✓" : i}</span><span><div class="ph-t">${esc(p.title)}</div><div class="ph-m">${esc(p.weeks)} · ${esc(p.level)}</div></span><span class="ph-p">${tR}/${p.topics.length} lessons${p.lc.length ? ` · ${lS}/${p.lc.length} LeetCode` : ""}</span></summary>
        <div class="ph-body">
          <p class="goal">${esc(p.goal)}</p>
          ${p.watch.length ? `<div><h5>Watch in the courses</h5><ul>${p.watch.map(([c, w]) => `<li><b>${esc(c)}:</b> ${esc(w)}</li>`).join("")}</ul></div>` : ""}
          <div><h5>Read in Learn</h5><div class="chips">${p.topics.map(id => { const t = tById(id); return t ? `<button class="chip${state.read[id] ? " ok" : ""}" data-t="${id}">${state.read[id] ? "✓ " : ""}${esc(t.title)}</button>` : ""; }).join("")}</div></div>
          ${p.practice.length ? `<div><h5>Practise in this app</h5><div class="chips">${p.practice.map(id => { const x = Q.find(y => y.id === id); return x ? `<button class="chip${state.solved[id] ? " ok" : ""}" data-q="${esc(id)}">${state.solved[id] ? "✓ " : ""}${x.kind === "LeetCode" ? "" : "#" + x.n + " "}${esc(x.title)}</button>` : ""; }).join("")}</div></div>` : ""}
          ${p.lc.length ? `<div><h5>Then on LeetCode</h5><div class="chips">${p.lc.map(lcChip).join("")}</div></div>` : ""}
          <div><h5>You're ready to move on when</h5><ul>${p.ready.map(r => `<li>${inline(r)}</li>`).join("")}</ul></div>
          <div class="tip">${esc(p.tip)}</div>
        </div></details></li>`;
    }).join("");
  }
  $("roadmap").addEventListener("toggle", e => { const d = e.target.closest("details"); if (d) { const i = +d.dataset.i; d.open ? guideOpen.add(i) : guideOpen.delete(i); } }, true);
  $("roadmap").addEventListener("click", e => {
    const t = e.target.closest("[data-t]"); if (t) { e.preventDefault(); return setHash("t-" + t.dataset.t); }
    const q = e.target.closest("[data-q]"); if (q) { e.preventDefault(); return open(q.dataset.q); }
  });

  // ---------- routing ----------
  function setHash(h, replace) {
    try {
      if (replace) history.replaceState(null, "", "#" + h);
      else if (location.hash !== "#" + h) { location.hash = h; return; }
    } catch (e) {}
    route(); syncRail();
  }
  function showView(v) {
    view = v;
    ["practice", "learn", "guide"].forEach(n => $("v-" + n).hidden = n !== v);
    document.querySelectorAll("nav.views a, nav.rail a").forEach(a => { if (a.dataset.view === v) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  }
  function route() {
    const h = (location.hash || "#practice").slice(1);
    let m;
    if ((m = /^q(\w+)$/.exec(h))) { if (view !== "practice" && view !== "learn") showView("practice"); if (!cur || cur.id !== m[1]) { render(); open(m[1]); } return; }
    if (!$("drawer").hidden && mode === "view") { showDrawer(false); cur = null; }
    if ((m = /^t-([\w-]+)$/.exec(h))) { showView("learn"); renderTopic(m[1]); return; }
    if (h === "learn") { showView("learn"); openTopic = null; $("learnList").hidden = false; $("topicPage").hidden = true; renderLearn(); return; }
    if (h === "guide") { showView("guide"); renderGuide(); return; }
    showView("practice"); render();
  }
  window.addEventListener("hashchange", () => { route(); syncRail(); });
  document.querySelector("nav.views").addEventListener("click", e => {
    const a = e.target.closest("a"); if (!a) return;
    e.preventDefault(); if (!$("drawer").hidden) { showDrawer(false); cur = null; } setHash(a.dataset.view);
  });

  // ---------- floating quick-nav (right side) ----------
  const rail = $("rail"), WIDE = window.matchMedia("(min-width:1300px)");
  function railOpen(o) { rail.classList.toggle("open", o); $("railToggle").setAttribute("aria-expanded", o ? "true" : "false"); }
  function syncRail() {
    const show = WIDE.matches || window.scrollY > 200;
    rail.dataset.show = show ? "true" : "false";
    if (!show) railOpen(false);
    $("railBack").hidden = !(view === "learn" && !$("topicPage").hidden);
  }
  window.addEventListener("scroll", syncRail, { passive: true });
  try { WIDE.addEventListener("change", syncRail); } catch (e) {}
  $("railToggle").addEventListener("click", () => railOpen(!rail.classList.contains("open")));
  rail.addEventListener("click", e => {
    const a = e.target.closest("a[data-view]");
    if (a) { e.preventDefault(); if (!$("drawer").hidden) { showDrawer(false); cur = null; } setHash(a.dataset.view); window.scrollTo(0, 0); railOpen(false); return; }
    if (e.target.closest("#railBack")) { setHash("learn"); window.scrollTo(0, 0); railOpen(false); return; }
    if (e.target.closest("#railTop")) { window.scrollTo({ top: 0, behavior: "smooth" }); railOpen(false); }
  });
  document.addEventListener("click", e => { if (rail.classList.contains("open") && !rail.contains(e.target)) railOpen(false); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && rail.classList.contains("open")) railOpen(false); });

  // ---------- boot ----------
  const getJSON = (u, fallback) => fetch(u).then(r => r.ok ? r.json() : fallback).catch(() => fallback);
  Promise.all([getJSON("data/questions.json", null), getJSON("data/topics.json", []), getJSON("data/my-questions.json", []), getJSON("data/roadmap.json", null)]).then(([qs, ts, mine, rm]) => {
    if (rm) ROADMAP = rm;
    if (!qs) { $("main").innerHTML = '<p class="empty">The question list didn\'t load. Reload the page to try again.</p>'; return; }
    BASE = qs.filter(x => x.kind === "LeetCode").concat(qs.filter(x => x.kind !== "LeetCode"));
    TOPICS = ts; REPO_MINE = Array.isArray(mine) ? mine : [];
    rebuild(); route(); syncRail();
  });
})();
