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
  function inline(s) {
    const codes = [];
    s = s.replace(/`([^`]+)`/g, (m, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, a, u) => `<img src="${safeUrl(u)}" alt="${a}" loading="lazy">`);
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

  return { cloud, esc, POLICES, TAILLES, okColor, MOIS, dateLong, dateShort, today, okDate, fold, slugify, md, plain, catSvg, sprite, seedOf, serialize, parse, loadData };
})();

/* ---------- ciel étoilé (fond du layout glitter) ----------
   un <canvas> fixe derrière la page : poussière d'étoiles qui scintille,
   éclats à 4 branches, étoiles néon qui tournent, étoiles filantes.
   léger parallaxe au défilement ; tout reste immobile si l'appareil
   demande moins d'animations, et rien ne tourne quand l'onglet est caché. */
(() => {
  const start = () => {
    const cv = document.createElement("canvas");
    cv.className = "starfield"; cv.setAttribute("aria-hidden", "true");
    document.body.prepend(cv);
    const ctx = cv.getContext("2d");
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    const DUST = ["#ffffff", "#ffffff", "#ffd9f6", "#d4fbff", "#fff6b8", "#e3d4ff"];
    const NEON = ["#ff4fd8", "#7ff6ff", "#fff200", "#7cff6b", "#b98cff"];
    const R = Math.random, pick = a => a[Math.floor(R() * a.length)], TAU = Math.PI * 2;
    let W = 0, H = 0, dust = [], glints = [], neons = [], shoots = [], nextShoot = 0, raf = 0, last = 0;

    function build() {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      W = innerWidth; H = innerHeight;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const area = W * H;
      dust = Array.from({ length: Math.round(area / 750) }, () => ({
        x: R() * W, y: R() * H, r: R() ** 4 * 1.6 + .35, c: pick(DUST),
        a: .3 + R() * .7, sp: .4 + R() * 1.8, ph: R() * TAU, z: .2 + R() * .8 }));
      // voie lactée : même angle que la bande CSS (118deg), étoiles serrées autour de la diagonale
      const ux = .469, uy = -.883, L = Math.hypot(W, H) / 2, gauss = () => (R() + R() + R() - 1.5) / 1.5;
      for (let i = 0; i < Math.round(area / 1300); i++) {
        const u = (R() * 2 - 1) * L, v = gauss() * Math.min(W, H) * .13;
        const x = W / 2 + ux * u - uy * v, y = H / 2 + uy * u + ux * v;
        if (x < 0 || x > W || y < 0 || y > H) continue;
        dust.push({ x, y, r: R() ** 5 * 1.2 + .3, c: pick(DUST), a: .2 + R() * .6, sp: .4 + R() * 1.8, ph: R() * TAU, z: .2 + R() * .3 });
      }
      glints = Array.from({ length: Math.round(area / 20000) + 10 }, () => ({
        x: R() * W, y: R() * H, s: 4 + R() * 8, c: R() < .45 ? "#ffffff" : pick(NEON),
        sp: .25 + R() * .6, ph: R() * TAU, z: .5 + R() * .5 }));
      neons = Array.from({ length: Math.round(area / 55000) + 6 }, () => ({
        x: R() * W, y: R() * H, s: 7 + R() * 11, c: pick(NEON), fill: R() < .3,
        rot: R() * TAU, vr: (R() - .5) * .00035, sp: .3 + R() * .5, ph: R() * TAU, z: .6 + R() * .4 }));
    }
    const wrap = (v, m) => ((v % m) + m) % m;
    function star5(x, y, s, rot) {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? s * .45 : s, a = rot + i * Math.PI / 5 - Math.PI / 2;
        ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      }
      ctx.closePath();
    }
    function sparkle(x, y, s) {
      ctx.beginPath();
      ctx.moveTo(x, y - s);
      ctx.quadraticCurveTo(x, y, x + s, y); ctx.quadraticCurveTo(x, y, x, y + s);
      ctx.quadraticCurveTo(x, y, x - s, y); ctx.quadraticCurveTo(x, y, x, y - s);
      ctx.fill();
    }
    function draw(t) {
      const sec = t / 1000, sy = scrollY, still = calm.matches;
      ctx.clearRect(0, 0, W, H);
      // poussière d'étoiles
      for (const d of dust) {
        const tw = still ? .8 : .55 + .45 * Math.sin(sec * d.sp + d.ph);
        ctx.globalAlpha = d.a * tw; ctx.fillStyle = d.c;
        ctx.beginPath(); ctx.arc(d.x, wrap(d.y - sy * d.z * .08, H), d.r, 0, TAU); ctx.fill();
      }
      // éclats à 4 branches avec halo
      for (const g of glints) {
        const f = still ? .6 : Math.max(0, Math.sin(sec * g.sp + g.ph)) ** 2;
        const x = g.x, y = wrap(g.y - sy * g.z * .12, H), s = g.s * (.45 + .55 * f);
        const halo = ctx.createRadialGradient(x, y, 0, x, y, s * 2.2);
        halo.addColorStop(0, g.c); halo.addColorStop(1, "transparent");
        ctx.globalAlpha = .18 + .3 * f; ctx.fillStyle = halo;
        ctx.beginPath(); ctx.arc(x, y, s * 2.2, 0, TAU); ctx.fill();
        ctx.globalAlpha = .35 + .65 * f; ctx.fillStyle = g.c; sparkle(x, y, s);
        ctx.fillStyle = "#fff"; sparkle(x, y, s * .4);
      }
      // étoiles néon (contour lumineux) qui tournent doucement
      ctx.lineWidth = 1.6; ctx.lineJoin = "round";
      for (const n of neons) {
        const x = n.x, y = wrap(n.y - sy * n.z * .16, H), rot = n.rot + (still ? 0 : t * n.vr);
        ctx.globalAlpha = still ? .75 : .55 + .35 * Math.sin(sec * n.sp + n.ph);
        ctx.shadowColor = n.c; ctx.shadowBlur = 12;
        star5(x, y, n.s, rot);
        if (n.fill) { ctx.fillStyle = n.c; ctx.fill(); } else { ctx.strokeStyle = n.c; ctx.stroke(); }
      }
      ctx.shadowBlur = 0;
      // étoiles filantes
      if (!still) {
        if (t > nextShoot) {
          const left = R() < .5, ang = (left ? 1 : -1) * (.32 + R() * .25);
          shoots.push({ x: left ? R() * W * .6 : W * .4 + R() * W * .6, y: R() * H * .45, ang, v: .55 + R() * .35, len: 110 + R() * 120, born: t, life: 900 + R() * 600, c: pick(NEON) });
          nextShoot = t + 3500 + R() * 6000;
        }
        shoots = shoots.filter(s => t - s.born < s.life);
        for (const s of shoots) {
          const k = (t - s.born) / s.life, dist = (t - s.born) * s.v;
          const dx = Math.cos(s.ang) * (s.ang > 0 ? 1 : -1), dy = Math.abs(Math.sin(s.ang));
          const hx = s.x + dx * dist, hy = s.y + dy * dist, tx = hx - dx * s.len, ty = hy - dy * s.len;
          const gr = ctx.createLinearGradient(hx, hy, tx, ty);
          gr.addColorStop(0, "#ffffff"); gr.addColorStop(.25, s.c); gr.addColorStop(1, "transparent");
          ctx.globalAlpha = Math.sin(k * Math.PI); ctx.strokeStyle = gr; ctx.lineWidth = 2; ctx.lineCap = "round";
          ctx.shadowColor = s.c; ctx.shadowBlur = 10;
          ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(tx, ty); ctx.stroke();
          ctx.shadowBlur = 0;
        }
      }
      ctx.globalAlpha = 1;
    }
    function loop(t) {
      raf = requestAnimationFrame(loop);
      if (t - last < 33) return; // ~30 images/s, ça suffit pour scintiller
      last = t; draw(t);
    }
    const run = () => {
      cancelAnimationFrame(raf);
      if (calm.matches || document.hidden) { if (!document.hidden) draw(performance.now()); return; }
      raf = requestAnimationFrame(loop);
    };
    build(); run();
    let rt; addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { build(); run(); }, 150); });
    addEventListener("scroll", () => { if (calm.matches) draw(performance.now()); }, { passive: true });
    document.addEventListener("visibilitychange", run);
    calm.addEventListener?.("change", run);
  };
  if (document.body) start(); else addEventListener("DOMContentLoaded", start);
})();
