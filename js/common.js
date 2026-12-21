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
  // heure de publication d'un article : "HH:MM"
  const okTime = h => /^([01]\d|2[0-3]):[0-5]\d$/.test(h || "");
  const nowTime = () => { const t = new Date(); return `${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`; };
  const timeTxt = h => okTime(h) ? ` à ${h.replace(":", "h")}` : "";          // " à 22h26"
  // articles du plus récent au plus ancien : date, puis heure ; à égalité, le dernier ajouté passe devant
  const byNewest = posts => (posts || []).map((p, i) => ({ p, i }))
    .sort((a, b) => String(b.p.date).localeCompare(String(a.p.date))
      || (okTime(b.p.heure) ? b.p.heure : "").localeCompare(okTime(a.p.heure) ? a.p.heure : "")
      || b.i - a.i);
  const fold = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const slugify = s => fold(s).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "article";

  /* ---------- mini Markdown (sûr : tout le HTML est échappé) ---------- */
  const safeUrl = u => /^\s*(javascript|vbscript|data):/i.test(u) ? "#" : u.trim();
  /* style du texte : {police=comic}…{/police}, {couleur=#ff4fd8}…{/couleur}, {taille=grand}…{/taille}
     seules les valeurs de ces listes (et les couleurs #rrggbb) sont acceptées */
  const POLICES = {
    verdana: ["Verdana", "Verdana, Arial, sans-serif"],
    arial: ["Arial", "Arial, Helvetica, sans-serif"],
    tahoma: ["Tahoma", "Tahoma, Verdana, sans-serif"],
    trebuchet: ["Trebuchet MS", "'Trebuchet MS', Arial, sans-serif"],
    comic: ["Comic Sans MS", "'Comic Sans MS', 'Comic Sans', 'Chalkboard SE', cursive"],
    georgia: ["Georgia", "Georgia, 'Times New Roman', serif"],
    times: ["Times New Roman", "'Times New Roman', Times, serif"],
    courier: ["Courier New", "'Courier New', Courier, monospace"],
    impact: ["Impact", "Impact, 'Arial Black', sans-serif"],
    pixel: ["Silkscreen (pixel)", "Silkscreen, 'Courier New', monospace"]
  };
  const TAILLES = { minuscule: ["tout petit", ".75em"], petit: ["petit", ".875em"], grand: ["grand", "1.25em"], "tres-grand": ["très grand", "1.6em"], enorme: ["énorme", "2.2em"] };
  const okColor = c => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c);
  function styles(s) {
    const re = /\{(police|couleur|taille)=([^}\s]+)\}((?:(?!\{\1=)[\s\S])*?)\{\/\1\}/g;
    for (let n = 0; n < 20 && re.test(s); n++) {
      re.lastIndex = 0;
      s = s.replace(re, (m, k, v, t) => {
        v = v.toLowerCase();
        const css = k === "police" ? POLICES[v] && "font-family:" + POLICES[v][1]
          : k === "taille" ? TAILLES[v] && "font-size:" + TAILLES[v][1]
          : okColor(v) && "color:" + v;
        return css ? `<span style="${css.replace(/"/g, "&quot;")}">${t}</span>` : t;
      });
    }
    return s;
  }
  // vidéos : ![description](lien YouTube) ou ![description](video/fichier.mp4)
  const ytId = u => (String(u).match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:\S*?&(?:amp;)?)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/) || [])[1] || "";
  const isVideo = u => /\.(mp4|webm|mov|m4v)(?:[?#]|$)/i.test(u);
  function media(a, u) {
    const id = ytId(u);
    if (id) return `<iframe class="yt" src="https://www.youtube-nocookie.com/embed/${id}" title="${a || "vidéo YouTube"}" loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
    if (isVideo(u)) return `<video src="${safeUrl(u)}" controls preload="metadata" playsinline title="${a}"></video>`;
    return `<img src="${safeUrl(u)}" alt="${a}" loading="lazy" decoding="async">`;
  }
  function inline(s) {
    const codes = [];
    s = s.replace(/`([^`]+)`/g, (m, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, a, u) => media(a, u));
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, t, u) => `<a href="${safeUrl(u)}" target="_blank" rel="noopener">${t}</a>`);
    s = s.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
      .replace(/(^|[^*])\*(?!\s)(.+?)\*/g, "$1<i>$2</i>")
      .replace(/(^|[\s(])_(?!\s)(.+?)_(?=[\s.,;:!?)]|$)/g, "$1<i>$2</i>")
      .replace(/~~(.+?)~~/g, "<s>$1</s>");
    s = styles(s);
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
  const plain = src => String(src || "").replace(/\{\/?(police|couleur|taille)(=[^}\s]*)?\}/g, "").replace(/[#>*_`~\[\]()!-]/g, " ");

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
    const map = rows => (rows || []).map(r => ({ id: r.id, page: r.page, auteur: r.auteur, texte: r.texte, parent: r.parent || null, proprio: !!r.proprio, date: day(r.created_at), ts: r.created_at }));
    const SEL = "select=id,created_at,page,auteur,texte,parent,proprio";
    return {
      list: async page => map(await req(`comments?${SEL}&page=eq.${encodeURIComponent(page)}&order=created_at.asc`)),
      all: async () => map(await req(`comments?${SEL}&order=created_at.desc&limit=1000`)),
      counts: async () => (await req("comments?select=page&limit=5000")).reduce((o, r) => (o[r.page] = (o[r.page] || 0) + 1, o), {}),
      add: async (page, auteur, texte, parent = null) => map(await req("comments", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(parent ? { page, auteur, texte, parent } : { page, auteur, texte }) }))[0],
      // message du propriétaire (depuis l'admin), protégé par le mot de passe de modération : renvoie l'id, ou null si mauvais mot de passe
      ownerAdd: async (page, auteur, texte, parent, pass) => Number(await req("rpc/repondre_proprio", { method: "POST", body: JSON.stringify({ p_page: page, p_auteur: auteur, p_texte: texte, p_parent: parent || "", p_pass: pass }) })) || null,
      del: (id, pass) => req("rpc/supprimer_commentaire", { method: "POST", body: JSON.stringify({ p_id: id, p_pass: pass }) }),
      setPass: pass => req("rpc/definir_moderation", { method: "POST", body: JSON.stringify({ p_pass: pass }) }),
      // compteurs partagés (voir supabase-compteurs.sql) : { visites: 12, "kudos-mon-article": 3, … }
      counters: async () => (await req("compteurs?select=cle,n&limit=5000")).reduce((o, r) => (o[r.cle] = Number(r.n) || 0, o), {}),
      bump: async (cle, delta) => Number(await req("rpc/compter", { method: "POST", body: JSON.stringify({ p_cle: cle, p_delta: delta }) })) || 0
    };
  }

  return { cloud, esc, POLICES, TAILLES, okColor, ytId, isVideo, MOIS, dateLong, dateShort, today, okDate, okTime, nowTime, timeTxt, byNewest, fold, slugify, md, plain, catSvg, sprite, seedOf, serialize, parse, loadData };
})();

/* ---------- ciel étoilé (fond du layout glitter) ----------
   tout le fond est pré-dessiné une fois dans 2 <canvas> fixes et superposés :
   dégradé + arc-en-ciel + étoiles, dessinés en petit, compressés en JPEG très bas
   de gamme puis agrandis (flou + artefacts, comme une vieille image trouvée sur internet),
   avec une trame d'écran par-dessus.
   animation façon GIF en 2 images (les étoiles tournent de 45°) : on montre l'un ou
   l'autre canvas, sans rien redessiner, donc le défilement reste fluide.
   tout reste immobile si l'appareil demande moins d'animations, et rien ne tourne quand l'onglet est caché. */
(() => {
  // ciel étoilé désactivé : le fond du site est maintenant une image (img/deco/fond-ecran.webp, voir style.css).
  // remets STARS = true pour le retrouver.
  const STARS = false;
  const start = () => {
    if (!STARS) return;
    const SCALE = 2, QUALITY = .22, SPEED = 500;   // réduction, qualité JPEG (0 à 1), durée d'une image (ms)
    const box = document.createElement("div");
    box.className = "starfield"; box.setAttribute("aria-hidden", "true");
    const cvs = [document.createElement("canvas"), document.createElement("canvas")];
    cvs[1].className = "off";
    box.append(...cvs);
    document.body.prepend(box);
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    const DUST = ["#ffffff", "#ffffff", "#ffd9f6", "#d4fbff", "#fff6b8", "#e3d4ff"];
    const NEON = ["#ff4fd8", "#7ff6ff", "#fff200", "#7cff6b", "#b98cff", "#ffffff"];
    const R = Math.random, pick = a => a[Math.floor(R() * a.length)], rr = (a, b) => a + R() * (b - a);
    let f = 0, timer = 0, gen = 0;

    function star5(c, x, y, s, rot) {
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? s * .45 : s, a = rot + i * Math.PI / 5 - Math.PI / 2;
        c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      }
      c.closePath();
    }
    // éclat : une croix « + », tournée de 45° (« × ») sur l'image 2
    function spark(c, x, y, L, col, rot) {
      c.strokeStyle = col; c.lineWidth = 1;
      c.beginPath();
      for (let i = 0; i < 4; i++) { const a = rot + i * Math.PI / 2; c.moveTo(x, y); c.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); }
      c.stroke();
      c.fillStyle = "#fff"; c.beginPath(); c.arc(x, y, L > 4 ? 1.3 : .8, 0, Math.PI * 2); c.fill();
    }
    // le ciel derrière les étoiles : dégradé vertical par paliers (+ arc-en-ciel discret si RAINBOW = true)
    const RAINBOW = false;
    function sky(c, w, h) {
      const v = c.createLinearGradient(0, 0, 0, h);
      [["#1d0a46", 0, .25], ["#14063a", .25, .5], ["#0c0424", .5, .75], ["#07020f", .75, 1]].forEach(([col, a, b]) => { v.addColorStop(a, col); v.addColorStop(b, col); });
      c.fillStyle = v; c.fillRect(0, 0, w, h);
      if (!RAINBOW) return;
      // arc-en-ciel discret centré sur le coin bas-droit : rouge à l'extérieur, violet à l'intérieur
      // (le rouge s'arrête juste avant 1 : au-delà du rayon, le dégradé garde la dernière couleur, donc on finit transparent)
      const R = Math.hypot(w, h) * .26, BAND = .099, IN = .99 - BAND * 7;
      const g = c.createRadialGradient(w, h, 0, w, h, R);
      g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(IN, "rgba(0,0,0,0)");
      ["rgba(190,110,255,.17)", "rgba(110,120,255,.17)", "rgba(90,200,255,.16)", "rgba(110,255,150,.15)",
       "rgba(255,240,110,.15)", "rgba(255,170,90,.16)", "rgba(255,90,130,.18)"]
        .forEach((col, i) => { g.addColorStop(IN + i * BAND, col); g.addColorStop(IN + (i + 1) * BAND, col); });
      g.addColorStop(.995, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    }
    // trame d'écran : une ligne sombre sur 3, horizontale et verticale
    let tile = null;
    function grid(c, W, H) {
      if (!tile) {
        tile = document.createElement("canvas"); tile.width = tile.height = 3;
        const t = tile.getContext("2d");
        t.fillStyle = "rgba(0,0,0,.35)"; t.fillRect(0, 0, 3, 1);
        t.fillStyle = "rgba(0,0,0,.25)"; t.fillRect(0, 1, 1, 2);
      }
      c.fillStyle = c.createPattern(tile, "repeat"); c.fillRect(0, 0, W, H);
    }

    function build() {
      const my = ++gen;
      const W = innerWidth, H = innerHeight, w = Math.ceil(W / SCALE), h = Math.ceil(H / SCALE), area = w * h;
      const dust = Array.from({ length: Math.round(area / 110) }, () => ({ x: rr(0, w), y: rr(0, h), r: rr(.4, 1.1), c: pick(DUST), a: rr(.35, 1) }));
      const sparks = Array.from({ length: Math.round(area / 1400) + 18 }, () => ({ x: rr(0, w), y: rr(0, h), L: rr(2.5, 6), c: pick(NEON) }));
      const stars = Array.from({ length: Math.round(area / 6500) + 10 }, () => ({ x: rr(0, w), y: rr(0, h), s: rr(4, 10), c: pick(NEON), fill: R() < .45, rot: R() * Math.PI * 2 }));
      [0, 1].forEach(k => {
        const off = document.createElement("canvas"); off.width = w; off.height = h;
        const c = off.getContext("2d");
        sky(c, w, h);
        for (const d of dust) { c.globalAlpha = d.a; c.fillStyle = d.c; c.beginPath(); c.arc(d.x, d.y, d.r, 0, Math.PI * 2); c.fill(); }
        c.globalAlpha = 1;
        for (const s of sparks) spark(c, s.x, s.y, s.L, s.c, k * Math.PI / 4);
        c.lineWidth = 1;
        for (const s of stars) {
          star5(c, s.x, s.y, s.s, s.rot + k * Math.PI / 4);
          if (s.fill) { c.fillStyle = s.c; c.fill(); c.strokeStyle = "#fff"; c.stroke(); }
          else { c.strokeStyle = s.c; c.stroke(); }
        }
        const img = new Image();
        img.onload = () => {
          if (my !== gen) return;
          const cv = cvs[k]; cv.width = W; cv.height = H;
          const ctx = cv.getContext("2d");
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(img, 0, 0, W, H);
          grid(ctx, W, H);
        };
        img.src = off.toDataURL("image/jpeg", QUALITY);
      });
    }
    const show = () => { cvs[1].classList.toggle("off", f === 0); };
    const run = () => {
      clearInterval(timer); timer = 0;
      if (calm.matches) { f = 0; show(); return; }
      if (!document.hidden) timer = setInterval(() => { f = 1 - f; show(); }, SPEED);
    };
    build(); run();
    // on ne redessine que si la largeur change ou la hauteur change beaucoup
    // (sur mobile, la barre d'adresse qui apparaît/disparaît ne doit pas mélanger les étoiles)
    let rt, lastW = innerWidth, lastH = innerHeight;
    addEventListener("resize", () => {
      if (innerWidth === lastW && Math.abs(innerHeight - lastH) < 150) return;
      lastW = innerWidth; lastH = innerHeight;
      clearTimeout(rt); rt = setTimeout(build, 150);
    });
    document.addEventListener("visibilitychange", run);
    calm.addEventListener?.("change", run);
  };
  if (document.body) start(); else addEventListener("DOMContentLoaded", start);
})();

/* ---------- pointillés animés (layout glitter) ----------
   2 images : toutes les 0,5 s on décale la variable CSS --fourmis de 12px (voir style.css), ce qui échange violet et vert sur place.
   pas d'animation CSS en continu : le navigateur ne redessine les bordures que 2 fois par seconde,
   rien ne tourne quand l'onglet est caché, et tout reste immobile si l'appareil demande moins d'animations. */
(() => {
  const root = document.documentElement, calm = matchMedia("(prefers-reduced-motion: reduce)");
  let f = 0, timer = 0;
  const run = () => {
    clearInterval(timer); timer = 0;
    if (calm.matches || !root.classList.contains("glitter")) { root.style.removeProperty("--fourmis"); return; }
    if (!document.hidden) timer = setInterval(() => { f = 1 - f; root.style.setProperty("--fourmis", f * 12 + "px"); }, 500);
  };
  run();
  document.addEventListener("visibilitychange", run);
  calm.addEventListener?.("change", run);
})();

/* ---------- curseur animé : fait défiler les 16 images de la flèche et de la main arc-en-ciel (une boucle = 1,28 s) ----------
   les images sont préchargées pour éviter tout clignotement ; l'animation s'arrête quand l'onglet est caché
   ou si l'appareil demande moins d'animations (le curseur reste alors fixe). */
(() => {
  const root = document.documentElement, calm = matchMedia("(prefers-reduced-motion: reduce)");
  const base = new URL("img/curseur/", document.baseURI).href;
  const load = (name, x, y, fallback) => Array.from({ length: 16 }, (_, i) => {
    const src = base + name + "-" + i + ".png";
    new Image().src = src;
    return `url("${src}") ${x} ${y}, ${fallback}`;
  });
  const fleche = load("fleche", 0, 0, "auto"), main = load("main", 5, 0, "pointer");
  let i = 0, timer = 0;
  const show = () => { root.style.cursor = fleche[i]; root.style.setProperty("--main", main[i]); };
  const run = () => {
    clearInterval(timer); timer = 0;
    if (calm.matches) { root.classList.remove("curseur-anime"); root.style.removeProperty("cursor"); return; }
    root.classList.add("curseur-anime"); show();
    if (!document.hidden) timer = setInterval(() => { i = (i + 1) % 16; show(); }, 80);
  };
  run(); document.addEventListener("visibilitychange", run); calm.addEventListener?.("change", run);
})();
