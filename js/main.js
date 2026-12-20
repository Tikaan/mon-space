/* Moteur du blog : construit l'en-tête, les pages et les petits gadgets.
   Le contenu vient de js/data.js, que l'on modifie depuis admin.html. */
{
  const { esc, dateLong, dateShort, today, timeTxt, byNewest, fold, md, plain, catSvg, sprite, seedOf, MOIS } = window.SB;
  const PAGE = document.body.dataset.page;
  const app = document.getElementById("app");
  let S, CATS, POSTS;

  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  const catName = id => (CATS.find(c => c.id === id) || {}).nom || "";
  const parts = iso => iso.split("-").map(Number);

  /* ---------- avatars ---------- */
  // un·e ami·e : sa photo si on en a mis une dans l'admin, sinon son avatar pixel
  const friendAv = f => f.photo ? { bg: "#0a0418", svg: `<img src="${esc(f.photo)}" alt="" loading="lazy">` } : sprite(f.seed);
  // ma photo de profil seulement si le message vient vraiment de moi (posté depuis l'admin) :
  // quelqu'un qui écrit juste mon pseudo n'a pas ma photo
  const avatarFor = (name, mine = false) => {
    if (mine) return S.photo ? { bg: "#0a0418", svg: `<img src="${esc(S.photo)}" alt="" loading="lazy">` } : { bg: "#1a2a7a", svg: catSvg(name) };
    return (f => f ? friendAv(f) : sprite(seedOf(name)))(findFriend(name));
  };
  // mon pseudo est réservé : personne d'autre ne peut l'utiliser (vérifié aussi par Supabase)
  const reserved = name => { const n = norm(name), me = norm(S.pseudo); return !!me && n.includes(me); };
  // retrouve l'ami·e qui a signé un commentaire, même avec une majuscule,
  // un symbole ou une lettre de différence (« kolt1Lasko0 » = « kolt1lask0 »)
  const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");
  const oneEdit = (a, b) => {
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0, j = 0, diff = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++diff > 1) return false;
      if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
    }
    return diff + (a.length - i) + (b.length - j) <= 1;
  };
  function findFriend(name) {
    const amis = S.amis || [], n = norm(name);
    return amis.find(a => a.nom === name) || (n && amis.find(a => norm(a.nom) === n))
      || (n.length >= 5 && amis.find(a => norm(a.nom).length >= 5 && oneEdit(norm(a.nom), n))) || null;
  }
  const profilePic = () => S.photo ? `<img src="${esc(S.photo)}" alt="photo de ${esc(S.pseudo)}">` : catSvg("avatar de " + S.pseudo);

  /* ---------- toast ---------- */
  const toastEl = document.getElementById("toast");
  let toastT;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastT);
    toastT = setTimeout(() => toastEl.classList.remove("show"), 2600);
  }

  /* ---------- décoration du menu : stickers + blinkies ----------
     mets le chemin d'une image (ex : "img/deco/sticker1.gif") à la place de "" ;
     un emplacement vide affiche un cadre pointillé (placeholder). */
  const D_ = "img/deco/";
  const DECO = {
    // 1 et 2 à gauche, 3 et 4 à droite
    stickers: [D_ + "sticker-licorne.png", D_ + "stamp-k18.gif", D_ + "sticker-ourson.png", D_ + "stamp-miku.gif"],
    // 3 au-dessus du menu, 3 en dessous
    blinkies: [D_ + "blinkie-mcr.gif", D_ + "blinkie-online-friends.gif", D_ + "blinkie-run-away.gif",
      D_ + "blinkie-cuillere.gif", D_ + "blinkie-h8rz.gif", D_ + "blinkie-addicted-pc.gif"],
    // stamps sous la musique, dans la colonne de gauche
    stamps: [D_ + "stamp-etoiles.gif", D_ + "stamp-smiley.gif"],
    // stamp à droite du titre dans « Musique de profil »
    musique: D_ + "stamp-k19.gif",
    // grande figurine sous les stamps, en bas de la colonne de gauche ("" = rien)
    figurine: D_ + "figurine-monika.png",
    // encadré "Blog de …" sur l'accueil : un blinkie à gauche du titre, un à droite
    banniere: [D_ + "blinkie-welcome.gif", D_ + "stamp-monika.png"],
    // petits blinkies à côté des titres roses des encadrés (accueil + colonne de gauche)
    titres: { bientot: D_ + "blinkie-zzz.gif", derniers: D_ + "blinkie-woh-my-g.gif", apropos: D_ + "blinkie-yeux.gif",
      profil: D_ + "stamp-rei.gif", infos: D_ + "blinkie-gaming.gif", interets: D_ + "blinkie-noir.gif" }
  };
  const hdeco = (titre, src) => `<span class="htitle">${titre}${src ? `<img class="hdeco" src="${esc(src)}" alt="" aria-hidden="true">` : ""}</span>`;
  const decoImg = (src, label) => src ? `<img src="${esc(src)}" alt="">` : `<span class="ph-deco">${label}</span>`;
  const decoRow = (list, from) => `<div class="blinkrow" aria-hidden="true">${list.map((s, i) => `<span class="bk">${decoImg(s, "blinkie " + (from + i))}</span>`).join("")}</div>`;

  /* ---------- en-tête, menu, pied de page ---------- */
  function shell() {
    const navs = [["index.html", "Accueil", "home"], ["blog.html", "Blog", "blog"],
      ...CATS.map(c => [`blog.html#cat-${c.id}`, c.nom]),
      ["index.html#amis", "Amis"], ["index.html#livre-dor", "Livre d'or"]];
    const [a, b] = splitTitle(S.titreSite || "mon★space");
    document.getElementById("top").innerHTML = `
      <div class="top"><div class="top-in">
        <a class="logo" href="index.html"><b>${esc(a)}</b>${esc(b)} <span>| Accueil</span></a>
        <form class="search" role="search" id="search">
          <input id="q" type="search" placeholder="chercher un article…" aria-label="Chercher un article">
          <button type="submit">Rechercher</button>
        </form>
        <div class="top-links"><a href="#" data-toast="besoin d'aide ? laisse un mot dans le livre d'or ♥">Aide</a> | <a href="#" data-toast="on ne se déconnecte jamais de mon★space ✧">Déconnexion</a></div>
      </div></div>
      <nav class="nav" aria-label="Menu principal"><div class="nav-in">
        <div class="stickers" aria-hidden="true">${DECO.stickers.map((s, i) => `<span class="stk s${i + 1}">${decoImg(s, "sticker " + (i + 1))}</span>`).join("")}</div>
        ${decoRow(DECO.blinkies.slice(0, 3), 1)}
        <div class="nav-links">${navs.map(([h, t, p]) => `<a href="${h}"${p === PAGE ? ' class="on" aria-current="page"' : ""}>${esc(t)}</a>`).join("")}</div>
        ${decoRow(DECO.blinkies.slice(3), 4)}
      </div></nav>`;
    document.getElementById("foot").innerHTML = `
      <p><a href="index.html">Accueil</a> | <a href="blog.html">Blog</a></p>
      <p>© ${new Date().getFullYear()} ${esc(S.pseudo)} · fait avec amour en Verdana, Arial &amp; Tahoma</p>
`;
    document.getElementById("search").addEventListener("submit", e => {
      e.preventDefault();
      const q = document.getElementById("q").value.trim();
      if (PAGE === "blog") { state.q = q; renderBlog(); return; }
      try { sessionStorage.setItem("sb-q", q); } catch (err) {}
      location.href = "blog.html";
    });
  }
  // "mon★space" -> "mon★" en gras + "space"
  function splitTitle(t) { const i = t.indexOf("★"); return i > 0 ? [t.slice(0, i + 1), t.slice(i + 1)] : [t, ""]; }


  /* ---------- morceaux réutilisables ---------- */
  const box = (title, inner, extra = "", id = "") => `<section class="box ${extra}"${id ? ` id="${id}"` : ""}><h2>${title}</h2>${inner}</section>`;
  /* commentaires : partagés en ligne (Supabase) si configuré, sinon gardés sur l'appareil */
  let CLOUD = null;
  const localComs = key => store.get(key, []);
  const comCount = p => (p.commentaires || []).length + (CLOUD ? 0 : localComs("sb-com-" + p.slug).length);
  async function migrateLocal(page, key) {          // les anciens commentaires "locaux" sont envoyés en ligne
    const loc = localComs(key);
    if (!loc.length) return;
    const rest = [];
    for (const c of loc) { try { await CLOUD.add(page, String(c.auteur).slice(0, 30), String(c.texte).slice(0, 600), /^[cs][0-9]+$/.test(c.parent || "") ? c.parent : null); } catch (e) { rest.push(c); } }
    store.set(key, rest);
  }
  function mountComments({ list, count, page, base, form, key, newestFirst, suffix = "" }) {
    const L = document.getElementById(list), C = document.getElementById(count), F = document.getElementById(form);
    let remote = [], failed = false, replyTo = null;   // replyTo : clé du fil auquel on est en train de répondre
    // chaque commentaire a une clé : "s0" (écrit dans data.js), "c12" (en ligne), "l3" (gardé sur l'appareil)
    const all = () => [
      ...base.map((c, i) => ({ ...c, k: "s" + i })),
      ...remote.map(c => ({ ...c, k: "c" + c.id })),
      ...(CLOUD ? [] : localComs(key).map((c, i) => ({ ...c, k: "l" + i })))
    ].sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.ts || "").localeCompare(String(b.ts || "")));
    const draw = () => {
      const items = all(), keys = new Set(items.map(c => c.k));
      // un seul niveau de réponses : une réponse dont le parent a disparu s'affiche comme un commentaire normal
      const tops = items.filter(c => !c.parent || !keys.has(c.parent));
      if (newestFirst) tops.reverse();
      const kids = k => items.filter(c => c.parent === k && keys.has(k));
      L.innerHTML = (tops.length ? tops.map(c => `<div class="thread">${comItem(c)}
        <div class="replies">${kids(c.k).map(r => comItem(r, true)).join("")}${replyTo === c.k ? replyForm(c.k) : ""}</div></div>`).join("")
        : `<p class="empty">pas encore de commentaire… sois le·la premier·e ✧</p>`)
        + (failed ? `<p class="empty">⚠ les commentaires n'ont pas pu être chargés, recharge la page.</p>` : "");
      C.textContent = `(${items.length}${suffix})`;
      const rf = L.querySelector(".rform");
      if (rf) rf.addEventListener("submit", ev => { ev.preventDefault(); send(rf, rf.dataset.parent); });
    };
    async function send(f, parent) {
      const nIn = f.querySelector("input"), tIn = f.querySelector("textarea");
      const n = nIn.value.trim().slice(0, 30) || "anonyme", t = tIn.value.trim().slice(0, 600);   // pas de pseudo = anonyme
      if (!t) return;
      if (reserved(n)) { toast("ce pseudo est réservé à l'auteur du blog ✧ choisis-en un autre"); nIn.focus(); return; }
      const done = msg => { tIn.value = ""; if (parent) replyTo = null; draw(); toast(msg); };
      if (!CLOUD) { const l = localComs(key); l.push({ auteur: n, date: today(), texte: t, parent }); store.set(key, l); done(parent ? "réponse postée ♥" : "commentaire posté ♥"); return; }
      const btn = f.querySelector("button[type=submit]"), label = btn.textContent;
      btn.disabled = true; btn.textContent = "envoi…";
      try { remote.push(await CLOUD.add(page, n, t, parent)); done(parent ? "réponse postée ♥" : "commentaire posté ♥ tout le monde peut le voir"); return; }
      catch (err) { toast(/réserv/.test(err.msg || "") ? "ce pseudo est réservé à l'auteur du blog ✧ choisis-en un autre" : "⚠ le message n'a pas pu être envoyé, réessaie"); }
      btn.disabled = false; btn.textContent = label;
    }
    draw();
    if (CLOUD) (async () => { try { await migrateLocal(page, key); remote = await CLOUD.list(page); failed = false; } catch (e) { failed = true; } draw(); })();
    F.addEventListener("submit", e => { e.preventDefault(); send(F, null); });
    L.addEventListener("click", e => {
      const b = e.target.closest("[data-reply], [data-cancel]");
      if (!b) return;
      if (b.dataset.cancel !== undefined) { replyTo = null; draw(); return; }
      const top = b.closest(".thread").querySelector(".comment").dataset.k;   // on répond toujours dans le fil du commentaire principal
      replyTo = top; draw();
      const rf = L.querySelector(".rform"), ta = rf.querySelector("textarea");
      if (b.dataset.reply !== top) ta.value = "@" + b.dataset.who + " ";
      ta.focus();
    });
  }
  function comItem(c, isReply = false) {
    // c'est moi seulement si le message a été posté depuis l'admin (ou écrit dans data.js, qui passe aussi par l'admin)
    const mine = c.proprio || (c.k[0] === "s" && c.auteur === S.pseudo);
    const a = avatarFor(c.auteur, mine);
    return `<div class="comment${isReply ? " reply" : ""}" data-k="${esc(c.k)}"><div class="av" style="background:${a.bg}">${a.svg}</div><div>
        <div class="meta"><b>${esc(c.auteur)}</b>${mine ? ` <span class="me">★ auteur</span>` : ""} ·<span class="muted">${esc(dateShort(c.date))}</span></div>
        <p>${esc(c.texte)}</p>
        <button class="replybtn" type="button" data-reply="${esc(c.k)}" data-who="${esc(c.auteur)}">» répondre</button></div></div>`;
  }
  const replyForm = parent => `<form class="cform rform" data-parent="${esc(parent)}">
      <input maxlength="30" autocomplete="off" placeholder="ton pseudo (vide = anonyme)" aria-label="Ton pseudo, facultatif">
      <textarea maxlength="600" required placeholder="ta réponse…" aria-label="Ta réponse"></textarea>
      <span class="rbtns"><button class="btn" type="submit">Répondre</button><button class="btn light" type="button" data-cancel>annuler</button></span></form>`;
  const comForm = id => `<form class="cform" id="${id}">
      <label for="${id}-n">Ton pseudo <span class="muted">(facultatif)</span></label><input id="${id}-n" maxlength="30" autocomplete="off" placeholder="vide = anonyme">
      <label for="${id}-t">Ton message</label><textarea id="${id}-t" maxlength="600" required></textarea>
      <button class="btn" type="submit">Poster le commentaire</button>
      <small class="muted">${CLOUD ? "ton message sera visible par tout le monde ✧" : "pour l'instant, ton message reste enregistré sur ton appareil uniquement."}</small></form>`;
  const playerBox = sub => box("Musique de profil", `<div class="pad player" id="player">
        <button class="play" type="button" id="playbtn" aria-label="Lancer la musique">▶</button>
        <div class="track"><b>${esc(S.chanson.titre)}</b><span>${esc(S.chanson.artiste)}${sub}</span>
        <div class="eq" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div></div>
        ${DECO.musique ? `<img class="pstamp" src="${esc(DECO.musique)}" alt="" aria-hidden="true" width="99" height="56">` : ""}</div>`);
  const stamps = () => `<div class="stamps" aria-hidden="true">${DECO.stamps.map(s => `<img src="${esc(s)}" alt="" width="99" height="56">`).join("")}</div>`
    + (DECO.figurine ? `<img class="figurine" src="${esc(DECO.figurine)}" alt="" aria-hidden="true" loading="lazy">` : "");

  function profileColumn() {
    return `
      ${box(hdeco("Profil", DECO.titres.profil), `<div class="pcard">
        <div class="pic">${profilePic()}</div>
        <div class="pinfo">
          <h1 class="pname">${esc(S.pseudo)}</h1>
          <p class="quote">${esc(S.citation)}</p>
          <p class="loc">${esc(S.age)}<br>${esc(S.ville)}<br>${esc(S.pays)}</p>
          <p class="loc mood"><b>Humeur :</b> ${esc(S.humeur)}</p>
          <p class="loc muted">Dernière connexion :<br>${esc(dateShort(today()))}</p>
        </div>
      </div>`, "profil")}
      ${box(hdeco("Infos du blog", DECO.titres.infos), `<table class="info"><tbody>
        <tr><th>Auteur</th><td>${esc(S.pseudo)}</td></tr>
        ${S.depuis ? `<tr><th>Depuis</th><td>${esc(dateLong(S.depuis))}</td></tr>` : ""}
        <tr><th>Articles</th><td>${POSTS.length} article${POSTS.length > 1 ? "s" : ""}</td></tr>
        <tr><th>Visites</th><td><span class="counter" id="visits" aria-label="visites">${"------".split("").map(d => `<b>${d}</b>`).join("")}</span></td></tr>
      </tbody></table>`)}
      ${(S.interets || []).length ? box(hdeco(`Intérêts de ${esc(S.pseudo)}`, DECO.titres.interets), `<table class="info"><tbody>${S.interets.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join("")}</tbody></table>`) : ""}
      ${playerBox(S.chanson.fichier ? "" : " · chiptune maison")}
      ${stamps()}`;
  }

  /* ---------- ACCUEIL ---------- */
  function renderHome() {
    const latest = POSTS.slice(0, 5);
    const amis = S.amis || [], bientot = S.bientot || [];
    app.innerHTML = `
      <aside class="col-l">${profileColumn()}</aside>
      <main class="col-r">
        <section class="box"><div class="friend-banner">
          <img class="fb-side" src="${esc(DECO.banniere[0])}" alt="" aria-hidden="true">
          <span>Blog de ${esc(S.pseudo)}</span>
          <img class="fb-side" src="${esc(DECO.banniere[1])}" alt="" aria-hidden="true"></div>
          <div class="marquee" aria-hidden="true"><span>✧ bienvenue sur mon space !! ✧ ${POSTS[0] ? `nouvel article : « ${esc(POSTS[0].titre)} » ✧ ` : ""}n'oublie pas de signer le livre d'or</span></div></section>
        ${bientot.length ? box(`${hdeco("Bientôt sur le blog", DECO.titres.bientot)} <a href="blog.html">(voir tout)</a>`, `<ul class="rows">${bientot.map(b =>
          `<li><span class="d">${esc(dateShort(b.date))}</span><span class="t">${esc(b.titre)}</span><span class="c">${esc(catName(b.cat))}</span></li>`).join("")}</ul>`) : ""}
        ${box(`${hdeco("Derniers articles de " + esc(S.pseudo), DECO.titres.derniers)} <a href="blog.html">(voir tout)</a>`, `<div class="pad latest">
          ${latest.length ? latest.map(p => `<p><span class="t">${esc(p.titre)}</span> (<a href="article.html#${esc(p.slug)}">lire la suite</a>)</p>`).join("") : `<p class="muted">pas encore d'article.</p>`}
          <a class="all" href="blog.html">[Voir tous les articles]</a></div>`)}
        ${box(hdeco(`À propos de ${esc(S.pseudo)}`, DECO.titres.apropos),`<div class="pad blurb">
          <h4>À propos de moi :</h4><p>${esc(S.apropos)}</p>
          <h4>Qui j'aimerais rencontrer :</h4><p>${esc(S.rencontrer)}</p></div>`)}
        ${box(`Friend Space de ${esc(S.pseudo)}`, `<div class="pad">
          <p class="fcount">${esc(S.pseudo)} a <b>${amis.length}</b> ami·es.</p>
          <div class="friends">${amis.map(f => { const a = friendAv(f); return `<a class="friend" href="#" data-toast="le profil de ${esc(f.nom)} arrive bientôt ✧">
            <span>${esc(f.nom)}</span><div class="ph" style="background:${a.bg}">${a.svg}</div></a>`; }).join("")}</div></div>`, "", "amis")}
        <section class="box" id="livre-dor"><h2>Livre d'or <span class="h2sub" id="gbcount"></span></h2>
          <div id="gb"></div>${comForm("gbform")}</section>
      </main>`;
    mountComments({ list: "gb", count: "gbcount", page: "livre-dor", base: S.livreDor || [], form: "gbform", key: "sb-guestbook", newestFirst: true, suffix: " messages" });
    bindProfile();
    if (location.hash) { const t = document.getElementById(location.hash.slice(1)); if (t) t.scrollIntoView(); }
  }

  function bindProfile() {
    document.getElementById("playbtn").addEventListener("click", toggleMusic);
  }

  /* ---------- BLOG ---------- */
  const state = { q: "" };
  try { state.q = sessionStorage.getItem("sb-q") || ""; sessionStorage.removeItem("sb-q"); } catch (e) {}
  const monthKey = iso => String(iso).slice(0, 7);
  const monthLabel = k => { const [y, m] = parts(k); return `${MOIS[m - 1]} ${y}`; };

  function blogSide(active) {
    return `
      ${box("Profil", `<div class="pad mini"><div class="pic">${profilePic()}</div><div><b>${esc(S.pseudo)}</b>
        <span class="muted">${esc(S.humeur)}</span><br><a href="index.html">voir mon profil</a></div></div>`)}
      ${box("Catégories", `<ul class="side-list">
        <li><a href="blog.html"${active === "" ? ' class="on"' : ""}>Tous les articles</a><span>${POSTS.length}</span></li>
        ${CATS.map(c => `<li><a href="blog.html#cat-${esc(c.id)}"${active === "cat-" + c.id ? ' class="on"' : ""}>${esc(c.nom)}</a><span>${POSTS.filter(p => p.cat === c.id).length}</span></li>`).join("")}</ul>`)}
      ${playerBox("")}
      ${stamps()}`;
  }

  /* ---------- compteurs réels (visites, kudos) partagés sur Supabase ---------- */
  let COUNTS = null;
  const counts = (fresh) => (!fresh && COUNTS) || (COUNTS = CLOUD ? CLOUD.counters().catch(() => null) : Promise.resolve(null));
  const kudosText = n => n === 1 ? "1 personne a aimé" : `${n} personnes ont aimé`;
  function setVisits(n) {
    const el = document.getElementById("visits"); if (!el) return;
    const s = String((Number(S.compteurDepart) || 0) + n).padStart(6, "0");
    el.setAttribute("aria-label", `${Number(s)} visites`);
    el.innerHTML = [...s].map(d => `<b>${d}</b>`).join("");
  }
  function fillKudos() {
    counts().then(c => document.querySelectorAll("[data-kudos]").forEach(el => {
      el.textContent = c ? `♥ ${c["kudos-" + el.dataset.kudos] || 0} kudos` : "♥ kudos";
    }));
  }

  function renderBlog() {
    const h = decodeURIComponent(location.hash.slice(1));
    let list = POSTS, label = "";
    const cat = h.startsWith("cat-") && catName(h.slice(4));
    if (cat) list = list.filter(p => p.cat === h.slice(4));   // filtre par catégorie, sans bandeau
    if (state.q) {
      const q = fold(state.q);
      list = list.filter(p => fold(p.titre + " " + p.resume + " " + plain(p.contenu)).includes(q));
      label = `Recherche : « ${state.q} »`;
    }
    app.innerHTML = `
      <aside class="col-l">${blogSide(h)}</aside>
      <main class="col-r">
        <div class="bloghead"><h1>Blog de ${esc(S.pseudo)}</h1>
          ${label ? `<span class="filter">${esc(label)} · <a href="blog.html" id="clear">tout afficher</a></span>` : cat ? "" : `<span class="muted">${POSTS.length} articles</span>`}</div>
        ${list.length ? list.map(p => `
          <article class="box entry">
            <p class="date">${esc(dateLong(p.date) + timeTxt(p.heure))}</p>
            <div class="body">
              <h2><a href="article.html#${esc(p.slug)}">${esc(p.titre)}</a></h2>
              <p class="emeta">${p.humeur ? `<span><b>Humeur :</b> ${esc(p.humeur)}</span>` : ""}${catName(p.cat) ? `<span><b>Catégorie :</b> <a href="blog.html#cat-${esc(p.cat)}">${esc(catName(p.cat))}</a></span>` : ""}${p.musique ? `<span>♫ ${esc(p.musique)}</span>` : ""}</p>
              <p class="sum">${esc(p.resume)}</p>
              <div class="efoot"><a href="article.html#${esc(p.slug)}">» Lire la suite</a><a href="article.html#${esc(p.slug)}" class="ccnt" data-slug="${esc(p.slug)}">${comCount(p)} commentaire(s)</a><span data-kudos="${esc(p.slug)}">♥ kudos</span></div>
            </div>
          </article>`).join("") : `<section class="box"><p class="empty">aucun article ne correspond… essaie un autre mot ✧</p></section>`}
      </main>`;
    const c = document.getElementById("clear");
    if (c) c.addEventListener("click", () => { state.q = ""; document.getElementById("q").value = ""; if (!location.hash) renderBlog(); });
    document.getElementById("q").value = state.q;
    fillKudos();
    if (CLOUD) CLOUD.counts().then(n => document.querySelectorAll(".ccnt").forEach(a => {
      const p = POSTS.find(x => x.slug === a.dataset.slug);
      if (p) a.textContent = `${comCount(p) + (n[p.slug] || 0)} commentaire(s)`;
    })).catch(() => {});
    document.getElementById("playbtn").addEventListener("click", toggleMusic);
    syncPlayer();
    window.scrollTo(0, 0);
  }

  /* ---------- ARTICLE ---------- */
  function renderArticle() {
    const slug = decodeURIComponent(location.hash.slice(1));
    const i = POSTS.findIndex(p => p.slug === slug);
    const p = POSTS[i];
    if (!p) {
      app.innerHTML = `<aside class="col-l">${blogSide("")}</aside><main class="col-r">${box("Oups", `<p class="empty">cet article n'existe pas (ou plus). <a href="blog.html">retour au blog</a></p>`)}</main>`;
      document.getElementById("playbtn").addEventListener("click", toggleMusic);
      return;
    }
    document.title = `${p.titre} · ${S.pseudo}`;
    const newer = POSTS[i - 1], older = POSTS[i + 1];
    const liked = store.get("sb-kudos-" + p.slug, false);
    app.innerHTML = `
      <aside class="col-l">${blogSide("cat-" + p.cat)}</aside>
      <main class="col-r">
        <p class="viewmy"><a href="blog.html">« Retour au blog de ${esc(S.pseudo)}</a></p>
        <article class="box entry article">
          <p class="date">${esc(dateLong(p.date) + timeTxt(p.heure))}</p>
          <div class="body">
            <h1>${esc(p.titre)}</h1>
            <p class="emeta">${p.humeur ? `<span><b>Humeur actuelle :</b> ${esc(p.humeur)}</span>` : ""}${catName(p.cat) ? `<span><b>Catégorie :</b> <a href="blog.html#cat-${esc(p.cat)}">${esc(catName(p.cat))}</a></span>` : ""}${p.musique ? `<span><b>Musique du moment :</b> ♫ ${esc(p.musique)}</span>` : ""}</p>
            <div class="prose">${md(p.contenu)}</div>
            <div class="kudos"><button type="button" class="btn${liked ? " on" : ""}" id="kudos" aria-pressed="${liked}">♥ Kudos</button>
              <span id="kcount"></span></div>
          </div>
          <div class="pn">${newer ? `<a href="article.html#${esc(newer.slug)}">« ${esc(newer.titre)}</a>` : "<span></span>"}${older ? `<a href="article.html#${esc(older.slug)}">${esc(older.titre)} »</a>` : ""}</div>
        </article>
        <section class="box" id="coms"><h2>Commentaires <span class="h2sub" id="ccount"></span></h2>
          <div id="clist"></div>${comForm("cform")}</section>
      </main>`;
    mountComments({ list: "clist", count: "ccount", page: p.slug, base: p.commentaires || [], form: "cform", key: "sb-com-" + p.slug });
    const kKey = "kudos-" + p.slug, kc = document.getElementById("kcount"), kb = document.getElementById("kudos");
    counts().then(c => { if (c) kc.textContent = kudosText(c[kKey] || 0); });
    kb.addEventListener("click", async () => {
      if (!CLOUD) { toast("les kudos ne sont pas disponibles pour l'instant"); return; }
      const v = !store.get("sb-kudos-" + p.slug, false);
      kb.disabled = true;
      try {
        const n = await CLOUD.bump(kKey, v ? 1 : -1);
        store.set("sb-kudos-" + p.slug, v);
        kb.classList.toggle("on", v); kb.setAttribute("aria-pressed", v);
        kc.textContent = kudosText(n);
        COUNTS = null;
        if (v) toast("kudos envoyé ♥");
      } catch (err) { toast("⚠ le kudos n'a pas pu être envoyé, réessaie"); }
      kb.disabled = false;
    });
    document.getElementById("playbtn").addEventListener("click", toggleMusic);
    syncPlayer();
    window.scrollTo(0, 0);
  }

  /* ---------- musique chiptune (Web Audio) ---------- */
  const BARS = [
    { bass: -17, mel: [7, 10, 14, 10, 7, 10, 14, 19] },
    { bass: -21, mel: [3, 7, 10, 7, 3, 7, 10, 15] },
    { bass: -26, mel: [-2, 2, 5, 10, 5, 2, 5, 10] },
    { bass: -19, mel: [5, 9, 12, 9, 17, 12, 9, null] }
  ];
  let actx = null, timer = null, step = 0;
  const hz = n => 440 * 2 ** (n / 12);
  function note(n, type, dur, vol) {
    const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
    o.type = type; o.frequency.value = hz(n);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur);
    o.connect(g).connect(actx.destination); o.start(t); o.stop(t + dur + .03);
  }
  function tick() {
    const bar = BARS[Math.floor(step / 8) % 4], s = step % 8;
    if (s === 0) note(bar.bass, "triangle", 1.1, .22);
    if (bar.mel[s] != null) note(bar.mel[s], "square", .13, .05);
    step++;
  }
  /* mp3 choisi dans l'admin (site.chanson.fichier) : sinon, le chiptune maison */
  let audio = null;
  const playing = () => !!timer || (!!audio && !audio.paused);
  function syncPlayer() {
    const pl = document.getElementById("player"), b = document.getElementById("playbtn");
    if (!pl) return;
    const on = playing();
    pl.classList.toggle("playing", on);
    b.textContent = on ? "■" : "▶";
    b.setAttribute("aria-label", on ? "Arrêter la musique" : "Lancer la musique");
  }
  function toggleMusic() {
    if (S.chanson.fichier) {
      if (!audio) {
        audio = new Audio(S.chanson.fichier);
        audio.loop = true;
        ["play", "pause", "ended"].forEach(ev => audio.addEventListener(ev, syncPlayer));
        audio.addEventListener("error", () => { toast("impossible de lire la musique ☹"); syncPlayer(); });
      }
      if (audio.paused) audio.play().catch(e => { if (e.name !== "AbortError") toast("ton navigateur refuse la musique ☹"); });
      else audio.pause();
      return;
    }
    try {
      if (timer) { clearInterval(timer); timer = null; }
      else {
        actx = actx || new (window.AudioContext || window.webkitAudioContext)();
        actx.resume();
        step = 0; tick(); timer = setInterval(tick, 150);
      }
    } catch (e) { toast("ton navigateur refuse la musique ☹"); }
    syncPlayer();
  }

  /* ---------- paillettes au curseur (layout glitter) ---------- */
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  let lastSpark = 0;
  const SPARKS = ["✦", "✧", "★", "·"], SCOL = ["#ff4fd8", "#7ff6ff", "#fff200", "#7cff6b", "#ffffff"];
  addEventListener("pointermove", e => {
    if (calm.matches || !document.documentElement.classList.contains("glitter") || e.pointerType === "touch") return;
    const now = performance.now();
    if (now - lastSpark < 45) return;
    lastSpark = now;
    const s = document.createElement("span");
    s.className = "spark";
    s.textContent = SPARKS[Math.floor(Math.random() * SPARKS.length)];
    s.style.cssText = `left:${e.clientX + 6}px;top:${e.clientY + 4}px;color:${SCOL[Math.floor(Math.random() * SCOL.length)]}`;
    document.body.appendChild(s);
    setTimeout(() => s.remove(), 800);
  });

  /* ---------- clics partagés ---------- */
  document.addEventListener("click", e => {
    const t = e.target.closest("[data-toast]");
    if (t) { e.preventDefault(); toast(t.dataset.toast); }
  });

  /* ---------- démarrage : on charge data.js puis on dessine ---------- */
  function start(D) {
    S = D.site || {}; S.chanson = S.chanson || { titre: "", artiste: "" };
    CATS = D.categories || [];
    CLOUD = window.SB.cloud(S);
    POSTS = byNewest((D.posts || []).filter(p => p && p.slug)).map(x => x.p);
    if (PAGE === "home") document.title = `${S.titreSite || "mon★space"} · ${S.pseudo}`;
    // une visite = une session de navigation (pas chaque page vue), comptée sur Supabase
    let newVisit = false;
    try { if (!sessionStorage.getItem("sb-seen")) { sessionStorage.setItem("sb-seen", "1"); newVisit = true; } } catch (e) {}
    const visits = CLOUD && newVisit
      ? CLOUD.bump("visites", 1).catch(() => counts().then(c => c && c.visites))
      : counts().then(c => c && c.visites);
    shell();
    if (PAGE === "home") { renderHome(); visits.then(n => n != null && setVisits(n)); }
    if (PAGE === "blog") { renderBlog(); addEventListener("hashchange", renderBlog); }
    if (PAGE === "article") { renderArticle(); addEventListener("hashchange", renderArticle); }
  }
  window.SB.loadData(start, () => { app.innerHTML = `<p class="box pad">impossible de charger <code>js/data.js</code>. vérifie que le fichier existe et que son contenu est du JSON valide.</p>`; });
}
