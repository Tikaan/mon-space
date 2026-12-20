/* Interface admin du blog.
   Connexion = un token GitHub limité à ce dépôt. "Publier" réécrit js/data.js
   dans le dépôt via l'API GitHub ; GitHub Pages met le site à jour tout seul. */
{
  const SB = window.SB, { esc } = SB;
  const $ = s => document.querySelector(s);
  const app = $("#app"), bar = $("#pubbar"), toastEl = $("#toast");
  const DATA_PATH = "js/data.js", AUTH = "sb-admin-auth", DRAFT = "sb-admin-draft";
  // couleurs proposées dans l'éditeur d'article (+ un sélecteur pour n'importe quelle autre)
  const COULEURS = ["#ff4fd8", "#ff1f5a", "#ff8a1f", "#fff200", "#7cff6b", "#00c2e8", "#2b6bff", "#9d5cff", "#ffffff", "#9a9a9a", "#1a1030"];

  let D = null, sha = null, auth = null, dirty = false, tab = "profil", edit = -1;
  let status = "", lastCommit = "", draftFound = null, localData = null, armed = null, saveT;
  let modPass = "", coms = null, comsErr = "", replyId = null;     // modération des commentaires partagés
  const autoSlug = new Set();          // articles créés ici : l'adresse suit le titre
  const blobs = {};                    // images envoyées -> aperçu local immédiat
  const clone = o => JSON.parse(JSON.stringify(o));

  let toastT;
  function toast(m) { toastEl.textContent = m; toastEl.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove("show"), 3200); }

  /* ---------- stockage ---------- */
  const readJSON = (st, k) => { try { return JSON.parse(st.getItem(k) || "null"); } catch (e) { return null; } };
  const loadAuth = () => readJSON(sessionStorage, AUTH) || readJSON(localStorage, AUTH);
  function saveAuth(a, remember) {
    try { sessionStorage.removeItem(AUTH); localStorage.removeItem(AUTH); (remember ? localStorage : sessionStorage).setItem(AUTH, JSON.stringify(a)); } catch (e) {}
  }
  function clearAuth() { try { sessionStorage.removeItem(AUTH); localStorage.removeItem(AUTH); } catch (e) {} }
  const repoKey = () => auth ? `${auth.owner}/${auth.repo}` : "local";
  function saveDraft() {
    clearTimeout(saveT);
    saveT = setTimeout(() => { try { localStorage.setItem(DRAFT, JSON.stringify({ repo: repoKey(), ts: Date.now(), data: D })); } catch (e) {} }, 400);
  }
  function clearDraft() { clearTimeout(saveT); try { localStorage.removeItem(DRAFT); } catch (e) {} draftFound = null; }

  /* ---------- API GitHub ---------- */
  function b64FromBytes(bytes) { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); }
  const b64FromText = t => b64FromBytes(new TextEncoder().encode(t));
  const textFromB64 = b => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\s/g, "")), c => c.charCodeAt(0)));
  async function api(path, opt = {}) {
    const r = await fetch(`https://api.github.com/repos/${encodeURIComponent(auth.owner)}/${encodeURIComponent(auth.repo)}${path}`, {
      cache: "no-store", ...opt,
      headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${auth.token}`, "X-GitHub-Api-Version": "2022-11-28", ...(opt.body ? { "Content-Type": "application/json" } : {}) }
    });
    if (!r.ok) { const e = new Error("github"); e.status = r.status; try { e.msg = (await r.json()).message; } catch (x) {} throw e; }
    return r.status === 204 ? null : r.json();
  }
  const fpath = p => p.split("/").map(encodeURIComponent).join("/");
  async function getFile(p) {
    try { const j = await api(`/contents/${fpath(p)}?ref=${encodeURIComponent(auth.branch)}`); return { sha: j.sha, text: textFromB64(j.content || "") }; }
    catch (e) { if (e.status === 404) return null; throw e; }
  }
  const putFile = (p, b64, message, fileSha) => api(`/contents/${fpath(p)}`, {
    method: "PUT", body: JSON.stringify({ message, content: b64, branch: auth.branch, ...(fileSha ? { sha: fileSha } : {}) })
  });
  function errMsg(e) {
    if (e instanceof TypeError) return "impossible de joindre GitHub (connexion internet ?)";
    if (e.status === 401) return "GitHub ne reconnaît pas ce token : il a sûrement été mal copié, ou il a été supprimé / régénéré depuis. sur GitHub, clique « Regenerate token », copie le nouveau code avec le bouton 📋 et colle-le ici.";
    if (e.status === 403) return "ce token n'a pas le droit d'écrire ici (il faut « Contents : Read and write »)";
    if (e.status === 404) return e.msg && e.msg.includes("data.js") ? e.msg : "dépôt introuvable : vérifie le nom d'utilisateur, le dépôt, et que le token y a accès";
    if (e.status === 422) return "GitHub a refusé : " + (e.msg || "requête invalide") + " (la branche existe ?)";
    return `erreur GitHub ${e.status || ""} ${e.msg || e.message || ""}`.trim();
  }

  /* ---------- données ---------- */
  function normalize(d) {
    d.site = d.site || {};
    const s = d.site;
    ["interets", "amis", "bientot", "blinkies", "livreDor"].forEach(k => { if (!Array.isArray(s[k])) s[k] = []; });
    s.chanson = s.chanson || { titre: "", artiste: "" };
    if (!Array.isArray(d.categories)) d.categories = Object.entries(d.categories || {}).map(([id, nom]) => ({ id, nom }));
    if (!Array.isArray(d.posts)) d.posts = [];
    d.posts.forEach(p => { if (!Array.isArray(p.commentaires)) p.commentaires = []; });
    return d;
  }
  const getP = path => path.split(".").reduce((o, k) => o == null ? o : o[k], D);
  function setP(path, v) {
    const ks = path.split("."); let o = D;
    for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null) o[ks[i]] = /^\d+$/.test(ks[i + 1]) ? [] : {}; o = o[ks[i]]; }
    o[ks[ks.length - 1]] = v;
  }
  function markDirty() { dirty = true; if (status !== "conflict") status = ""; saveDraft(); renderBar(); }
  const catOpts = () => D.categories.map(c => [c.id, c.nom]);
  const randSeed = () => Math.floor(Math.random() * 100000);

  function validate() {
    const slugs = new Set();
    for (const p of D.posts) {
      if (!String(p.titre || "").trim()) return "un article n'a pas de titre";
      if (!/^[a-z0-9-]+$/.test(p.slug || "")) return `l'adresse « ${p.slug} » ne doit contenir que des minuscules sans accents, des chiffres et des tirets`;
      if (slugs.has(p.slug)) return `deux articles ont la même adresse « ${p.slug} »`;
      slugs.add(p.slug);
      if (!SB.okDate(p.date)) return `la date de « ${p.titre} » n'est pas valide`;
    }
    const ids = new Set();
    for (const c of D.categories) {
      if (!/^[a-z0-9-]+$/.test(c.id || "")) return `l'identifiant de catégorie « ${c.id} » ne doit contenir que des minuscules, chiffres et tirets`;
      if (ids.has(c.id)) return `deux catégories ont l'identifiant « ${c.id} »`;
      ids.add(c.id);
    }
    if (!String(D.site.pseudo || "").trim()) return "le pseudo ne peut pas être vide";
    return null;
  }

  /* ---------- publier / télécharger ---------- */
  async function publish(force) {
    const err = validate();
    if (err) { toast("⚠ " + err); return; }
    if (!auth) { download(); return; }
    status = "busy"; renderBar();
    try {
      if (force) { const f = await getFile(DATA_PATH); sha = f && f.sha; }
      const r = await putFile(DATA_PATH, b64FromText(SB.serialize(D)), `blog : mise à jour du ${SB.dateShort(SB.today())}`, sha);
      sha = r.content.sha; lastCommit = r.commit && r.commit.html_url || "";
      dirty = false; status = "ok"; clearDraft();
      toast("publié ✧ le site sera à jour dans 1 à 2 minutes");
    } catch (e) {
      status = (e.status === 409 || (e.status === 422 && /sha/i.test(e.msg || ""))) ? "conflict" : "";
      if (status !== "conflict") toast("⚠ " + errMsg(e));
    }
    renderBar();
  }
  function download() {
    const err = validate();
    if (err) { toast("⚠ " + err); return; }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([SB.serialize(D)], { type: "text/javascript" }));
    a.download = "data.js"; document.body.appendChild(a); a.click(); a.remove();
    toast("data.js téléchargé : remplace js/data.js dans le dépôt");
  }
  async function reloadRemote() {
    try { await loadRemote(); toast("rechargé depuis GitHub"); }
    catch (e) { toast("⚠ " + errMsg(e)); }
  }
  async function loadRemote() {
    const f = await getFile(DATA_PATH);
    if (!f) { const e = new Error("x"); e.status = 404; e.msg = "js/data.js introuvable dans le dépôt (branche " + auth.branch + ")"; throw e; }
    D = normalize(SB.parse(f.text)); sha = f.sha; dirty = false; status = ""; edit = -1;
    checkDraft(); render();
  }
  function checkDraft() {
    const d = readJSON(localStorage, DRAFT);
    draftFound = d && d.repo === repoKey() && JSON.stringify(d.data) !== JSON.stringify(D) ? d : null;
  }

  /* ---------- images ---------- */
  async function shrink(file, maxW) {
    if (file.type === "image/gif" || file.type === "image/svg+xml") return { blob: file, ext: file.type === "image/gif" ? "gif" : "svg" };
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, maxW / bmp.width), c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(bmp, 0, 0, c.width, c.height);
    // on ne garde le PNG que s'il a de la transparence : une capture d'écran opaque passe en JPEG (5 à 10 fois plus léger)
    let png = false;
    if (file.type === "image/png" || file.type === "image/webp") {
      const px = g.getImageData(0, 0, c.width, c.height).data;
      for (let i = 3; i < px.length; i += 4) if (px[i] < 255) { png = true; break; }
    }
    const blob = await new Promise(r => c.toBlob(r, png ? "image/png" : "image/jpeg", .85));
    return { blob, ext: png ? "png" : "jpg" };
  }
  function pickImage(maxW, done) {
    if (!auth) { toast("connecte-toi à GitHub pour envoyer des images (ou mets-les dans le dossier img/ du dépôt)"); return; }
    const inp = document.createElement("input");
    inp.type = "file"; inp.accept = "image/*";
    inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return;
      try {
        toast("envoi de l'image…");
        const { blob, ext } = await shrink(f, maxW);
        const name = `img/${SB.slugify(f.name.replace(/\.[^.]+$/, "")).slice(0, 30)}-${Date.now().toString(36)}.${ext}`;
        await putFile(name, b64FromBytes(new Uint8Array(await blob.arrayBuffer())), `image : ${name}`);
        blobs[name] = URL.createObjectURL(blob);
        done(name);
        toast("image envoyée ✧ pense à publier");
      } catch (e) { toast("⚠ " + errMsg(e)); }
    };
    inp.click();
  }
  /* ---------- vidéos (mp4 / webm / mov) ---------- */
  const VIDEO_MAX = 25 * 1024 * 1024;
  function pickVideo(done) {
    if (!auth) { toast("connecte-toi à GitHub pour envoyer une vidéo (ou mets-la dans le dossier video/ du dépôt)"); return; }
    const inp = document.createElement("input");
    inp.type = "file"; inp.accept = ".mp4,.webm,.mov,.m4v,video/mp4,video/webm,video/quicktime";
    inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return;
      const ext = (f.name.match(/\.(mp4|webm|mov|m4v)$/i) || [])[1];
      if (!ext) { toast("⚠ choisis une vidéo .mp4 (ou .webm / .mov)"); return; }
      if (f.size > VIDEO_MAX) { toast(`⚠ vidéo trop lourde (${(f.size / 1048576).toFixed(1)} Mo) : 25 Mo maximum. pour une vidéo plus longue, mets-la sur YouTube et utilise le bouton YouTube…`); return; }
      try {
        toast("envoi de la vidéo… (ça peut prendre un moment)");
        const name = `video/${SB.slugify(f.name.replace(/\.[^.]+$/, "")).slice(0, 30)}-${Date.now().toString(36)}.${ext.toLowerCase()}`;
        await putFile(name, b64FromBytes(new Uint8Array(await f.arrayBuffer())), `vidéo : ${name}`);
        blobs[name] = URL.createObjectURL(f);
        done(name);
        toast("vidéo envoyée ✧ pense à publier");
      } catch (e) { toast("⚠ " + errMsg(e)); }
    };
    inp.click();
  }
  /* ---------- musique (mp3) ---------- */
  const AUDIO_MAX = 15 * 1024 * 1024;
  function pickAudio(done) {
    if (!auth) { toast("connecte-toi à GitHub pour envoyer une musique (ou mets-la dans le dossier audio/ du dépôt)"); return; }
    const inp = document.createElement("input");
    inp.type = "file"; inp.accept = ".mp3,.m4a,.ogg,audio/mpeg,audio/mp4,audio/ogg";
    inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return;
      const ext = (f.name.match(/\.(mp3|m4a|ogg)$/i) || [])[1];
      if (!ext) { toast("⚠ choisis un fichier .mp3 (ou .m4a / .ogg)"); return; }
      if (f.size > AUDIO_MAX) { toast(`⚠ fichier trop lourd (${(f.size / 1048576).toFixed(1)} Mo) : 15 Mo maximum`); return; }
      try {
        toast("envoi de la musique… (ça peut prendre un moment)");
        const base = f.name.replace(/\.[^.]+$/, "");
        const name = `audio/${SB.slugify(base).slice(0, 30)}-${Date.now().toString(36)}.${ext.toLowerCase()}`;
        await putFile(name, b64FromBytes(new Uint8Array(await f.arrayBuffer())), `musique : ${name}`);
        blobs[name] = URL.createObjectURL(f);
        done(name, base);
        toast("musique envoyée ✧ pense à publier");
      } catch (e) { toast("⚠ " + errMsg(e)); }
    };
    inp.click();
  }
  function musicBox() {
    const c = D.site.chanson, f = c.fichier;
    return box("Musique de profil", `<p class="intro">la musique du petit lecteur sur la page d'accueil. envoie un mp3 (15 Mo max) ;
        sans fichier, c'est la mélodie chiptune maison qui joue.</p>
      <div class="form">${F("Titre affiché", "site.chanson.titre")}${F("Artiste affiché", "site.chanson.artiste")}</div>
      <div class="pad">${f ? `<p><b>fichier :</b> <code>${esc(f)}</code></p><audio controls preload="none" src="${esc(blobs[f] || f)}" style="width:100%;max-width:420px"></audio>`
        : `<p class="muted">aucun mp3 pour l'instant : chiptune maison ♪</p>`}
        <div class="actions" style="padding:6px 0 0"><button class="btn" type="button" data-a="mp3">${f ? "Changer de musique" : "Envoyer un mp3"}</button>${f ? `<button class="btn light" type="button" data-a="nomp3">Retirer (revenir au chiptune)</button>` : ""}</div></div>`);
  }

  const fixImgs = root => root.querySelectorAll("img, video").forEach(im => { const s = im.getAttribute("src"); if (blobs[s]) im.src = blobs[s]; });

  /* ---------- petits composants ---------- */
  const box = (title, inner, id = "") => `<section class="box"${id ? ` id="${id}"` : ""}><h2>${title}</h2>${inner}</section>`;
  function F(label, path, o = {}) {
    const v = getP(path), id = "f-" + path.replace(/\./g, "-"), t = o.type || "text";
    let input;
    if (t === "textarea") input = `<textarea id="${id}" data-p="${path}" rows="${o.rows || 3}">${esc(v ?? "")}</textarea>`;
    else if (t === "select") input = `<select id="${id}" data-p="${path}">${o.options.map(([val, lab]) => `<option value="${esc(val)}"${val === v ? " selected" : ""}>${esc(lab)}</option>`).join("")}</select>`;
    else input = `<input id="${id}" data-p="${path}" type="${t}" value="${esc(v ?? "")}"${o.num ? ' data-num="1"' : ""}${o.max ? ` maxlength="${o.max}"` : ""}>`;
    return `<div class="fld${o.wide ? " wide" : ""}"><label for="${id}">${label}</label>${input}${o.help ? `<small>${o.help}</small>` : ""}</div>`;
  }
  const LISTS = {};
  function listEd(path, cols, blank, addLabel = "+ Ajouter") {
    LISTS[path] = blank;
    const arr = getP(path) || [];
    const tpl = cols.map(c => c.w || "minmax(0, 1fr)").join(" ");
    const rows = arr.map((row, i) => `<div class="lrow" style="--cols:${tpl}">${cols.map(c => {
      const p = c.key == null ? `${path}.${i}` : `${path}.${i}.${c.key}`;
      const v = c.key == null ? row : row[c.key], lab = `${c.label || ""} ${i + 1}`;
      if (c.type === "avatar") {
        if (row.photo) return `<button type="button" class="av" data-l="fphoto" data-lp="${path}" data-i="${i}" title="changer la photo" aria-label="changer la photo ${i + 1}"><img src="${esc(blobs[row.photo] || row.photo)}" alt=""></button>`;
        const a = SB.sprite(row.seed); return `<button type="button" class="av" style="background:${a.bg}" data-l="reroll" data-lp="${path}" data-i="${i}" title="changer l'avatar" aria-label="changer l'avatar ${i + 1}">${a.svg}</button>`;
      }
      if (c.type === "photo") return `<span class="fph"><button type="button" class="btn light" data-l="fphoto" data-lp="${path}" data-i="${i}">${row.photo ? "Changer la photo" : "Mettre une photo"}</button>${row.photo
        ? `<button type="button" class="btn light" data-l="nofphoto" data-lp="${path}" data-i="${i}" title="revenir à l'avatar pixel">Retirer</button>` : ""}</span>`;
      if (c.type === "select") return `<select data-p="${p}" aria-label="${esc(lab)}">${c.options().map(([val, l]) => `<option value="${esc(val)}"${val === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
      if (c.type === "textarea") return `<textarea data-p="${p}" rows="2" aria-label="${esc(lab)}" placeholder="${esc(c.label)}">${esc(v ?? "")}</textarea>`;
      return `<input data-p="${p}" type="${c.type || "text"}" value="${esc(v ?? "")}" placeholder="${esc(c.label || "")}" aria-label="${esc(lab)}">`;
    }).join("")}<span class="lbtn">
        <button type="button" data-l="up" data-lp="${path}" data-i="${i}" aria-label="monter">↑</button>
        <button type="button" data-l="down" data-lp="${path}" data-i="${i}" aria-label="descendre">↓</button>
        <button type="button" data-l="del" data-lp="${path}" data-i="${i}" aria-label="supprimer">✕</button></span></div>`).join("");
    return `<div class="led">${rows || `<p class="muted" style="margin:0">vide pour l'instant.</p>`}<button type="button" class="btn" data-l="add" data-lp="${path}">${addLabel}</button></div>`;
  }

  /* ---------- barre de publication ---------- */
  function renderBar() {
    if (!D) { bar.hidden = true; return; }
    bar.hidden = false;
    const who = auth ? `connecté à <b>${esc(auth.owner)}/${esc(auth.repo)}</b> (${esc(auth.branch)})` : `<b>mode brouillon</b> (non connecté)`;
    let st;
    if (status === "busy") st = "publication en cours…";
    else if (status === "conflict") st = `<span class="warn">⚠ le blog a été modifié ailleurs depuis que tu l'as ouvert</span>`;
    else if (status === "ok" && !dirty) st = `✓ publié ! en ligne d'ici 1 à 2 min${lastCommit ? ` · <a href="${esc(lastCommit)}" target="_blank" rel="noopener">voir sur GitHub</a>` : ""}`;
    else st = dirty ? "<b>●</b> modifications non publiées" : "✓ rien à publier";
    const btns = status === "conflict"
      ? `<button class="btn big light" type="button" data-a="reload">Recharger (perdre mes modifs)</button><button class="btn big" type="button" data-a="force">Publier quand même</button>`
      : auth ? `<button class="btn big" type="button" data-a="publish"${!dirty || status === "busy" ? " disabled" : ""}>Publier sur le site</button>`
        : `<button class="btn big" type="button" data-a="download">Télécharger data.js</button>`;
    const draft = draftFound ? `<span class="warn">brouillon non publié retrouvé (${new Date(draftFound.ts).toLocaleString("fr-FR")})</span>
      <button class="btn light" type="button" data-a="restore">Restaurer</button><button class="btn light" type="button" data-a="dropdraft">Ignorer</button>` : "";
    bar.innerHTML = `<div class="in"><span class="st">${who} · ${st}</span>${draft}${btns}</div>`;
  }

  /* ---------- écrans ---------- */
  const TABS = [
    ["profil", "Profil"], ["articles", "Articles"], ["interets", "Intérêts"], ["categories", "Catégories"],
    ["amis", "Amis (top 8)"], ["bientot", "Bientôt"], ["livre", "Livre d'or"], ["coms", "Commentaires"], ["apparence", "Apparence"], ["compte", "Publier & compte"]
  ];
  function render() {
    if (!D) { renderLogin(); return; }
    renderBar();
    const counts = { articles: D.posts.length, amis: D.site.amis.length, categories: D.categories.length, livre: D.site.livreDor.length };
    app.innerHTML = `
      <aside class="col-l">${box("Modifier mon space", `<nav class="tabs" aria-label="Sections">${TABS.map(([k, l]) =>
        `<button type="button" data-tab="${k}"${tab === k ? ' class="on" aria-current="page"' : ""}>${l}${counts[k] != null ? `<small>${counts[k]}</small>` : ""}</button>`).join("")}</nav>`)}
      </aside>
      <main class="col-r">${section()}</main>`;
    if (tab === "articles" && edit >= 0) updPreview();
  }

  function section() {
    const s = D.site;
    if (tab === "profil") return box("Modifier mon profil", `
      <div class="photo"><div class="pic">${s.photo ? `<img src="${esc(blobs[s.photo] || s.photo)}" alt="photo de profil">` : SB.catSvg("avatar par défaut")}</div>
        <div class="fld"><span class="lbl">Photo de profil</span>
          <small>sans photo, c'est le chat pixel qui s'affiche. l'image est réduite automatiquement.</small>
          <div class="actions" style="padding:6px 0 0"><button class="btn" type="button" data-a="photo">Envoyer une photo</button>${s.photo ? `<button class="btn light" type="button" data-a="nophoto">Retirer</button>` : ""}</div></div></div>
      <div class="form">
        ${F("Pseudo", "site.pseudo", { max: 40 })}${F("Humeur", "site.humeur", { help: "ex : rêveuse ☾, nervous >.<" })}
        ${F("Citation sous la photo", "site.citation", { wide: true })}
        ${F("Âge", "site.age")}${F("Ville", "site.ville")}${F("Pays", "site.pays")}
        ${F("Blog créé le", "site.depuis", { type: "date" })}
        ${F("À propos de moi", "site.apropos", { type: "textarea", rows: 5, wide: true })}
        ${F("Qui j'aimerais rencontrer", "site.rencontrer", { type: "textarea", rows: 3, wide: true })}
      </div>`);
    if (tab === "articles") return edit >= 0 && D.posts[edit] ? postEditor() : postList();
    if (tab === "interets") return box("Mes intérêts", `<p class="intro">une ligne par rubrique (Musique, Films…), affichées dans le tableau « Intérêts ».</p>` +
      listEd("site.interets", [{ key: 0, label: "Rubrique", w: "10em" }, { key: 1, label: "Ce que tu aimes" }], () => ["", ""]));
    if (tab === "categories") return box("Catégories du blog", `<p class="intro">elles apparaissent dans le menu. l'identifiant sert dans l'adresse (minuscules, chiffres, tirets).</p>` +
      listEd("categories", [{ key: "nom", label: "Nom affiché" }, { key: "id", label: "Identifiant", w: "12em" }], () => ({ id: "categorie-" + (D.categories.length + 1), nom: "Nouvelle catégorie" })));
    if (tab === "amis") return box("Friend Space", `<p class="intro">mets une vraie photo de profil à chaque ami·e avec « Mettre une photo » (elle s'affiche en carré et elle est réduite toute seule). sans photo, c'est l'avatar pixel : clique dessus pour en tirer un autre au hasard. le top 8, c'est 8 ami·es, mais tu peux en mettre plus.</p>` +
      listEd("site.amis", [{ type: "avatar", w: "48px" }, { key: "nom", label: "Pseudo" }, { type: "photo", w: "15.5em" }], () => ({ nom: "nouvel·le ami·e", seed: randSeed() }), "+ Ajouter un·e ami·e"));
    if (tab === "bientot") return box("Bientôt sur le blog", `<p class="intro">les articles que tu prévois (comme les « Upcoming Shows » de MySpace).</p>` +
      listEd("site.bientot", [{ key: "date", type: "date", label: "Date", w: "11em" }, { key: "titre", label: "Titre prévu" }, { key: "cat", type: "select", options: catOpts, w: "10em" }],
        () => ({ date: SB.today(), titre: "", cat: (D.categories[0] || {}).id || "" })));
    if (tab === "livre") return box("Livre d'or", `<p class="intro">les messages « de base » toujours affichés sur l'accueil. ceux que les visiteurs écrivent sont partagés en ligne (onglet Commentaires pour les supprimer).</p>` +
      listEd("site.livreDor", [{ key: "auteur", label: "Auteur·e", w: "10em" }, { key: "date", type: "date", label: "Date", w: "11em" }, { key: "texte", label: "Message", type: "textarea" }],
        () => ({ auteur: "", date: SB.today(), texte: "" }), "+ Ajouter un message"));
    if (tab === "apparence") return box("Apparence", `<div class="form">
        ${F("Nom du site (logo)", "site.titreSite", { help: "le texte jusqu'à l'étoile ★ s'affiche en gras" })}
        ${F("Le compteur de visites commence à", "site.compteurDepart", { type: "number", num: true })}
      </div>`) + musicBox();
    if (tab === "compte") return accountView();
    if (tab === "coms") return comsView();
    return "";
  }

  function postList() {
    const list = SB.byNewest(D.posts);
    const cn = id => (D.categories.find(c => c.id === id) || {}).nom || "—";
    return box(`Mes articles <span class="h2sub">${D.posts.length}</span>`, `
      <div class="actions" style="padding-top:12px"><button class="btn big" type="button" data-a="new">+ Écrire un nouvel article</button></div>
      <ul class="plist">${list.map(({ p, i }) => `<li class="prow"><span class="info"><span class="t">${esc(p.titre || "(sans titre)")}</span><span class="m"><span class="d">${esc(SB.dateShort(p.date) + (SB.okTime(p.heure) ? " à " + p.heure.replace(":", "h") : ""))}</span> · <span class="c">${esc(cn(p.cat))}</span></span></span>
        <span class="b"><button class="btn" type="button" data-a="edit" data-i="${i}">Modifier</button><button class="btn light" type="button" data-a="delpost" data-i="${i}">Supprimer</button></span></li>`).join("")}</ul>`);
  }

  function postEditor() {
    const b = `posts.${edit}`;
    return `<p class="viewmy"><a href="#" data-a="back">« Retour à la liste des articles</a></p>` +
      box("Modifier l'article", `<div class="form">
        ${F("Titre", b + ".titre", { wide: true })}
        ${F("Adresse (slug)", b + ".slug", { help: "minuscules, chiffres et tirets : c'est la fin de l'adresse de l'article (article.html#…)" })}
        ${F("Date", b + ".date", { type: "date" })}
        ${F("Heure", b + ".heure", { type: "time", help: "sert à classer les articles postés le même jour" })}
        ${F("Catégorie", b + ".cat", { type: "select", options: [["", "(aucune)"], ...catOpts()] })}
        ${F("Humeur", b + ".humeur")}
        ${F("Musique du moment", b + ".musique", { wide: true })}
        ${F("Résumé (affiché dans la liste du blog)", b + ".resume", { type: "textarea", rows: 2, wide: true })}
      </div>
      <div class="mdbar" role="toolbar" aria-label="Mise en forme">
        <button type="button" data-md="bold" title="gras"><b>G</b></button><button type="button" data-md="italic" title="italique"><i>I</i></button>
        <button type="button" data-md="h">Titre</button><button type="button" data-md="ul">• Liste</button><button type="button" data-md="ol">1. Liste</button>
        <button type="button" data-md="quote">« Citation »</button><button type="button" data-md="link">Lien</button><button type="button" data-md="code">Code</button>
        <button type="button" data-md="hr">Séparateur</button><button type="button" data-md="img">Image…</button>
        <button type="button" data-md="video" title="envoyer une vidéo (25 Mo max)">Vidéo…</button><button type="button" data-md="yt" title="intégrer une vidéo YouTube">YouTube…</button>
      </div>
      <div class="mdbar stybar" role="toolbar" aria-label="Style du texte">
        <select data-sty="police" aria-label="Police d'écriture"><option value="">Police…</option>
          ${Object.entries(SB.POLICES).map(([k, [n, css]]) => `<option value="${k}" style="font-family:${esc(css)}">${esc(n)}</option>`).join("")}</select>
        <select data-sty="taille" aria-label="Taille du texte"><option value="">Taille…</option>
          ${Object.entries(SB.TAILLES).map(([k, [n]]) => `<option value="${k}">${esc(n)}</option>`).join("")}</select>
        <span class="swatches" aria-label="Couleur du texte"><span class="lbl">Couleur :</span>
          ${COULEURS.map(c => `<button type="button" class="sw" data-md="couleur" data-c="${c}" title="${c}" style="background:${c}"></button>`).join("")}
          <label class="sw pick" title="autre couleur…">+<input type="color" data-sty="couleur" value="#ff4fd8"></label></span>
      </div>
      <div class="editor">
        <div class="fld"><label for="editor">Texte de l'article</label><textarea id="editor" data-p="${b}.contenu">${esc(D.posts[edit].contenu || "")}</textarea></div>
        <div><p class="pvlabel">Aperçu</p><div class="pv"><div class="prose" id="preview"></div></div></div>
      </div>
      <details class="help"><summary>Aide pour la mise en forme</summary><div class="mdhelp">
        <code>**gras**</code><span>texte en gras</span><code>*italique*</code><span>texte en italique</span>
        <code>## Titre</code><span>un intertitre</span><code>- élément</code><span>liste à puces</span>
        <code>1. élément</code><span>liste numérotée</span><code>&gt; phrase</code><span>citation</span>
        <code>[texte](https://…)</code><span>lien</span><code>![description](img/photo.jpg)</code><span>image</span>
        <code>![description](video/clip.mp4)</code><span>vidéo envoyée (mp4, webm, mov)</span>
        <code>![description](https://youtu.be/…)</code><span>vidéo YouTube (lien youtube.com ou youtu.be)</span>
        <code>\`code\`</code><span>code dans le texte</span><code>---</code><span>ligne de séparation</span>
        <code>{police=comic}texte{/police}</code><span>police : ${Object.keys(SB.POLICES).join(", ")}</span>
        <code>{taille=grand}texte{/taille}</code><span>taille : ${Object.keys(SB.TAILLES).join(", ")}</span>
        <code>{couleur=#ff4fd8}texte{/couleur}</code><span>couleur (code #rrggbb)</span>
        <span>ligne vide</span><span>nouveau paragraphe</span></div></details>`) +
      box("Commentaires affichés sous l'article", listEd(`${b}.commentaires`,
        [{ key: "auteur", label: "Auteur·e", w: "10em" }, { key: "date", type: "date", label: "Date", w: "11em" }, { key: "texte", label: "Commentaire", type: "textarea" }],
        () => ({ auteur: "", date: SB.today(), texte: "" }), "+ Ajouter un commentaire")) +
      `<div class="actions" style="padding:0"><button class="btn light" type="button" data-a="delpost" data-i="${edit}">Supprimer cet article</button></div>`;
  }
  function updPreview() {
    const pv = $("#preview"); if (!pv || !D.posts[edit]) return;
    pv.innerHTML = SB.md(D.posts[edit].contenu) || `<p class="muted">l'aperçu apparaît ici.</p>`;
    fixImgs(pv);
  }

  /* ---------- commentaires partagés : réglages + modération ---------- */
  function comsView() {
    const C = SB.cloud(D.site);
    const cfg = box("Commentaires visibles par tout le monde", `
      <p class="intro">les commentaires et le livre d'or sont stockés sur <b>Supabase</b>. colle ici l'adresse du projet et sa clé publique
        (Supabase → Project Settings → API Keys → « Publishable key »). ces deux infos sont faites pour être publiques.
        ${C ? "<b>✓ configuré.</b> pense à publier si tu viens de les changer." : "tant que c'est vide, les commentaires restent sur l'appareil de chaque visiteur."}</p>
      <div class="form">${F("Adresse du projet (Project URL)", "site.supabaseUrl", { wide: true, help: "ex : https://abcdefghijkl.supabase.co" })}
        ${F("Clé publique (publishable ou anon)", "site.supabaseKey", { wide: true })}</div>`);
    if (!C) return cfg;
    return cfg + box("Modération", `
      <p class="intro">le <b>mot de passe de modération</b> sert à supprimer des commentaires et à y répondre avec ton pseudo et ta photo (personne d'autre ne peut utiliser ton pseudo). la toute première fois, choisis-en un (8 caractères minimum)
        et clique « Le choisir ». ensuite, tape-le ici chaque fois que tu veux supprimer ou répondre.</p>
      <div class="actions" style="padding-top:10px">
        <input id="modpass" type="password" autocomplete="off" placeholder="mot de passe de modération" style="max-width:300px" value="${esc(modPass)}" aria-label="Mot de passe de modération">
        <button class="btn light" type="button" data-a="setmod">Le choisir (1re fois)</button>
        <button class="btn" type="button" data-a="loadcoms">Afficher les commentaires</button>
      </div>
      <div id="comlist">${comsHtml()}</div>`);
  }
  function comsHtml() {
    if (comsErr) return `<p class="err">${esc(comsErr)}</p>`;
    if (!coms) return `<p class="note">clique sur « Afficher les commentaires » pour les voir.</p>`;
    if (!coms.length) return `<p class="note">aucun commentaire pour l'instant.</p>`;
    const label = pg => pg === "livre-dor" ? "Livre d'or" : ((D.posts.find(p => p.slug === pg) || {}).titre || pg);
    // à qui répond ce message ? "c12" = un commentaire en ligne, "s0" = un commentaire écrit dans data.js
    const parentOf = c => {
      if (!c.parent) return "";
      const n = +c.parent.slice(1);
      const p = c.parent[0] === "c" ? coms.find(x => x.id === n)
        : (c.page === "livre-dor" ? D.site.livreDor || [] : (D.posts.find(x => x.slug === c.page) || {}).commentaires || [])[n];
      return ` · <span class="rto">» réponse à ${p ? `<b>${esc(p.auteur)}</b>` : "un message supprimé"}</span>`;
    };
    return `<ul class="plist">${coms.map(c => `<li class="prow"><span class="info">
      <span><b>${esc(c.auteur)}</b>${c.proprio ? ` <span class="me">★ toi</span>` : ""} : ${esc(c.texte)}</span>
      <span class="m"><span class="d">${esc(SB.dateShort(c.date))}</span> · <span class="c">${esc(label(c.page))}</span>${parentOf(c)}</span></span>
      <span class="b"><button class="btn" type="button" data-a="replycom" data-id="${c.id}">Répondre</button><button class="btn light" type="button" data-a="delcom" data-id="${c.id}">Supprimer</button></span>
      ${replyId === c.id ? `<div class="areply">
        <textarea id="areply-t" maxlength="600" placeholder="ta réponse à ${esc(c.auteur)}… (elle sera signée ${esc(D.site.pseudo)} avec ta photo)" aria-label="Ta réponse"></textarea>
        <span class="b"><button class="btn" type="button" data-a="sendreply" data-id="${c.id}">Envoyer la réponse</button><button class="btn light" type="button" data-a="cancelreply">annuler</button></span></div>` : ""}</li>`).join("")}</ul>`;
  }
  const drawComs = () => { const el = $("#comlist"); if (el) el.innerHTML = comsHtml(); };
  async function comsAction(a, t) {
    const C = SB.cloud(D.site);
    if (!C) return;
    try {
      if (a === "loadcoms") { comsErr = ""; coms = await C.all(); drawComs(); }
      if (a === "setmod") {
        if (modPass.length < 8) { toast("choisis au moins 8 caractères"); return; }
        toast(await C.setPass(modPass) ? "mot de passe de modération enregistré ✧ garde-le bien" : "un mot de passe de modération existe déjà");
      }
      if (a === "replycom") { replyId = +t.dataset.id; drawComs(); const ta = $("#areply-t"); if (ta) ta.focus(); return; }
      if (a === "cancelreply") { replyId = null; drawComs(); return; }
      if (a === "sendreply") {
        const c = coms.find(x => x.id === +t.dataset.id), ta = $("#areply-t"), txt = ta ? ta.value.trim().slice(0, 600) : "";
        if (!c || !txt) { toast("écris d'abord ta réponse"); return; }
        if (!modPass) { toast("tape d'abord le mot de passe de modération"); return; }
        // un seul niveau de réponses : répondre à une réponse = répondre dans le même fil
        const parent = c.parent || "c" + c.id, pre = c.parent ? "@" + c.auteur + " " : "";
        t.disabled = true;
        const id = await C.ownerAdd(c.page, D.site.pseudo, (pre + txt).slice(0, 600), parent, modPass);
        t.disabled = false;
        if (!id) { toast("⚠ mot de passe de modération incorrect"); return; }
        replyId = null; coms = await C.all(); drawComs(); toast("réponse publiée avec ton pseudo et ta photo ♥");
      }
      if (a === "delcom") {
        t.dataset.orig = t.textContent;
        if (!confirmClick(t, "com" + t.dataset.id, "Vraiment ?")) return;
        if (!modPass) { toast("tape d'abord le mot de passe de modération"); return; }
        if (await C.del(+t.dataset.id, modPass)) { coms = coms.filter(c => c.id !== +t.dataset.id && c.parent !== "c" + t.dataset.id); drawComs(); toast("commentaire supprimé (avec ses réponses)"); }
        else toast("⚠ mot de passe de modération incorrect");
      }
    } catch (e) {
      comsErr = e instanceof TypeError ? "impossible de joindre Supabase (connexion internet ?)" : `Supabase a répondu une erreur ${e.status || ""} ${e.msg || ""} (la table est bien créée ? l'adresse et la clé sont justes ?)`;
      drawComs();
    }
  }

  function accountView() {
    return box("Publier", `
      <p class="intro">${auth ? `tes changements sont enregistrés dans <b>js/data.js</b> du dépôt <b>${esc(auth.owner)}/${esc(auth.repo)}</b>. GitHub Pages remet le site à jour tout seul (1 à 2 minutes).`
        : "tu n'es pas connecté : tes modifications restent dans ce navigateur. télécharge data.js et remplace le fichier js/data.js du dépôt, ou connecte-toi pour publier directement."}</p>
      <div class="actions" style="padding-top:12px">
        ${auth ? `<button class="btn big" type="button" data-a="publish"${dirty ? "" : " disabled"}>Publier sur le site</button><button class="btn light" type="button" data-a="reload">Recharger depuis GitHub</button>` : ""}
        <button class="btn light" type="button" data-a="download">Télécharger data.js</button>
        <button class="btn light" type="button" data-a="copy">Copier le code de data.js</button>
        <button class="btn light" type="button" data-a="import">Importer un data.js…</button>
      </div>`) +
      box("Compte", `<div class="actions" style="padding-top:12px">${auth ? `<button class="btn danger" type="button" data-a="logout">Se déconnecter</button>` : `<button class="btn" type="button" data-a="login">Se connecter à GitHub</button>`}</div>
      <p class="note">ne partage jamais ton token. sur un ordinateur partagé, décoche « rester connecté » et déconnecte-toi après.</p>`);
  }

  function renderLogin(error = "", busy = false) {
    bar.hidden = true;
    const g = guessRepo(), a = loadAuth() || {};
    app.innerHTML = `<main class="col-r" style="grid-column:1/-1;max-width:640px;margin:0 auto;width:100%">
      ${box("Connexion à mon space", `
        <p class="intro">le blog est rangé dans un dépôt GitHub. pour le modifier d'ici, connecte-toi avec un <b>token GitHub</b> : une sorte de mot de passe qui ne donne accès qu'à ce dépôt.</p>
        <form id="login" class="form">
          <div class="fld"><label for="l-owner">Nom d'utilisateur GitHub</label><input id="l-owner" required autocomplete="username" value="${esc(a.owner || g.owner)}"></div>
          <div class="fld"><label for="l-repo">Nom du dépôt</label><input id="l-repo" required value="${esc(a.repo || g.repo)}"></div>
          <div class="fld"><label for="l-branch">Branche</label><input id="l-branch" value="${esc(a.branch || "")}" placeholder="main"><small>laisse vide pour la branche principale</small></div>
          <div class="fld"><label for="l-token">Token</label><input id="l-token" type="password" required autocomplete="off" spellcheck="false" placeholder="github_pat_…"></div>
          <label class="check fld wide"><input type="checkbox" id="l-remember"> rester connecté sur cet appareil</label>
          <div class="fld wide"><button class="btn big" type="submit"${busy ? " disabled" : ""}>${busy ? "Connexion…" : "Se connecter"}</button></div>
        </form>
        <p class="err" id="lerr">${esc(error)}</p>
        <details class="help"><summary>Comment créer mon token (2 minutes)</summary>
          <ol class="steps">
            <li>connecte-toi sur GitHub puis ouvre <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">github.com/settings/personal-access-tokens/new</a></li>
            <li>donne-lui un nom (ex : « mon blog ») et une date d'expiration</li>
            <li><b>Repository access</b> : choisis « Only select repositories » puis le dépôt du blog</li>
            <li><b>Permissions</b> → Repository permissions → <b>Contents</b> : « Read and write »</li>
            <li>clique sur <b>Generate token</b>, copie le code qui commence par <code>github_pat_</code> et colle-le ici</li>
          </ol></details>`)}
      <p class="or">— ou —</p>
      ${box("Sans connexion", `<p class="intro">modifie le blog ici puis télécharge le fichier <b>data.js</b> pour le remplacer toi-même dans le dépôt.</p>
        <div class="actions" style="padding-top:12px"><button class="btn" type="button" data-a="offline"${localData ? "" : " disabled"}>Continuer en mode brouillon</button></div>`)}
      </main>`;
    $("#login").addEventListener("submit", async e => {
      e.preventDefault();
      // on enlève espaces, retours à la ligne et guillemets qui se glissent au copier-coller
      const token = $("#l-token").value.replace(/[\s"'`]+/g, "");
      const cand = { owner: $("#l-owner").value.trim(), repo: $("#l-repo").value.trim(), branch: $("#l-branch").value.trim(), token };
      const remember = $("#l-remember").checked;
      if (!/^(github_pat_|ghp_)[A-Za-z0-9_]{20,}$/.test(token)) {
        renderLogin("ce que tu as collé ne ressemble pas à un token GitHub : il doit commencer par github_pat_ et faire environ 90 caractères. sur GitHub, clique « Regenerate token » puis le bouton 📋 copier juste à côté du code.");
        return;
      }
      renderLogin("", true);
      try { await connect(cand, remember); }
      catch (err) { auth = null; renderLogin(errMsg(err)); }
    });
  }
  function guessRepo() {
    const h = location.hostname;
    if (!h.endsWith(".github.io")) return { owner: "", repo: "" };
    const seg = location.pathname.split("/").filter(Boolean)[0];
    return { owner: h.split(".")[0], repo: seg && !/\.html?$/.test(seg) ? seg : h };
  }
  async function connect(cand, remember) {
    auth = cand;
    const info = await api("");
    if (!auth.branch) auth.branch = info.default_branch || "main";
    await loadRemote();
    if (remember != null) saveAuth(auth, remember);
    toast("connecté ✧");
  }

  /* ---------- événements ---------- */
  document.addEventListener("input", e => {
    if (e.target.id === "modpass") { modPass = e.target.value; return; }
    const p = e.target.dataset && e.target.dataset.p;
    if (!p || !D) return;
    let v = e.target.value;
    if (e.target.dataset.num) v = v === "" ? 0 : Number(v);
    setP(p, v);
    const m = p.match(/^posts\.(\d+)\.(titre|slug|contenu)$/);
    if (m) {
      const post = D.posts[+m[1]];
      if (m[2] === "titre" && autoSlug.has(post)) { post.slug = uniqueSlug(SB.slugify(v), post); const sf = $(`#f-posts-${m[1]}-slug`); if (sf) sf.value = post.slug; }
      if (m[2] === "slug") autoSlug.delete(post);
      if (m[2] === "contenu") updPreview();
    }
    markDirty();
  });
  function uniqueSlug(base, self) { let s = base, n = 2; while (D.posts.some(p => p !== self && p.slug === s)) s = `${base}-${n++}`; return s; }

  function confirmClick(btn, key, label) {
    if (armed === key) { armed = null; return true; }
    armed = key; btn.classList.add("armed"); btn.textContent = label;
    setTimeout(() => { if (armed === key) { armed = null; btn.classList.remove("armed"); btn.textContent = btn.dataset.orig || "✕"; } }, 3000);
    return false;
  }

  document.addEventListener("click", async e => {
    const t = e.target.closest("[data-tab],[data-l],[data-a],[data-md]");
    if (!t || !D && !t.dataset.a) return;
    if (t.dataset.tab) { tab = t.dataset.tab; edit = -1; render(); window.scrollTo(0, 0); return; }

    if (t.dataset.l) {
      const lp = t.dataset.lp, arr = getP(lp), i = +t.dataset.i, k = t.dataset.l;
      if (k === "add") arr.push(LISTS[lp]());
      if (k === "up" && i > 0) [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]];
      if (k === "down" && i < arr.length - 1) [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]];
      if (k === "reroll") arr[i].seed = randSeed();
      if (k === "fphoto") { pickImage(400, path => { arr[i].photo = path; markDirty(); render(); }); return; }
      if (k === "nofphoto") { delete arr[i].photo; markDirty(); render(); return; }
      if (k === "del") {
        if (lp === "categories" && D.posts.some(p => p.cat === arr[i].id)) { toast("des articles utilisent cette catégorie : change-les d'abord"); return; }
        if (!confirmClick(t, lp + i, "Sûr ?")) return;
        arr.splice(i, 1);
      }
      if (k === "up" || k === "down" || k === "add" || k === "del" || k === "reroll") { markDirty(); render(); }
      return;
    }

    if (t.dataset.md) { mdAction(t.dataset.md, t.dataset.c); return; }

    const a = t.dataset.a;
    if (a === "publish") publish(false);
    if (a === "force") publish(true);
    if (a === "reload") reloadRemote();
    if (a === "download") download();
    if (a === "copy") {
      Promise.resolve().then(() => navigator.clipboard.writeText(SB.serialize(D))).then(() => toast("code copié ✧"), () => toast("copie refusée par le navigateur"));
    }
    if (a === "import") {
      const inp = document.createElement("input"); inp.type = "file"; inp.accept = ".js,.json,text/javascript,application/json";
      inp.onchange = async () => { try { D = normalize(SB.parse(await inp.files[0].text())); edit = -1; markDirty(); render(); toast("data.js importé ✧"); } catch (err) { toast("⚠ ce fichier n'est pas un data.js valide"); } };
      inp.click();
    }
    if (a === "restore" && draftFound) { D = normalize(draftFound.data); draftFound = null; edit = -1; markDirty(); render(); toast("brouillon restauré"); }
    if (a === "dropdraft") { clearDraft(); renderBar(); }
    if (a === "logout") { clearAuth(); auth = null; D = null; sha = null; dirty = false; status = ""; render(); toast("déconnecté"); }
    if (a === "login") { if (dirty && !confirmClick(t, "login", "Modifs non publiées : continuer ?")) return; D = null; render(); }
    if (a === "offline") { auth = null; D = normalize(clone(localData)); sha = null; dirty = false; checkDraft(); render(); }
    if (["loadcoms", "setmod", "delcom", "replycom", "cancelreply", "sendreply"].includes(a)) { comsAction(a, t); return; }
    if (a === "photo") pickImage(600, path => { D.site.photo = path; markDirty(); render(); });
    if (a === "nophoto") { D.site.photo = ""; markDirty(); render(); }
    if (a === "mp3") pickAudio((path, base) => {
      const c = D.site.chanson; c.fichier = path;
      // nouveau morceau : titre (et artiste si le fichier s'appelle « Artiste - Titre ») repris du nom, modifiables ensuite
      const m = base.match(/^(.+?)\s+-\s+(.+)$/);
      c.titre = (m ? m[2] : base).replace(/_/g, " ").trim();
      if (m) c.artiste = m[1].replace(/_/g, " ").trim();
      markDirty(); render();
    });
    if (a === "nomp3") { delete D.site.chanson.fichier; markDirty(); render(); }
    if (a === "new") {
      const p = { slug: "", titre: "nouvel article", date: SB.today(), heure: SB.nowTime(), cat: (D.categories[0] || {}).id || "", humeur: "", musique: "", resume: "", contenu: "", commentaires: [] };
      p.slug = uniqueSlug("nouvel-article", p);
      D.posts.push(p); autoSlug.add(p); edit = D.posts.length - 1; markDirty(); render();
      const f = $(`#f-posts-${edit}-titre`); if (f) { f.focus(); f.select(); }
    }
    if (a === "edit") { edit = +t.dataset.i; render(); window.scrollTo(0, 0); }
    if (a === "back") { e.preventDefault(); edit = -1; render(); }
    if (a === "delpost") {
      t.dataset.orig = t.textContent;
      if (!confirmClick(t, "post" + t.dataset.i, "Vraiment supprimer ?")) return;
      D.posts.splice(+t.dataset.i, 1); edit = -1; markDirty(); render(); toast("article supprimé (publie pour confirmer)");
    }
  });

  /* police / taille / couleur : entoure chaque ligne sélectionnée de {k=v}…{/k}
     (le début de ligne « ## », « - », « 1. », « > » reste devant, pour garder titres et listes) */
  function styAction(k, v) {
    const ta = $("#editor"); if (!ta || !v) return;
    let s = ta.selectionStart, en = ta.selectionEnd;
    const ph = { police: "texte dans une autre police", taille: "texte d'une autre taille", couleur: "texte en couleur" }[k];
    const sel = ta.value.slice(s, en);
    const out = (sel || ph).split("\n").map(l => {
      const m = l.match(/^(\s*(?:#{1,6}\s+|[-*]\s+|\d+[.)]\s+|>\s?)?)(.*)$/);
      return m[2].trim() ? `${m[1]}{${k}=${v}}${m[2]}{/${k}}` : l;
    }).join("\n");
    ta.focus();
    ta.setRangeText(out, s, en, "select");
    ta.dispatchEvent(new Event("input", { bubbles: true }));
  }
  document.addEventListener("change", e => {
    const k = e.target.dataset && e.target.dataset.sty; if (!k) return;
    styAction(k, e.target.value);
    if (e.target.tagName === "SELECT") e.target.value = "";
  });

  function mdAction(k, c) {
    if (k === "couleur") { styAction("couleur", c); return; }
    const ta = $("#editor"); if (!ta) return;
    const wrap = (b, a, ph) => { const s = ta.selectionStart, en = ta.selectionEnd; const sel = ta.value.slice(s, en) || ph; ta.setRangeText(b + sel + a, s, en, "end"); };
    const prefix = p => { const s = ta.selectionStart, ls = ta.value.lastIndexOf("\n", s - 1) + 1; ta.setRangeText(p, ls, ls, "end"); };
    const insert = txt => ta.setRangeText(txt, ta.selectionStart, ta.selectionEnd, "end");
    if (k === "img") { pickImage(1200, path => { ta.focus(); insert(`\n![description de l'image](${path})\n`); ta.dispatchEvent(new Event("input", { bubbles: true })); }); return; }
    if (k === "video") { pickVideo(path => { ta.focus(); insert(`\n![description de la vidéo](${path})\n`); ta.dispatchEvent(new Event("input", { bubbles: true })); }); return; }
    if (k === "yt") {
      const u = (prompt("colle le lien de la vidéo YouTube :") || "").trim(); if (!u) return;
      const id = SB.ytId(u);
      if (!id) { toast("⚠ ce n'est pas un lien YouTube (youtube.com/watch?v=… ou youtu.be/…)"); return; }
      ta.focus(); insert(`\n![vidéo YouTube](https://youtu.be/${id})\n`); ta.dispatchEvent(new Event("input", { bubbles: true })); return;
    }
    ({ bold: () => wrap("**", "**", "texte en gras"), italic: () => wrap("*", "*", "texte en italique"), h: () => prefix("## "), ul: () => prefix("- "), ol: () => prefix("1. "),
      quote: () => prefix("> "), link: () => wrap("[", "](https://)", "texte du lien"), code: () => wrap("`", "`", "code"), hr: () => insert("\n\n---\n\n") })[k]();
    ta.focus();
    ta.dispatchEvent(new Event("input", { bubbles: true }));
  }

  addEventListener("beforeunload", e => { if (dirty && auth) { e.preventDefault(); e.returnValue = ""; } });

  /* ---------- démarrage ---------- */
  SB.loadData(d => { localData = d; boot(); }, () => { localData = null; boot(); });
  async function boot() {
    const saved = loadAuth();
    if (saved && saved.token) {
      app.innerHTML = `<p class="box pad">connexion à GitHub…</p>`;
      try { await connect(saved, null); return; }
      catch (e) { auth = null; renderLogin(errMsg(e)); return; }
    }
    renderLogin();
  }
}
