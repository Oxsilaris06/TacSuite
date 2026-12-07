# Développer TacSuite

## Architecture

- Vite multipage : le portail (`/`), PC-Tac (`pctac/`) et le Générateur d'OI (`oi/`).
- TypeScript en mode strict, sans framework d'interface.
- Cartographie : MapLibre GL.
- Hors ligne : `vite-plugin-pwa` (stratégie `injectManifest`) et un service worker maison (`public/sw.ts`). Chaque page met en cache sa propre copie.
- PDF : pdfmake pour l'OI, pdf-lib pour PC-Tac.

## Commandes

```bash
npm install
npm run dev          # serveur de développement, http://localhost:9678
npm run build        # build de production dans dist/
npm run preview      # sert le build (port 4173 ; ajouter -- --port 9678 pour les tests)
npm run test         # tests unitaires (Vitest)
npm run typecheck    # tsc --noEmit
npm run lint         # ESLint
npm run test:e2e     # tests de bout en bout (Playwright)
npm run test:visual  # comparaison visuelle avec tests/visual/baseline/
```

Les tests de bout en bout et la comparaison visuelle visent un serveur déjà lancé sur le port 9678 (`baseURL` dans `playwright.config.ts` et `tests/visual/compare.mjs`) : lancez `npm run dev`, ou `npm run build` puis `npm run preview -- --port 9678`, avant. Le test hors ligne (`tests/e2e/offline.spec.ts`) exige le serveur de preview, car le mode développement ne produit pas de `sw.js`.

La CI vérifie aussi la structure des PDF de l'OI : `tests/pdf/generate-from-fixture.mjs` génère un PDF à partir d'une fixture de `tests/pdf/fixtures/`, puis `tests/pdf/verify-structure.mjs` le contrôle (voir `.github/workflows/ci.yml`).

## Chemin de base et déploiement

Le chemin de base se règle par la variable `TACSUITE_BASE` (`vite.config.ts`) : `/` par défaut, `/TacSuite/` pour GitHub Pages. Les liens entre applications sont relatifs et restent justes quelle que soit la base.

`vite.config.ts` relit la variable à chaque lancement : il faut la donner aussi à `preview`. Sinon, le serveur de preview répond 200 sur toute adresse `/TacSuite/...` en renvoyant le portail, ce qui masque un déploiement cassé. Pour vérifier en local le build de GitHub Pages :

```bash
TACSUITE_BASE=/TacSuite/ npm run build
TACSUITE_BASE=/TacSuite/ npx vite preview --port 9678 --strictPort
```

Chaque push sur `main` reconstruit le site avec `TACSUITE_BASE=/TacSuite/` et le publie sur GitHub Pages (`.github/workflows/pages.yml`).

## Polices des PDF

Les PDF embarquent leurs polices, pour un rendu entièrement hors ligne :

- Oswald 500 pour les titres, JetBrains Mono 400 et 700 pour le texte de l'OI (`src/apps/oi/pdf/fonts/`, module `src/apps/oi/pdf/fonts.generated.ts`) ;
- Noto Sans 400 et 700, Noto Sans Arabic 400 : corps de la synthèse A3 de PC-Tac, et repli pour le grec, le cyrillique et l'arabe (`src/shared/pdf-fonts/`, module `fonts-extra.generated.ts`, chargé à la demande).

Toutes sont sous SIL Open Font License 1.1 (textes complets dans `src/apps/oi/pdf/fonts/OFL-*.txt` et `src/shared/pdf-fonts/OFL-NotoSans.txt`) : la redistribution est permise, y compris embarquée dans un PDF, sans contrainte sur le document produit.

Les fichiers TTF ne sont ni servis ni inclus tels quels : `npm run gen:pdf-fonts` produit les deux modules TypeScript qui portent leur encodage base64.

## Photos : limite de dimensions avant décodage

Une photo piégée de quelques kilo-octets peut déclarer 60 000 × 60 000 pixels ; la décoder (balise `<img>`, canvas) fait planter l'onglet. `src/shared/image-dimensions.ts` lit la largeur et la hauteur dans l'en-tête (JPEG, PNG, GIF, WebP, BMP) sans décoder l'image, et refuse tout format inconnu, toute dimension nulle, tout côté au-delà de 16 384 px et toute image au-delà de 64 mégapixels.

La garde s'applique à chaque entrée d'image :

- import d'une archive OI (`formulaires.ts`) et génération du PDF de l'OI (`pdf-engine-v2.ts`, `collectAllData`) ;
- import d'une archive PC-Tac ou d'un OI dans PC-Tac (`sanitizeImageDataUrl`, `pctac/archive.ts`) ;
- photo ajoutée à la main, dans l'OI (`compressImage`, `oi/outils.ts`) comme dans PC-Tac (`Utils.compressImage`, `pctac/utils.ts`). Une photo HEIC, illisible par la garde, est d'abord convertie en JPEG, puis contrôlée.

Une photo refusée est signalée comme illisible ; les autres photos continuent d'arriver. Les tests qui fabriquent de fausses photos sans en-tête neutralisent la garde par `vi.mock('@shared/image-dimensions.js')` ; la garde elle-même est couverte par `tests/unit/shared/image-dimensions.test.ts` et `image-bomb-entrees.test.ts`.
