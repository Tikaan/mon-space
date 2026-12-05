/* Moteur du blog : construit l'en-tête, les pages et les petits gadgets.
   Le contenu vient de js/data.js, que l'on modifie depuis admin.html. */
{
  const { esc, dateLong, dateShort, today, fold, md, plain, catSvg, sprite, seedOf, MOIS } = window.SB;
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
  const avatarFor = name => {
    if (name === S.pseudo) return { bg: "#1a2a7a", svg: catSvg(name) };
    const f = (S.amis || []).find(a => a.nom === name);
    return sprite(f ? f.seed : seedOf(name));
  };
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

  /* ---------- en-tête, menu, pied de page ---------- */
  const layoutName = () => document.documentElement.classList.contains("glitter") ? "glitter" : "classique";
  function shell() {
    const navs = [["index.html", "Accueil", "home"], ["blog.html", "Blog", "blog"],
      ...CATS.map(c => [`blog.html#cat-${c.id}`, c.nom]),
      ["blog.html#archives", "Archives"], ["index.html#amis", "Amis"], ["index.html#livre-dor", "Livre d'or"]];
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
        ${navs.map(([h, t, p]) => `<a href="${h}"${p === PAGE ? ' class="on" aria-current="page"' : ""}>${esc(t)}</a>`).join("")}
        <a href="#" class="lay" data-layout>★ Layout : <span class="lname">${layoutName()}</span></a>
      </div></nav>`;
    document.getElementById("foot").innerHTML = `
      <p><a href="index.html">Accueil</a> | <a href="blog.html">Blog</a> | <a href="blog.html#archives">Archives</a> | <a href="#" data-layout>Changer de layout</a> </p>
      <p>© ${new Date().getFullYear()} ${esc(S.pseudo)} · fait à la main en Verdana, Arial &amp; Tahoma</p>
      <div class="badges" aria-hidden="true">
        <span class="badge88 b2">best viewed<br>1024×768</span>
        <span class="badge88 b0">made with<br>♥ &amp; css</span>
        <span class="badge88 b1">verdana<br>forever</span>
      </div>`;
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

  function setLayout(name, quiet) {
    const h = document.documentElement;
    h.classList.remove("glitter", "classic");
    h.classList.add(name);
    if (!quiet) { try { localStorage.setItem("sb-layout", name); } catch (e) {} }
    document.querySelectorAll(".lname").forEach(n => n.textContent = layoutName());
    if (!quiet) toast(name === "glitter" ? "layout glitter activé ✧ ✦ ★" : "layout classique activé (très 2006)");
  }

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
    for (const c of loc) { try { await CLOUD.add(page, String(c.auteur).slice(0, 30), String(c.texte).slice(0, 600)); } catch (e) { rest.push(c); } }
    store.set(key, rest);
  }
  function mountComments({ list, count, page, base, form, key, newestFirst, suffix = "" }) {
    const L = document.getElementById(list), C = document.getElementById(count), F = document.getElementById(form);
    const nameIn = document.getElementById(form + "-n"), textIn = document.getElementById(form + "-t");
    let remote = [], failed = false;
    const draw = () => {
      const all = [...base, ...remote, ...(CLOUD ? [] : localComs(key))]
        .sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.ts || "").localeCompare(String(b.ts || "")));
      if (newestFirst) all.reverse();
      L.innerHTML = comList(all) + (failed ? `<p class="empty">⚠ les commentaires n'ont pas pu être chargés, recharge la page.</p>` : "");
      C.textContent = `(${all.length}${suffix})`;
    };
    draw();
    if (CLOUD) (async () => { try { await migrateLocal(page, key); remote = await CLOUD.list(page); failed = false; } catch (e) { failed = true; } draw(); })();
    nameIn.value = store.get("sb-pseudo", "");
    F.addEventListener("submit", async e => {
      e.preventDefault();
      const n = nameIn.value.trim().slice(0, 30), t = textIn.value.trim().slice(0, 600);
      if (!n || !t) return;
      store.set("sb-pseudo", n);
      if (!CLOUD) { const l = localComs(key); l.push({ auteur: n, date: today(), texte: t }); store.set(key, l); textIn.value = ""; draw(); toast("commentaire posté ♥"); return; }
      const btn = F.querySelector("button");
      btn.disabled = true; btn.textContent = "envoi…";
      try { remote.push(await CLOUD.add(page, n, t)); textIn.value = ""; draw(); toast("commentaire posté ♥ tout le monde peut le voir"); }
      catch (err) { toast("⚠ le commentaire n'a pas pu être envoyé, réessaie"); }
      btn.disabled = false; btn.textContent = "Poster le commentaire";
    });
  }
  function comList(list) {
    if (!list.length) return `<p class="empty">pas encore de commentaire… sois le·la premier·e ✧</p>`;
    return list.map(c => {
      const a = avatarFor(c.auteur);
      return `<div class="comment"><div class="av" style="background:${a.bg}">${a.svg}</div><div>
        <div class="meta"><b>${esc(c.auteur)}</b> · <span class="muted">${esc(dateShort(c.date))}</span></div>
        <p>${esc(c.texte)}</p></div></div>`;
    }).join("");
  }
  const comForm = id => `<form class="cform" id="${id}">
      <label for="${id}-n">Ton pseudo</label><input id="${id}-n" maxlength="30" required autocomplete="nickname">
      <label for="${id}-t">Ton message</label><textarea id="${id}-t" maxlength="600" required></textarea>
      <button class="btn" type="submit">Poster le commentaire</button>
      <small class="muted">${CLOUD ? "ton message sera visible par tout le monde ✧" : "pour l'instant, ton message reste enregistré sur ton appareil uniquement."}</small></form>`;
  const playerBox = sub => box("Musique de profil", `<div class="pad player" id="player">
        <button class="play" type="button" id="playbtn" aria-label="Lancer la musique">▶</button>
        <div class="track"><b>${esc(S.chanson.titre)}</b><span>${esc(S.chanson.artiste)}${sub}</span>
        <div class="eq" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div></div></div>`);
  const blinkies = n => `<div class="blinkies" aria-label="blinkies">${(S.blinkies || []).slice(0, n).map((b, i) => `<span class="blinkie b${i % 6}">${esc(b)}</span>`).join("")}</div>`;

  function profileColumn() {
    const visits = store.get("sb-visits", 0);
    const count = String((Number(S.compteurDepart) || 0) + visits).padStart(6, "0");
    const fav = store.get("sb-fav", false);
    const acts = [
      ["friend", "Ajouter aux amis", "+", "#2fa52f"], ["fav", fav ? "Retirer des favoris" : "Ajouter aux favoris", "★", "#e6a100"],
      ["msg", "Envoyer un message", "✉", "#3a6fd8"], ["share", "Transférer à un ami", "➜", "#00a0c8"],
      ["im", "Message instantané", "☺", "#9d5cff"], ["block", "Bloquer", "⊘", "#d83a3a"]
    ];
    return `
      <h1 class="pname">${esc(S.pseudo)}</h1>
      <div class="pcard">
        <div class="pic">${profilePic()}</div>
        <div class="pinfo">
          <p class="quote">${esc(S.citation)}</p>
          <p class="online"><i></i> EN LIGNE !</p>
          <p class="loc">${esc(S.age)}<br>${esc(S.ville)}<br>${esc(S.pays)}</p>
          <p class="loc muted">Dernière connexion :<br>${esc(dateShort(today()))}</p>
        </div>
      </div>
      <p class="mood"><b>Humeur :</b> ${esc(S.humeur)}</p>
      <p class="viewmy">Voir mon : <a href="blog.html">Blog</a> | <a href="blog.html#archives">Archives</a> | <a href="#" data-layout>Layout</a></p>
      ${box(`Contacter ${esc(S.pseudo)}`, `<div class="pad contact">${acts.map(([k, t, i, c]) =>
        `<button type="button" data-act="${k}"><span class="ico" style="background:${c}">${i}</span>${t}</button>`).join("")}</div>`)}
      ${S.url ? box("Adresse de mon space", `<div class="pad urlbox"><b>${esc(S.url)}</b></div>`) : ""}
      ${box("Infos du blog", `<table class="info"><tbody>
        <tr><th>Auteur·e</th><td>${esc(S.pseudo)}</td></tr>
        ${S.depuis ? `<tr><th>Depuis</th><td>${esc(dateLong(S.depuis))}</td></tr>` : ""}
        <tr><th>Articles</th><td>${POSTS.length} article${POSTS.length > 1 ? "s" : ""}</td></tr>
        <tr><th>Visites</th><td><span class="counter" aria-label="${Number(count)} visites">${[...count].map(d => `<b>${d}</b>`).join("")}</span></td></tr>
      </tbody></table>`)}
      ${(S.interets || []).length ? box(`Intérêts de ${esc(S.pseudo)}`, `<table class="info"><tbody>${S.interets.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join("")}</tbody></table>`) : ""}
      ${playerBox(S.chanson.fichier ? "" : " · chiptune maison")}
      ${blinkies(12)}`;
  }

  /* ---------- ACCUEIL ---------- */
  function renderHome() {
    const latest = POSTS.slice(0, 5);
    const amis = S.amis || [], bientot = S.bientot || [];
    app.innerHTML = `
      <aside class="col-l">${profileColumn()}</aside>
      <main class="col-r">
        <section class="box"><div class="friend-banner">${esc(S.pseudo)} est ton ami·e</div>
          <div class="marquee" aria-hidden="true"><span>✧ bienvenue sur mon space !! ✧ ${POSTS[0] ? `nouvel article : « ${esc(POSTS[0].titre)} » ✧ ` : ""}n'oublie pas de signer le livre d'or ✧ change de layout en haut à droite ✧</span></div></section>
        ${bientot.length ? box(`Bientôt sur le blog <a href="blog.html">(voir tout)</a>`, `<ul class="rows">${bientot.map(b =>
          `<li><span class="d">${esc(dateShort(b.date))}</span><span class="t">${esc(b.titre)}</span><span class="c">${esc(catName(b.cat))}</span></li>`).join("")}</ul>`) : ""}
        ${box(`Derniers articles de ${esc(S.pseudo)} <a href="blog.html">[S'abonner à ce blog]</a>`, `<div class="pad latest">
          ${latest.length ? latest.map(p => `<p><span class="t">${esc(p.titre)}</span> (<a href="article.html#${esc(p.slug)}">lire la suite</a>)</p>`).join("") : `<p class="muted">pas encore d'article.</p>`}
          <a class="all" href="blog.html">[Voir tous les articles]</a></div>`)}
        ${box(`Blurbs de ${esc(S.pseudo)}`, `<div class="pad blurb">
          <h4>À propos de moi :</h4><p>${esc(S.apropos)}</p>
          <h4>Qui j'aimerais rencontrer :</h4><p>${esc(S.rencontrer)}</p></div>`)}
        ${box(`Friend Space de ${esc(S.pseudo)}`, `<div class="pad">
          <p class="fcount">${esc(S.pseudo)} a <b>${amis.length}</b> ami·es.</p>
          <div class="friends">${amis.map(f => { const a = sprite(f.seed); return `<a class="friend" href="#" data-toast="le profil de ${esc(f.nom)} arrive bientôt ✧">
            <span>${esc(f.nom)}</span><div class="ph" style="background:${a.bg}">${a.svg}</div></a>`; }).join("")}</div></div>`, "", "amis")}
        <section class="box" id="livre-dor"><h2>Livre d'or <span class="h2sub" id="gbcount"></span></h2>
          <div id="gb"></div>${comForm("gbform")}</section>
      </main>`;
    mountComments({ list: "gb", count: "gbcount", page: "livre-dor", base: S.livreDor || [], form: "gbform", key: "sb-guestbook", newestFirst: true, suffix: " messages" });
    bindProfile();
    if (location.hash) { const t = document.getElementById(location.hash.slice(1)); if (t) t.scrollIntoView(); }
  }

  function bindProfile() {
    document.querySelectorAll("[data-act]").forEach(b => b.addEventListener("click", () => {
      const k = b.dataset.act;
      if (k === "friend") toast(`demande d'ami envoyée à ${S.pseudo} ♥`);
      if (k === "fav") {
        const v = !store.get("sb-fav", false); store.set("sb-fav", v);
        b.lastChild.textContent = v ? "Retirer des favoris" : "Ajouter aux favoris";
        toast(v ? "ajouté aux favoris ★" : "retiré des favoris");
      }
      if (k === "msg") {
        const f = document.getElementById("gbform-n");
        if (f) { f.scrollIntoView({ block: "center" }); f.focus(); }
      }
      if (k === "share") {
        const url = location.href.split("#")[0];
        Promise.resolve().then(() => navigator.clipboard.writeText(url))
          .then(() => toast("lien copié, envoie-le à tes ami·es ✧"), () => toast("adresse : " + url));
      }
      if (k === "im") toast(`${S.pseudo} est occupé·e à refaire son layout…`);
      if (k === "block") toast("impossible de bloquer quelqu'un d'aussi cool ✧");
    }));
    document.getElementById("playbtn").addEventListener("click", toggleMusic);
  }

  /* ---------- BLOG ---------- */
  const state = { q: "" };
  try { state.q = sessionStorage.getItem("sb-q") || ""; sessionStorage.removeItem("sb-q"); } catch (e) {}
  const monthKey = iso => String(iso).slice(0, 7);
  const monthLabel = k => { const [y, m] = parts(k); return `${MOIS[m - 1]} ${y}`; };

  function blogSide(active) {
    const months = [...new Set(POSTS.map(p => monthKey(p.date)))];
    return `
      ${box("Profil", `<div class="pad mini"><div class="pic">${profilePic()}</div><div><b>${esc(S.pseudo)}</b>
        <span class="muted">${esc(S.humeur)}</span><br><a href="index.html">voir mon profil</a></div></div>`)}
      ${box("Catégories", `<ul class="side-list">
        <li><a href="blog.html"${active === "" ? ' class="on"' : ""}>Tous les articles</a><span>${POSTS.length}</span></li>
        ${CATS.map(c => `<li><a href="blog.html#cat-${esc(c.id)}"${active === "cat-" + c.id ? ' class="on"' : ""}>${esc(c.nom)}</a><span>${POSTS.filter(p => p.cat === c.id).length}</span></li>`).join("")}</ul>`)}
      ${box("Archives", `<ul class="side-list">${months.map(k =>
        `<li><a href="blog.html#m-${k}"${active === "m-" + k ? ' class="on"' : ""}>${monthLabel(k)}</a><span>${POSTS.filter(p => monthKey(p.date) === k).length}</span></li>`).join("")}</ul>`, "", "archives")}
      ${playerBox("")}
      ${blinkies(4)}`;
  }

  function kudosCount(slug) { return 4 + [...slug].reduce((n, c) => n + c.charCodeAt(0), 0) % 23 + (store.get("sb-kudos-" + slug, false) ? 1 : 0); }

  function renderBlog() {
    const h = decodeURIComponent(location.hash.slice(1));
    let list = POSTS, label = "";
    if (h.startsWith("cat-") && catName(h.slice(4))) { list = list.filter(p => p.cat === h.slice(4)); label = `Catégorie : ${catName(h.slice(4))}`; }
    if (h.startsWith("m-")) { list = list.filter(p => monthKey(p.date) === h.slice(2)); label = `Archives : ${monthLabel(h.slice(2))}`; }
    if (state.q) {
      const q = fold(state.q);
      list = list.filter(p => fold(p.titre + " " + p.resume + " " + plain(p.contenu)).includes(q));
      label = (label ? label + " · " : "") + `Recherche : « ${state.q} »`;
    }
    app.innerHTML = `
      <aside class="col-l">${blogSide(h === "archives" ? "" : h)}</aside>
      <main class="col-r">
        <div class="bloghead"><h1>Blog de ${esc(S.pseudo)}</h1>
          ${label ? `<span class="filter">${esc(label)} · <a href="blog.html" id="clear">tout afficher</a></span>` : `<span class="muted">${POSTS.length} articles</span>`}</div>
        ${list.length ? list.map(p => `
          <article class="box entry">
            <p class="date">${esc(dateLong(p.date))}</p>
            <div class="body">
              <h2><a href="article.html#${esc(p.slug)}">${esc(p.titre)}</a></h2>
              <p class="emeta">${p.humeur ? `<span><b>Humeur :</b> ${esc(p.humeur)}</span>` : ""}${catName(p.cat) ? `<span><b>Catégorie :</b> <a href="blog.html#cat-${esc(p.cat)}">${esc(catName(p.cat))}</a></span>` : ""}${p.musique ? `<span>♫ ${esc(p.musique)}</span>` : ""}</p>
              <p class="sum">${esc(p.resume)}</p>
              <div class="efoot"><a href="article.html#${esc(p.slug)}">» Lire la suite</a><a href="article.html#${esc(p.slug)}" class="ccnt" data-slug="${esc(p.slug)}">${comCount(p)} commentaire(s)</a><span>♥ ${kudosCount(p.slug)} kudos</span></div>
            </div>
          </article>`).join("") : `<section class="box"><p class="empty">aucun article ne correspond… essaie un autre mot ✧</p></section>`}
      </main>`;
    const c = document.getElementById("clear");
    if (c) c.addEventListener("click", () => { state.q = ""; document.getElementById("q").value = ""; if (!location.hash) renderBlog(); });
    document.getElementById("q").value = state.q;
    if (CLOUD) CLOUD.counts().then(n => document.querySelectorAll(".ccnt").forEach(a => {
      const p = POSTS.find(x => x.slug === a.dataset.slug);
      if (p) a.textContent = `${comCount(p) + (n[p.slug] || 0)} commentaire(s)`;
    })).catch(() => {});
    document.getElementById("playbtn").addEventListener("click", toggleMusic);
    syncPlayer();
    if (h === "archives") document.getElementById("archives").scrollIntoView();
    else window.scrollTo(0, 0);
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
          <p class="date">${esc(dateLong(p.date))}</p>
          <div class="body">
            <h1>${esc(p.titre)}</h1>
            <p class="emeta">${p.humeur ? `<span><b>Humeur actuelle :</b> ${esc(p.humeur)}</span>` : ""}${catName(p.cat) ? `<span><b>Catégorie :</b> <a href="blog.html#cat-${esc(p.cat)}">${esc(catName(p.cat))}</a></span>` : ""}${p.musique ? `<span><b>Musique du moment :</b> ♫ ${esc(p.musique)}</span>` : ""}</p>
            <div class="prose">${md(p.contenu)}</div>
            <div class="kudos"><button type="button" class="btn${liked ? " on" : ""}" id="kudos" aria-pressed="${liked}">♥ Kudos</button>
              <span id="kcount">${kudosCount(p.slug)} personnes ont aimé</span></div>
          </div>
          <div class="pn">${newer ? `<a href="article.html#${esc(newer.slug)}">« ${esc(newer.titre)}</a>` : "<span></span>"}${older ? `<a href="article.html#${esc(older.slug)}">${esc(older.titre)} »</a>` : ""}</div>
        </article>
        <section class="box" id="coms"><h2>Commentaires <span class="h2sub" id="ccount"></span></h2>
          <div id="clist"></div>${comForm("cform")}</section>
      </main>`;
    mountComments({ list: "clist", count: "ccount", page: p.slug, base: p.commentaires || [], form: "cform", key: "sb-com-" + p.slug });
    document.getElementById("kudos").addEventListener("click", e => {
      const v = !store.get("sb-kudos-" + p.slug, false);
      store.set("sb-kudos-" + p.slug, v);
      e.currentTarget.classList.toggle("on", v);
      e.currentTarget.setAttribute("aria-pressed", v);
      document.getElementById("kcount").textContent = `${kudosCount(p.slug)} personnes ont aimé`;
      if (v) toast("kudos envoyé ♥");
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
    const lay = e.target.closest("[data-layout]");
    if (lay) { e.preventDefault(); setLayout(layoutName() === "glitter" ? "classic" : "glitter"); return; }
    const t = e.target.closest("[data-toast]");
    if (t) { e.preventDefault(); toast(t.dataset.toast); }
  });

  /* ---------- démarrage : on charge data.js puis on dessine ---------- */
  function start(D) {
    S = D.site || {}; S.chanson = S.chanson || { titre: "", artiste: "" };
    CATS = D.categories || [];
    CLOUD = window.SB.cloud(S);
    POSTS = [...(D.posts || [])].filter(p => p && p.slug).sort((a, b) => String(b.date).localeCompare(a.date));
    let saved = null; try { saved = localStorage.getItem("sb-layout"); } catch (e) {}
    if (!saved && (S.layoutDefaut === "classic" || S.layoutDefaut === "glitter")) setLayout(S.layoutDefaut, true);
    if (PAGE === "home") document.title = `${S.titreSite || "mon★space"} · ${S.pseudo}`;
    try { if (!sessionStorage.getItem("sb-seen")) { sessionStorage.setItem("sb-seen", "1"); store.set("sb-visits", store.get("sb-visits", 0) + 1); } } catch (e) {}
    shell();
    if (PAGE === "home") renderHome();
    if (PAGE === "blog") { renderBlog(); addEventListener("hashchange", renderBlog); }
    if (PAGE === "article") { renderArticle(); addEventListener("hashchange", renderArticle); }
  }
  window.SB.loadData(start, () => { app.innerHTML = `<p class="box pad">impossible de charger <code>js/data.js</code>. vérifie que le fichier existe et que son contenu est du JSON valide.</p>`; });
}
