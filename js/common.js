/* Outils partagés par le site (main.js) et l'interface admin (admin.js) :
   échappement, dates, mini-Markdown, avatars pixel, chargement de data.js. */
window.SB = (() => {
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ---------- dates ---------- */
  const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  const MOIS_C = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
  const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
  const parts = iso => String(iso || "").split("-").map(Number);
  const okDate = iso => /^\d{4}-\d{2}-\d{2}$/.test(iso || "");
  const dateLong = iso => { if (!okDate(iso)) return ""; const [y, m, d] = parts(iso); return `${JOURS[new Date(y, m - 1, d).getDay()]} ${d} ${MOIS[m - 1]} ${y}`; };
  const dateShort = iso => { if (!okDate(iso)) return ""; const [y, m, d] = parts(iso); return `${d} ${MOIS_C[m - 1]} ${y}`; };
  const today = () => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };
  const fold = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const slugify = s => fold(s).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "article";

  /* ---------- mini Markdown (sûr : tout le HTML est échappé) ---------- */
  const safeUrl = u => /^\s*(javascript|vbscript|data):/i.test(u) ? "#" : u.trim();
  function inline(s) {
    const codes = [];
    s = s.replace(/`([^`]+)`/g, (m, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, a, u) => `<img src="${safeUrl(u)}" alt="${a}" loading="lazy">`);
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, t, u) => `<a href="${safeUrl(u)}" target="_blank" rel="noopener">${t}</a>`);
    s = s.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
      .replace(/(^|[^*])\*(?!\s)(.+?)\*/g, "$1<i>$2</i>")
      .replace(/(^|[\s(])_(?!\s)(.+?)_(?=[\s.,;:!?)]|$)/g, "$1<i>$2</i>")
      .replace(/~~(.+?)~~/g, "<s>$1</s>");
    return s.replace(/\u0000(\d+)\u0000/g, (m, i) => `<code>${codes[i]}</code>`);
  }
  function md(src) {
    const lines = String(src || "").replace(/\r\n?/g, "\n").split("\n");
    const out = []; let para = [], list = null, quote = [];
    const flushP = () => { if (para.length) { out.push("<p>" + para.map(l => inline(esc(l))).join("<br>") + "</p>"); para = []; } };
    const flushL = () => { if (list) { out.push(`<${list.t}>` + list.items.map(i => "<li>" + inline(esc(i)) + "</li>").join("") + `</${list.t}>`); list = null; } };
    const flushQ = () => { if (quote.length) { out.push("<blockquote>" + quote.map(l => inline(esc(l))).join("<br>") + "</blockquote>"); quote = []; } };
    const flush = () => { flushP(); flushL(); flushQ(); };
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i]; let m;
      if (/^```/.test(l)) {
        flush(); const buf = []; i++;
        while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
        out.push("<pre>" + esc(buf.join("\n")) + "</pre>"); continue;
      }
      if (!l.trim()) { flush(); continue; }
      if ((m = l.match(/^#{1,6}\s+(.*)/))) { flush(); out.push("<h3>" + inline(esc(m[1])) + "</h3>"); continue; }
      if (/^(-{3,}|\*{3,})\s*$/.test(l.trim())) { flush(); out.push("<hr>"); continue; }
      if ((m = l.match(/^>\s?(.*)/))) { flushP(); flushL(); quote.push(m[1]); continue; }
      if ((m = l.match(/^\s*[-*]\s+(.*)/))) { flushP(); flushQ(); if (!list || list.t !== "ul") { flushL(); list = { t: "ul", items: [] }; } list.items.push(m[1]); continue; }
      if ((m = l.match(/^\s*\d+[.)]\s+(.*)/))) { flushP(); flushQ(); if (!list || list.t !== "ol") { flushL(); list = { t: "ol", items: [] }; } list.items.push(m[1]); continue; }
      flushL(); flushQ(); para.push(l);
    }
    flush();
    return out.join("\n");
  }
  const plain = src => String(src || "").replace(/[#>*_`~\[\]()!-]/g, " ");

  /* ---------- avatars pixel ---------- */
  const CAT = [
    "..HHHHHHHHHHHH..", ".HKK........KKH.", ".HKPK......KPKH.", ".HKPPK....KPPKH.",
    ".HKWWWKKKKWWWKH.", ".HKWWWWWWWWWWKH.", "HHKWWWWWWWWWWKHH", "HHKWLEWWWWLEWKHH",
    "HHKWEEWWWWEEWKHH", "HHKPWWWWWWWWPKHH", ".HKWWWWPPWWWWKH.", "..KWWWKWWKWWWK..",
    "...KWWWKKWWWK...", "....KKKKKKKK....", "...SSSSSSSSSS...", "..SSSSSYSSSSSS.."
  ];
  const CAT_COL = { K: "#1a1030", W: "#ffffff", P: "#ff9fd0", E: "#1a1030", L: "#7ff6ff", H: "#9d5cff", S: "#ff4fa3", Y: "#fff200" };
  function catSvg(label) {
    let r = "";
    CAT.forEach((row, y) => [...row].forEach((c, x) => { if (CAT_COL[c]) r += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${CAT_COL[c]}"/>`; }));
    return `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" role="img" aria-label="${esc(label || "avatar")}">${r}</svg>`;
  }
  const PAL = [["#ff4fd8", "#ffd6f5"], ["#00c2e8", "#d4f7ff"], ["#5fd94e", "#e3ffd9"], ["#ffcf00", "#fffbd1"], ["#9d5cff", "#ecdfff"], ["#ff8a1f", "#ffe8cf"]];
  function rng(seed) { let a = seed * 9301 + 49297; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const seedOf = name => [...String(name)].reduce((n, c) => n * 31 + c.charCodeAt(0) | 0, 7) >>> 0;
  function sprite(seed) {
    const r = rng(Number(seed) || 0), [fg, bg] = PAL[Math.floor(r() * PAL.length)];
    let rects = "";
    for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) {
      const core = y >= 2 && y <= 6 && x >= 1;
      if (core || r() < (y < 2 ? .35 : .55)) rects += `<rect x="${x}" y="${y}" width="1" height="1"/><rect x="${7 - x}" y="${y}" width="1" height="1"/>`;
    }
    const face = `<g fill="#1a1030"><rect x="2" y="3" width="1" height="1"/><rect x="5" y="3" width="1" height="1"/><rect x="3" y="5" width="2" height="1"/></g>`;
    return { bg, svg: `<svg viewBox="0 0 8 8" shape-rendering="crispEdges" aria-hidden="true"><g fill="${fg}">${rects}</g>${face}</svg>` };
  }

  /* ---------- data.js : lecture / écriture ---------- */
  const HEADER = "/* Contenu du blog : modifié par admin.html (ou à la main).\n   Format JSON : garde les guillemets droits et les virgules. */\n";
  const serialize = data => HEADER + "window.DATA = " + JSON.stringify(data, null, 2) + ";\n";
  const parse = text => JSON.parse(String(text).replace(/^[\s\S]*?window\.DATA\s*=\s*/, "").replace(/;\s*$/, ""));
  function loadData(cb, fail, plainUrl) {
    const s = document.createElement("script");
    s.src = plainUrl ? "js/data.js" : "js/data.js?v=" + Date.now();   // ?v= évite le cache de GitHub Pages
    s.onload = () => window.DATA ? cb(window.DATA) : fail();
    s.onerror = () => plainUrl ? fail() : loadData(cb, fail, true);    // 2e essai sans ?v= (fichier ouvert en local)
    document.head.appendChild(s);
  }

  /* ---------- commentaires partagés (Supabase, voir supabase.sql) ---------- */
  function cloud(site) {
    const url = String((site && site.supabaseUrl) || "").trim().replace(/\/+$/, "");
    const key = String((site && site.supabaseKey) || "").trim();
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) || !key) return null;
    const headers = { apikey: key, "Content-Type": "application/json" };
    if (!key.startsWith("sb_")) headers.Authorization = "Bearer " + key;   // ancienne clé "anon" (JWT)
    async function req(path, opt = {}) {
      const r = await fetch(`${url}/rest/v1/${path}`, { cache: "no-store", ...opt, headers: { ...headers, ...(opt.headers || {}) } });
      if (!r.ok) { const e = new Error("supabase"); e.status = r.status; try { e.msg = (await r.json()).message; } catch (x) {} throw e; }
      return r.status === 204 ? null : r.json();
    }
    const day = ts => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
    const map = rows => (rows || []).map(r => ({ id: r.id, page: r.page, auteur: r.auteur, texte: r.texte, date: day(r.created_at), ts: r.created_at }));
    const SEL = "select=id,created_at,page,auteur,texte";
    return {
      list: async page => map(await req(`comments?${SEL}&page=eq.${encodeURIComponent(page)}&order=created_at.asc`)),
      all: async () => map(await req(`comments?${SEL}&order=created_at.desc&limit=1000`)),
      counts: async () => (await req("comments?select=page&limit=5000")).reduce((o, r) => (o[r.page] = (o[r.page] || 0) + 1, o), {}),
      add: async (page, auteur, texte) => map(await req("comments", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ page, auteur, texte }) }))[0],
      del: (id, pass) => req("rpc/supprimer_commentaire", { method: "POST", body: JSON.stringify({ p_id: id, p_pass: pass }) }),
      setPass: pass => req("rpc/definir_moderation", { method: "POST", body: JSON.stringify({ p_pass: pass }) })
    };
  }

  return { cloud, esc, MOIS, dateLong, dateShort, today, okDate, fold, slugify, md, plain, catSvg, sprite, seedOf, serialize, parse, loadData };
})();
