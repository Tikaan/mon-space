# mon★space — blog rétro façon MySpace / SpaceHey

Un blog statique (HTML, CSS, JavaScript, sans serveur) avec l'esthétique des profils MySpace de 2006 :
polices **Verdana, Arial, sans-serif, Helvetica** (la pile exacte de MySpace et SpaceHey), Tahoma pour les petits
textes et **Silkscreen** (Google Fonts) pour les blinkies. Layout *glitter* (fond noir étoilé).

Le blog s'héberge gratuitement sur **GitHub Pages**, et on le modifie depuis la page **`admin.html`**.

## Fichiers

| Fichier | Rôle |
| --- | --- |
| `index.html` | accueil = page de profil (infos, derniers articles, top 8, livre d'or) |
| `blog.html` | liste des articles, filtres par catégorie / mois, recherche |
| `article.html` | un article (`article.html#adresse-de-l-article`) |
| `admin.html` | interface pour tout modifier et publier |
| `js/data.js` | **tout le contenu** (profil, articles, amis…) |
| `js/main.js` | affiche le site |
| `js/admin.js` | l'interface admin |
| `js/common.js` | outils partagés (Markdown, dates, avatars pixel) |
| `css/style.css`, `css/admin.css` | les styles |
| `img/` | les images envoyées depuis l'admin |
| `video/` | les vidéos envoyées depuis l'admin (25 Mo max) |

## Mettre le blog en ligne (une seule fois)

1. Sur GitHub : **New repository** → donne-lui un nom (ex : `blog`) → **Public** → *Create repository*.
2. Clique **uploading an existing file** et glisse **tout le contenu** de ce dossier (pas le dossier lui-même :
   `index.html` doit être à la racine du dépôt). Valide avec *Commit changes*.
3. Dans le dépôt : **Settings → Pages** → *Source* : « Deploy from a branch » → branche `main`, dossier `/ (root)` → *Save*.
4. Au bout d'une minute, le site est en ligne à `https://TON-PSEUDO.github.io/blog/`.

## Modifier le blog depuis l'admin

1. Crée un **token** (2 minutes) : <https://github.com/settings/personal-access-tokens/new>
   - *Repository access* : « Only select repositories » → le dépôt du blog
   - *Permissions* → *Repository permissions* → **Contents : Read and write**
   - *Generate token*, puis copie le code `github_pat_…`
2. Va sur `https://TON-PSEUDO.github.io/blog/admin.html` (aucun lien ne mène à l'admin depuis le site : garde cette adresse pour toi).
   Le pseudo et le dépôt sont remplis tout seuls ; colle le token → **Se connecter**.
3. Modifie ce que tu veux : profil, photo, articles, catégories, amis, livre d'or, blinkies, layout par défaut…
4. Clique **Publier sur le site**. L'admin enregistre `js/data.js` dans le dépôt, et GitHub Pages met le site à jour
   en 1 à 2 minutes. Les images sont envoyées dans `img/` au moment où tu les choisis.

Les articles s'écrivent en **Markdown** (boutons de mise en forme et aperçu dans l'éditeur) :
`**gras**`, `*italique*`, `## intertitre`, `- liste`, `> citation`, `[lien](https://…)`, `![image](img/photo.jpg)`, `![vidéo](video/clip.mp4)` ou `![vidéo](https://youtu.be/…)` (boutons Vidéo… et YouTube… de l'éditeur).

La 2e barre de l'éditeur change la **police**, la **taille** et la **couleur** du texte sélectionné. Elle écrit des balises
`{police=comic}…{/police}`, `{taille=grand}…{/taille}` et `{couleur=#ff4fd8}…{/couleur}`, que l'on peut aussi taper à la main
(polices : verdana, arial, tahoma, trebuchet, comic, georgia, times, courier, impact, pixel ; tailles : minuscule, petit,
grand, tres-grand, enorme ; couleurs au format `#rrggbb`).

**Sécurité :** le token ne quitte jamais ton navigateur (il est envoyé uniquement à `api.github.com`). Ne le partage pas,
limite-le à ce dépôt, mets-lui une date d'expiration, et décoche « rester connecté » sur un ordinateur partagé.
Sans token, personne ne peut modifier le blog : la page `admin.html` est visible, mais elle ne peut rien publier.

**Sans connexion :** le « mode brouillon » de l'admin permet de tout modifier puis de **télécharger `data.js`**,
à remplacer à la main dans le dépôt.

## Limites

- Les commentaires et messages du livre d'or écrits par les **visiteurs** restent enregistrés sur leur appareil
  (il n'y a pas de serveur). Ceux que tu ajoutes dans l'admin sont visibles par tout le monde.
- Le compteur de visites et les kudos sont de vrais chiffres partagés, stockés sur Supabase
  (lancer `supabase-compteurs.sql` une fois dans le SQL Editor). Une visite = une session de navigation.

## Tester sur son ordi

Double-clique sur `index.html`. L'admin, elle, a besoin d'être en ligne (GitHub Pages) pour publier.

## Commentaires partagés (Supabase)

Les commentaires des articles et le livre d'or sont stockés sur Supabase (projet `mon-space`), donc visibles par tout le monde.
- `supabase.sql` crée la table et les règles de sécurité : tout le monde peut lire et écrire, personne ne peut modifier ou supprimer.
- L'adresse du projet et la clé publique sont dans `js/data.js` (`site.supabaseUrl`, `site.supabaseKey`). Elles sont faites pour être publiques.
- Modération : admin → onglet « Commentaires ». Choisis une fois un mot de passe de modération (8 caractères minimum), puis supprime les messages indésirables.
- Réponses : un bouton « » répondre » sous chaque message (livre d'or et articles), un seul niveau de réponses. Nécessite `supabase-reponses.sql` (à exécuter une fois). Supprimer un message supprime aussi ses réponses.
- Pseudo : facultatif (vide = « anonyme »). Le pseudo du blog est réservé (bloqué aussi par Supabase, voir `supabase-proprio.sql`) : pour répondre avec ton pseudo et ta photo, passe par admin → Commentaires → « Répondre » (mot de passe de modération). Quelqu'un qui tape ton pseudo n'a jamais ta photo.
