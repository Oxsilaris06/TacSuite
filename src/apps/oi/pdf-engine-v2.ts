/**
 * pdf-engine-v2.ts — Collecte des données PDF + aperçu/présentation du
 * Générateur d'OI. Port from: modules/pdf_engine_v2.js (1156 LOC, intégral).
 * Fonctions principales : PDFEngineV2.openPreview, PDFEngineV2.openPresentInPlace,
 * PDFEngineV2.collectAllData (le téléchargement PDF est `downloadOiPdfV3()`,
 * `@oi/pdf/engine-v3.js` — SPEC-PDF-V3.md §4).
 *
 * R4-a (D2, « une seule voie d'output PDF ») : `generateHTML`/`_fitPageToBudget`/
 * `_buildPresentationDocument` (ex-:107/:369/:419-1115, ~740 LOC — la « voie C »,
 * 3ᵉ copie indépendante des 14 sections en HTML/CSS gabarité) sont RETIRÉES.
 * `openPreview()` et `openPresentInPlace()` construisent désormais le MÊME blob
 * PDF vectoriel que le téléchargement (`buildOiPdfBlob()`, `@oi/pdf/engine-v3.js`,
 * lui-même adossé à `buildOiDocDefinition()`/`document-builder.ts`, SOURCE UNIQUE
 * DE VÉRITÉ).
 *
 * SPEC-2026-08-18-pdf-et-champs.md §1 — parc Gendarmerie verrouillé : une URL
 * `blob:` dans un `<iframe>` ne s'affiche pas et le lecteur PDF natif est
 * souvent désactivé par stratégie de groupe. `openPreview` ne crée donc plus
 * AUCUNE URL `blob:` ni `<iframe>` : le blob PDF est lu en `ArrayBuffer` et
 * rendu PAGE PAR PAGE par pdf.js (`pdfjs-dist`, embarqué — worker servi
 * localement par Vite via `?url`, JAMAIS un CDN, fonctionne hors ligne) dans
 * des `<canvas>` insérés dans `#presentation-content`. `openPresentInPlace`
 * garde son chemin nominal (nouvel onglet via `window.open` sur un Blob URL —
 * le visualiseur PDF natif du navigateur, quand il existe, y fournit zoom/
 * plein écran/impression) mais retombe désormais sur l'aperçu intégré
 * ci-dessus si `window.open` échoue ou est bloqué, au lieu d'un simple toast
 * d'erreur. `PDFEngineV2.options` (bloc de config html2canvas/jsPDF, mort
 * depuis le retrait du téléchargement rastérisé, PDF.INTEG) est retiré avec
 * son contrat (`contracts.ts`).
 *
 * `collectAllData()` (collecteur UNIQUE photos IndexedDB + fusion des
 * annotations + fond personnalisé) reste INCHANGÉ et continue de servir les
 * trois entrées (téléchargement, aperçu, présentation).
 */

import type {
    OiAnnotation,
    OiFormData,
    OiPdfCollectedData,
    OiPdfEditAnchor,
    PdfEngineV2Contract,
} from '@shared/types/contracts.js';
import { createAnnotatedImageBlob } from '@oi/dessin.js';
import { dbManager, Store } from '@oi/init.js';
import { OiPdfFitRefusalError, OiScriptsCancelledError, type OiPdfFormat } from '@oi/pdf/theme.js';
import { attachEditableTextLayer, createEditMatchState, type EditMatchStats } from '@oi/pdf-preview-edit.js';
import { toast } from '@shared/feedback.js';
import { showOiFitRefusal } from '@oi/validation.js';
import { fitErrorLine } from '@oi/pdf/theme.js';
import { formatBytes, type PdfSortie } from '@shared/pdf-options.js';
import { currentOiPdfOptions } from '@oi/pdf/options.js';
import { acquirePdfLock, releasePdfLock } from '@oi/pdf/generation-lock.js';
import { notePhotoIssue } from '@oi/photo-bilan.js';
import { blobWithinLimits } from '@shared/image-dimensions.js';
import { blobPhotosVersion, preparedBlob, type PrepOptions } from '@oi/pdf/preview-prep.js';
import { forgetPagesAfter, imageOpsOf, rasterPage } from '@oi/pdf/preview-pages.js';
import { resumePreviewPrewarm } from '@oi/pdf/preview-prewarm.js';

// Mission « robustesse alignement » (édition en place, cf. JSDoc `pdf-preview-
// edit.ts`) — hook de mesure, JAMAIS lu par le code applicatif : posé après
// CHAQUE rendu d'aperçu réel (jamais en test, même précédent que
// `defaultRenderPdf`/`attachEditableTextLayer`) pour que la couverture
// (ancrages résolus/enregistrés, zones/fragments) reste vérifiable depuis la
// console SANS instrumentation ad hoc à chaque campagne de mesure. Même
// convention que `window.__capturedLogs` (`OiInlineGlobals`, `contracts.ts`).
declare global {
    interface Window {
        __oiPdfEditDebug?: { anchorsTotal: number; stats: EditMatchStats; anchorsDiag?: { selector: string; index: number; value: string; settled: boolean; resolved: boolean }[] };
    }
}

// pdf_engine_v2.js:14-16 — Parse JSON tolérant : retourne le fallback si la
// donnée est corrompue. Générique ajouté pour le typage (aucun changement de
// comportement : JSON.parse renvoie `any` sous lib.es5, le contrat de cette
// fonction reste de renvoyer la forme attendue par l'appelant, exactement
// comme l'original non typé).
function safeJsonParse<T>(str: string, fallback: T): T {
    try {
        // JUSTIFICATION as : JSON.parse renvoie `any` (aucune validation de forme
        // dans l'original non plus) — assertion vers T, comportement identique.
        return JSON.parse(str) as T;
    } catch (e) {
        console.warn('[PDF] JSON corrompu ignoré:', e);
        return fallback;
    }
}

interface OiPdfRenderProgress {
    /** Appelé après chaque page peinte (1-indexé) — alimente `#pdfLoadingStatus`. */
    onProgress: (page: number, total: number) => void;
    /** `true` si un `openPreview()` plus récent (ou la fermeture de la modale)
     * a supplanté ce rendu — le rendu doit s'arrêter au prochain point de
     * contrôle plutôt que continuer à peindre un conteneur périmé. */
    isCancelled: () => boolean;
}

/** Dépendances injectables (couture de test) pour `openPreview`/`openPresentInPlace`
 * — même précédent que `downloadOiPdfV3({ collect })` (`@oi/pdf/engine-v3.js`).
 * `renderPdf` isole pdf.js (worker, décodage, rendu `<canvas>` — difficile à
 * exercer sous jsdom, aucun mock requis dans la suite unitaire : elle injecte
 * un faux rendu, `defaultRenderPdf` — la vraie implémentation pdf.js — n'est
 * jamais exécutée en test). */
interface OiPdfBuildDeps {
    collect?: () => Promise<OiPdfCollectedData>;
    buildBlob?: (data: OiPdfCollectedData, opts: { format: OiPdfFormat; sortie: PdfSortie }) => Promise<Blob>;
    /** `editAnchors` (mission « régression édition ») : n'existe QUE dans le
     * chemin réel (`defaultRenderPdf`) — jamais consommé par les faux
     * `renderPdf` de test (même précédent que `blob`/`container`, cf. JSDoc
     * `defaultRenderPdf`). */
    renderPdf?: (blob: Blob, container: HTMLElement, progress: OiPdfRenderProgress, editAnchors: OiPdfEditAnchor[]) => Promise<void>;
}

/** Photo source (data URL) puis annotations (JSON) : photo prête pour le PDF. La fusion des annotations, coûteuse, n'est refaite que si l'une ou l'autre change. */
type AnnotatedCache = Map<string, Map<string, string>>;
let annotatedCache: AnnotatedCache = new Map();

function keepAnnotated(cache: AnnotatedCache, sourceUrl: string, annotationsKey: string, dataUrl: string): void {
    let byAnnotations = cache.get(sourceUrl);
    if (!byAnnotations) cache.set(sourceUrl, (byAnnotations = new Map()));
    byAnnotations.set(annotationsKey, dataUrl);
}

/** Import dynamique de `buildOiPdfBlob` — isole `pdfmake`/`document-builder.ts`
 * dans leur propre chunk (même raison que `downloadOiPdfV3` important
 * dynamiquement `pdf-engine-v2.js` pour `collectAllData`, chunk mutuel). */
async function defaultBuildBlob(data: OiPdfCollectedData, opts: { format: OiPdfFormat; sortie: PdfSortie }): Promise<Blob> {
    const { buildOiPdfBlob } = await import('@oi/pdf/engine-v3.js');
    return buildOiPdfBlob(data, opts);
}

/** Couture de test fournie : appelée telle quelle. Sinon, le PDF déjà préparé pour ces mêmes entrées est repris. */
function buildPreviewBlob(data: OiPdfCollectedData, opts: PrepOptions, deps: OiPdfBuildDeps | undefined): Promise<Blob> {
    return deps?.buildBlob ? deps.buildBlob(data, opts) : preparedBlob(data, opts, defaultBuildBlob);
}

/**
 * Index d'ancrage texte → champ (édition en place, mission « régression
 * édition ») — `engine-v3.ts::buildOiPdfBlob` ne renvoie qu'un `Blob` (aucun
 * canal pour en extraire l'index construit PENDANT sa composition interne du
 * document, et `engine-v3.ts` est HORS PÉRIMÈTRE de cette mission) : ce
 * helper appelle donc SÉPARÉMENT `document-builder.ts::buildOiDocDefinition`
 * (fonction PURE, déterministe — aucun changement de rendu, le résultat PDF
 * est jeté, seul `.pdfEditAnchors` est retenu) sur les MÊMES données. Coût
 * CPU redondant assumé (négligeable face à `pdfMake.createPdf().getBlob()`/
 * la normalisation photo qui dominent le temps de génération réel) — jamais
 * de photos NORMALISÉES nécessaires ici (l'existence d'une photo, jamais son
 * encodage, influence le texte émis). Défensif : toute erreur (y compris
 * `OiPdfFitRefusalError`, déjà remontée par le chemin `buildBlob` réel juste
 * après) replie sur `[]` — l'édition en place devient simplement
 * indisponible pour ce rendu, jamais un aperçu cassé.
 */
async function defaultBuildEditAnchors(data: OiPdfCollectedData, opts: { format: OiPdfFormat }): Promise<OiPdfEditAnchor[]> {
    try {
        const { buildOiDocDefinition } = await import('@oi/pdf/document-builder.js');
        return buildOiDocDefinition(data, opts).pdfEditAnchors;
    } catch (e) {
        console.warn('[PDF] Index d\'ancrage pour l\'édition en place indisponible :', e);
        return [];
    }
}

function currentPdfFormat(): OiPdfFormat {
    return window.pdfOutputFormat === '16:9' ? '16:9' : 'a4';
}

/** Laisse respirer le fil principal entre deux pages — un document de
 * plusieurs dizaines de pages ne doit pas figer l'UI pendant son rendu. */
function yieldToMain(): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, 0));
}

/** pdf.js et son worker, chargés à la demande. */
async function loadPdfJs(): Promise<typeof import('pdfjs-dist/legacy/build/pdf.mjs')> {
    // Build `legacy/` de pdf.js, PAS le build moderne (`pdfjs-dist` tout court) :
    // ce dernier appelle `Promise.withResolvers` (27 sites) et `Object.hasOwn`
    // SANS repli, APIs absentes de Firefox ESR 115 et de tout Chrome/Edge
    // antérieur à la 119 — exactement le genre de navigateur figé par stratégie
    // de groupe sur le parc Gendarmerie (SPEC §1). Le reste de TacSuite y
    // survit (Vite transpile la SYNTAXE), mais pdf.js est copié verbatim :
    // c'est le SEUL module qui exige des APIs runtime récentes, d'où un aperçu
    // en échec alors que tout le reste fonctionne. Le build `legacy/` embarque
    // les polyfills core-js correspondants pour +110 Ko au total (main +60 Ko,
    // worker +50 Ko) — sous le plafond Workbox de 3 Mo/fichier.
    const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const workerUrl = (await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker&url')).default;
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
    return pdfjsLib;
}

/**
 * Rend CHAQUE page du blob PDF dans un `<canvas>`, progressivement, à
 * l'intérieur de `container` (déjà attaché au DOM — sa largeur mesurée pilote
 * l'échelle). pdf.js et son worker sont importés dynamiquement (mêmes raisons
 * que `defaultBuildBlob` : chunk dédié, jamais chargé tant que l'aperçu n'est
 * pas ouvert) ; le worker est résolu en URL LOCALE par Vite (`?url`) — jamais
 * un CDN, condition du fonctionnement hors ligne (parc Gendarmerie).
 *
 * Chaque page est un `.pdf-preview-page` en `position: relative`, aux
 * dimensions CSS EXACTES de la page (indépendantes du `devicePixelRatio` —
 * seule la résolution INTERNE du `<canvas>` en tient compte, pour un rendu
 * net), portant `data-page-number` et `data-scale` (facteur point-PDF →
 * pixel-CSS). Un `.pdf-preview-page-overlay` (`position: absolute; inset: 0;
 * pointer-events: none`) y est superposé ; `attachEditableTextLayer`
 * (`pdf-preview-edit.ts`, SPEC-2026-08-18-pdf-et-champs.md §2) y ajoute, par
 * page, une zone cliquable pour chaque fragment de texte pdf.js rapproché,
 * dans l'ORDRE D'ÉMISSION du document (`editAnchors`, cf. `defaultBuildEditAnchors`
 * ci-dessus), d'un champ du formulaire — chaque zone garde
 * `pointer-events: auto` sur elle-même, l'overlay reste transparent aux
 * clics partout ailleurs.
 */
async function defaultRenderPdf(blob: Blob, container: HTMLElement, progress: OiPdfRenderProgress, editAnchors: OiPdfEditAnchor[]): Promise<void> {
    const pdfjsLib = await loadPdfJs();
    const imageOps = imageOpsOf(pdfjsLib.OPS as unknown as Record<string, number>);
    const photosStamp = blobPhotosVersion(blob);

    const data = new Uint8Array(await blob.arrayBuffer());
    const loadingTask = pdfjsLib.getDocument({ data });
    const doc = await loadingTask.promise;
    try {
        const total = doc.numPages;
        // ponytail: largeur mesurée UNE fois avant le rendu — pas de
        // ResizeObserver pour reflow live si la fenêtre est redimensionnée en
        // cours de lecture ; upgrade si demandé, en repassant simplement par
        // un nouvel `openPreview()` (rouvre l'aperçu à la largeur courante).
        const availableWidth = container.clientWidth || 800;
        const dpr = window.devicePixelRatio || 1;
        // Résolution UNE fois pour tout le document — les champs du formulaire
        // ne changent pas pendant qu'on peint les pages (cf. JSDoc
        // `pdf-preview-edit.ts`) ; `editMatchState.cursor` avance ensuite au
        // fil des pages, dans `attachEditableTextLayer`.
        const editMatchState = createEditMatchState(editAnchors);

        for (let pageNumber = 1; pageNumber <= total; pageNumber++) {
            if (progress.isCancelled()) return;

            const page = await doc.getPage(pageNumber);
            const scale = availableWidth / page.getViewport({ scale: 1 }).width;
            const viewport = page.getViewport({ scale: scale * dpr });

            const pageEl = document.createElement('div');
            pageEl.className = 'pdf-preview-page';
            pageEl.dataset.pageNumber = String(pageNumber);
            pageEl.dataset.scale = String(scale);
            pageEl.style.width = `${viewport.width / dpr}px`;
            pageEl.style.height = `${viewport.height / dpr}px`;

            const canvas = await rasterPage(page, pageNumber, viewport, photosStamp, imageOps);
            if (progress.isCancelled()) return;
            canvas.className = 'pdf-preview-canvas';

            const overlay = document.createElement('div');
            overlay.className = 'pdf-preview-page-overlay';

            pageEl.append(canvas, overlay);
            container.appendChild(pageEl);

            // Régénère l'aperçu complet après correction (§2 point 5 SPEC) — pas
            // de `deps` : ce chemin n'existe QUE dans la vraie implémentation
            // pdf.js (jamais en test, cf. JSDoc de fichier), toujours le flux réel.
            await attachEditableTextLayer(page, pageEl, overlay, viewport, dpr, editMatchState, () => runOpenPreview());

            progress.onProgress(pageNumber, total);
            if (pageNumber < total) await yieldToMain();
        }
        forgetPagesAfter(total);
        window.__oiPdfEditDebug = {
            anchorsTotal: editAnchors.length,
            stats: editMatchState.stats,
            anchorsDiag: editAnchors.map((a, i) => ({ selector: a.selector, index: a.index, value: a.value.slice(0, 40), settled: editMatchState.settled[i] ?? false, resolved: editMatchState.resolvedFlags[i] ?? false })),
        };
    } finally {
        void loadingTask.destroy();
    }
}

// --- Annulation d'un rendu d'aperçu en vol -------------------------------
// Remplace l'ancienne révocation d'URL blob (obsolète : `openPreview` ne crée
// plus de Blob URL). Un nouvel `openPreview()` OU la fermeture de la modale
// incrémentent le compteur : toute boucle de rendu encore active le constate
// à son prochain point de contrôle (`isCancelled`) et s'arrête — évite de
// peindre un conteneur périmé ou de continuer un rendu que plus personne ne
// regarde.
let renderGeneration = 0;

/** URL `blob:` du repli « lecteur PDF du navigateur » (niveau 2, cf.
 * `showNativeViewerFallback`) actuellement affichée, à révoquer dès que
 * l'aperçu est remplacé ou la modale fermée — sinon le blob (plusieurs Mo
 * avec photos) reste retenu jusqu'au rechargement de la page. */
let nativeFallbackUrl: string | null = null;

function cancelPendingPreviewRender(): void {
    renderGeneration++;
    if (nativeFallbackUrl) {
        URL.revokeObjectURL(nativeFallbackUrl);
        nativeFallbackUrl = null;
    }
}

/**
 * REPLI D'AFFICHAGE, NIVEAU 2 — le lecteur PDF du NAVIGATEUR.
 *
 * Le niveau 1 (pdf.js embarqué, `<canvas>`, `defaultRenderPdf`) reste le
 * défaut : c'est le SEUL qui porte la correction des champs en place
 * (`attachEditableTextLayer`) et le seul qui ne dépende de rien d'extérieur.
 * Mais il charge pdf.js AU CLIC (import dynamique) et le fait tourner dans un
 * Worker : sur un parc filtré, l'un comme l'autre peut être refusé, et
 * l'utilisateur n'avait alors plus RIEN — juste un message d'erreur.
 *
 * Ce niveau 2 rattrape ce cas avec le lecteur que le navigateur embarque
 * déjà : Firefox ESR intègre son propre pdf.js, présent sur TOUS les postes
 * sans téléchargement ni worker ; Chrome/Edge ont PDFium. `<object>` (et non
 * `<iframe>`) parce que c'est le seul élément qui AFFICHE SON CONTENU ENFANT
 * quand le type ne peut pas être rendu : si la stratégie de groupe désactive
 * aussi le lecteur natif, ou interdit la navigation vers `blob:`, le message
 * de repli vers le téléchargement apparaît tout seul, au lieu d'un cadre
 * blanc muet (l'impasse d'un `<iframe>`).
 *
 * Rend `false` si l'URL blob elle-même est impossible à créer (jsdom, ou
 * `createObjectURL` neutralisé) : l'appelant retombe alors sur le message
 * d'erreur textuel.
 */
function showNativeViewerFallback(container: HTMLElement, blob: Blob, cause: string): boolean {
    let url: string;
    try {
        url = URL.createObjectURL(blob);
    } catch {
        return false;
    }
    if (nativeFallbackUrl) URL.revokeObjectURL(nativeFallbackUrl);
    nativeFallbackUrl = url;

    const wrapper = document.createElement('div');
    wrapper.className = 'pdf-preview-fallback';

    const note = document.createElement('p');
    note.className = 'pdf-preview-fallback-note';
    note.textContent =
        "Aperçu intégré indisponible sur ce poste : le PDF est affiché par le lecteur du navigateur. "
        + "La correction des champs directement sur l'aperçu n'existe pas dans ce mode.\n"
        + `Cause technique : ${cause}`;

    const viewer = document.createElement('object');
    viewer.className = 'pdf-preview-fallback-object';
    viewer.type = 'application/pdf';
    viewer.data = url;
    // Contenu ENFANT = ce que `<object>` affiche s'il ne sait pas rendre le
    // type (lecteur natif désactivé par stratégie de groupe, `blob:` interdit).
    const lastResort = document.createElement('div');
    lastResort.className = 'pdf-preview-error';
    lastResort.textContent =
        "Le lecteur PDF du navigateur est lui aussi indisponible sur ce poste. "
        + 'Utilisez le bouton « Télécharger le PDF » ci-dessous.';
    viewer.appendChild(lastResort);

    wrapper.append(note, viewer);
    container.replaceChildren(wrapper);
    return true;
}

/** Annule le rendu d'aperçu en cours à la fermeture de `#presentationModal`
 * (événement natif `close` d'un `<dialog>` : couvre `.close()` PROGRAMMATIQUE
 * (bouton « Fermer », `main.ts`), la touche Échap ET un clic sur le fond).
 * `addEventListener` avec la MÊME référence de fonction est idempotent par
 * spec DOM (un doublon exact `(type, listener)` sur la même cible est
 * ignoré) : nul besoin d'un drapeau « déjà posé » — sûr à rappeler à chaque
 * `openPreview()`, y compris si `#presentationModal` était remonté entre
 * deux appels. */
function onPreviewModalClose(): void {
    cancelPendingPreviewRender();
    // Le `finally` d'une génération annulée ne masque plus le chargement : sans ceci il restait affiché.
    const loader = document.getElementById('pdfLoadingModal');
    if (loader) loader.style.display = 'none';
}

function ensurePreviewCloseCleanup(modal: HTMLDialogElement): void {
    modal.addEventListener('close', onPreviewModalClose);
}

/**
 * Corps de `PDFEngineV2.openPreview` — extrait en fonction libre (plutôt que
 * `this.openPreview(...)`) pour que `openPresentInPlace` puisse s'y replier
 * SANS friction de typage : `this`, dans une méthode d'un littéral vérifié
 * par `satisfies PdfEngineV2Contract`, s'infère au contrat PUBLIC (0
 * argument) — un appel `this.openPreview(deps)` depuis une AUTRE méthode du
 * même littéral échouerait donc à la compilation.
 */
async function runOpenPreview(deps?: OiPdfBuildDeps): Promise<void> {
    const presentationContent = document.getElementById('presentation-content');
    if (!presentationContent) return;
    // Une génération à la fois : un aperçu remplace un aperçu en cours, mais
    // attend la fin d'un téléchargement, d'une présentation ou d'un PATRAC
    // (verrou rendu dès le PDF construit, cf. plus bas).
    const lockToken = acquirePdfLock('apercu');
    if (lockToken === null) return;

    const modal = document.getElementById('presentationModal') as HTMLDialogElement | null;
    if (modal) ensurePreviewCloseCleanup(modal);

    // Toute génération PRÉCÉDENTE (rendu encore en cours) est supplantée :
    // elle le constate à son prochain point de contrôle et s'arrête. On passe
    // par `cancelPendingPreviewRender()` plutôt que par un `++` direct pour que
    // l'URL blob d'un éventuel repli « lecteur du navigateur » précédent soit
    // révoquée ICI : sans ça, un aperçu qui REUSSIT après un repli laissait le
    // blob (plusieurs Mo avec photos) retenu jusqu'à la fermeture de la modale.
    cancelPendingPreviewRender();
    const generation = renderGeneration;
    const isCancelled = (): boolean => generation !== renderGeneration;

    const loader = document.getElementById('pdfLoadingModal');
    const statusText = document.getElementById('pdfLoadingStatus');
    const updateStatus = (msg: string): void => {
        if (statusText) statusText.textContent = msg;
    };

    // CORRECTIF (mission « effondrement pagination ») — mesuré : une session
    // d'aperçu enchaînant plusieurs corrections en place finit, tôt ou tard,
    // par faire dépasser une page-usage à contrat dur (fiche adversaire/
    // ZMSPCP/MOICP/effraction, cf. JSDoc `OiPdfFitRefusalError`) — l'éditeur
    // en place PRÉ-REMPLIT TOUJOURS avec la valeur COURANTE COMPLÈTE (cf.
    // JSDoc `pdf-preview-edit.ts::openEditor`), donc une suite de « petites »
    // corrections successives sur le MÊME champ l'allonge cumulativement
    // jusqu'au refus. L'ancien code vidait `presentationContent` de façon
    // SYNCHRONE ici, AVANT même de savoir si la régénération allait
    // réussir : un refus (ou tout autre échec) transformait alors les N pages
    // déjà rendues (résultat de la session d'édition précédente, PARFAITEMENT
    // valides) en un message d'erreur générique — 0 page, aucun moyen de
    // corriger le champ fautif depuis l'aperçu (ses zones éditables avaient
    // disparu avec lui). Le vidage est désormais REPOUSSÉ après la
    // construction RÉUSSIE du blob (cf. plus bas) : un échec de régénération
    // laisse maintenant le DERNIER aperçu réussi visible et cliquable —
    // aucun effondrement, aucune perte de la voie de correction.
    if (loader) loader.style.display = 'flex';
    // `true` dès que CETTE génération a elle-même remplacé le contenu de
    // `presentationContent` (cf. plus bas) — distingue « le dernier aperçu
    // réussi est encore affiché, à préserver » de « cette génération a déjà
    // détruit ce dernier aperçu réussi pour le sien, qui a ensuite échoué en
    // cours de rendu (`renderPdf`) » : dans ce second cas il n'y a plus rien
    // à préserver, le message d'erreur générique doit reprendre sa place
    // habituelle (comportement inchangé pour un échec de `renderPdf`).
    let contentReplaced = false;
    // Blob PDF une fois CONSTRUIT : distingue « la génération a échoué, il n'y
    // a rien à afficher » de « le PDF existe, seul son AFFICHAGE a échoué » —
    // seul ce second cas peut basculer sur le lecteur du navigateur
    // (`showNativeViewerFallback`).
    let builtBlob: Blob | null = null;

    try {
        updateStatus('Collecte des données…');
        const collect = deps?.collect ?? ((): Promise<OiPdfCollectedData> => PDFEngineV2.collectAllData());
        const data = await collect();

        const format = currentPdfFormat();

        updateStatus('Préparation des images…');
        updateStatus('Composition du document…');
        const blob = await buildPreviewBlob(data, { format, sortie: currentOiPdfOptions().sortie }, deps);
        builtBlob = blob;
        // Le verrou couvre la construction (photos, pdfmake : le pic mémoire),
        // pas l'affichage pdf.js : un lecteur bloqué ne doit jamais empêcher
        // un téléchargement.
        releasePdfLock(lockToken);

        if (isCancelled()) return;
        // Décision 42 : poids annoncé sous les choix de sortie.
        const weightNote = document.getElementById('pdfWeightNote');
        if (weightNote) weightNote.textContent = `Poids du PDF : ${formatBytes(blob.size)}`;

        const pagesContainer = document.createElement('div');
        pagesContainer.className = 'pdf-preview-pages';
        // Vidage différé jusqu'ICI (cf. commentaire ci-dessus) : le blob est
        // construit avec succès, la bascule vers le nouveau contenu est donc
        // sûre — jamais un `presentationContent` vidé pour un aperçu qui
        // n'aboutira peut-être pas.
        presentationContent.innerHTML = '';
        presentationContent.appendChild(pagesContainer);
        contentReplaced = true;

        updateStatus('Rendu des pages…');
        const renderPdf = deps?.renderPdf ?? defaultRenderPdf;
        // Édition en place (mission « régression édition ») — jamais via
        // `deps` : ce chemin n'existe QUE dans la vraie implémentation pdf.js
        // (jamais en test, cf. JSDoc `defaultRenderPdf`), toujours calculé sur
        // le flux réel. `[]` si `deps.renderPdf` (couture de test) est fourni
        // — aucun besoin de payer `buildOiDocDefinition()` une 2e fois dans la
        // suite unitaire, qui n'exerce jamais `attachEditableTextLayer`.
        const editAnchors = deps?.renderPdf ? [] : await defaultBuildEditAnchors(data, { format });
        await renderPdf(
            blob,
            pagesContainer,
            {
                onProgress: (page, total) => {
                    updateStatus(`Rendu des pages… (${page}/${total})`);
                    // Les pages suivantes s'affichent au fil du rendu, sous les yeux de l'utilisateur.
                    if (page === 1 && loader) loader.style.display = 'none';
                },
                isCancelled,
            },
            editAnchors,
        );
        if (!isCancelled()) resumePreviewPrewarm();
    } catch (error) {
        console.error('Preview Error:', error);
        // R4 : « Corriger la saisie » est un choix, pas une panne ; le dernier
        // aperçu réussi, s'il y en a un, reste affiché.
        if (error instanceof OiScriptsCancelledError) {
            if (!isCancelled()) toast('Génération annulée.', { kind: 'info' });
        } else if (!isCancelled()) {
            // Parc Gendarmerie verrouillé (SPEC §1) : DevTools y est
            // généralement fermé par stratégie de groupe, et un message
            // générique rendait la panne INDIAGNOSTICABLE à distance — toutes
            // les causes possibles (worker pdf.js refusé, API navigateur
            // absente, refus de pagination) produisaient le MÊME texte. La
            // cause technique accompagne donc désormais chaque issue, en
            // `textContent` et JAMAIS en `innerHTML` : elle vient d'une
            // exception, pas d'une source de confiance.
            const cause = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
            // Rien à perdre SEULEMENT si aucun aperçu précédent n'est affiché
            // (tout premier essai en échec) OU si CETTE génération a déjà
            // détruit ce dernier aperçu réussi (`contentReplaced`, échec en
            // cours de `renderPdf` après un `buildBlob` réussi) : sinon (cf.
            // commentaire en tête de fonction) le dernier rendu réussi reste
            // affiché tel quel, la correction fautive n'a plus qu'à être
            // annulée/raccourcie depuis ses propres zones éditables, toujours
            // en place.
            const canReplace = contentReplaced || presentationContent.childElementCount === 0;
            // NIVEAU 2 — cf. `showNativeViewerFallback`. Conditions cumulées :
            // le PDF a été CONSTRUIT (sinon il n'y a rien à afficher) et
            // l'échec n'est pas un refus de pagination (auquel cas c'est le
            // message listant les sections fautives qu'il faut lire).
            const felledBack = canReplace
                && builtBlob !== null
                && !(error instanceof OiPdfFitRefusalError)
                && showNativeViewerFallback(presentationContent, builtBlob, cause);

            if (felledBack) {
                toast(
                    "Aperçu intégré indisponible sur ce poste : le PDF est affiché par le lecteur du navigateur.",
                    { kind: 'error' },
                );
            } else {
                // Message SPÉCIFIQUE pour un refus explicite (`OiPdfFitRefusalError`,
                // même message que `downloadOiPdfV3`/`engine-v3.ts` — une seule
                // vérité) : liste déjà la/les section(s) en cause et invite à les
                // raccourcir, contrairement au message générique ci-dessous.
                // Décision 43 : un refus « une page = un usage » s'explique
                // dans une fenêtre persistante (« Aller au champ ») ; le
                // téléchargement échouerait pareil, on n'y renvoie pas.
                if (error instanceof OiPdfFitRefusalError) void showOiFitRefusal(error);
                else toast("Erreur lors de la génération de l'aperçu.", { kind: 'error' });
                if (canReplace) {
                    const errorEl = document.createElement('div');
                    errorEl.className = 'pdf-preview-error';
                    errorEl.textContent = error instanceof OiPdfFitRefusalError
                        ? `PDF non généré : une page déborde. À raccourcir :\n${error.fitErrors.map((e) => `• ${fitErrorLine(e)}`).join('\n')}`
                        : "Erreur lors de la génération de l'aperçu. "
                        + 'Utilisez le bouton « Télécharger le PDF » ci-dessous.\n'
                        + `Cause technique : ${cause}`;
                    presentationContent.replaceChildren(errorEl);
                }
            }
        }
    } finally {
        if (!isCancelled() && loader) loader.style.display = 'none';
        releasePdfLock(lockToken);
    }
}

// Exporté (en plus de window.PDFEngineV2, RÈGLE D'OR §2.2 pour les AUTRES
// modules) : même précédent que init.ts (Store/dbManager), pour la
// testabilité de ce fichier lui-même. `satisfies` (pas `:`) — vérifie la
// conformité au contrat PUBLIC (`PdfEngineV2Contract`, sans `deps`) tout en
// conservant, sur l'export LOCAL, le type inféré plus précis avec le
// paramètre `deps` optionnel (couture de test de `openPreview`/
// `openPresentInPlace`, même précédent que `downloadOiPdfV3({ collect })`).
/** Dessine à l'avance les pages de `blob`, à la largeur que prendra l'aperçu (fenêtre entière). */
async function prerenderPages(blob: Blob, isStale: () => boolean): Promise<void> {
    const pdfjsLib = await loadPdfJs();
    const imageOps = imageOpsOf(pdfjsLib.OPS as unknown as Record<string, number>);
    const photosStamp = blobPhotosVersion(blob);
    const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) });
    try {
        const doc = await loadingTask.promise;
        const width = document.documentElement.clientWidth || 800;
        const dpr = window.devicePixelRatio || 1;
        for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
            if (isStale()) return;
            const page = await doc.getPage(pageNumber);
            const scale = width / page.getViewport({ scale: 1 }).width;
            await rasterPage(page, pageNumber, page.getViewport({ scale: scale * dpr }), photosStamp, imageOps);
            await yieldToMain();
        }
        forgetPagesAfter(doc.numPages);
    } finally {
        void loadingTask.destroy();
    }
}

/**
 * Prépare l'aperçu avant son ouverture : PDF du thème, format et sortie choisis,
 * pages dessinées, puis photos prêtes pour l'autre format. Seul ce qui a changé est refait.
 */
export async function prewarmPreview(isStale: () => boolean): Promise<void> {
    const data = await PDFEngineV2.collectAllData();
    if (isStale()) return;
    const format = currentPdfFormat();
    const { sortie } = currentOiPdfOptions();
    const blob = await preparedBlob(data, { format, sortie }, defaultBuildBlob);
    if (isStale()) return;
    await prerenderPages(blob, isStale);
    if (isStale()) return;
    const { normalizePhotos } = await import('@oi/pdf/engine-v3.js');
    await normalizePhotos(data.photosBase64, undefined, { format: format === 'a4' ? '16:9' : 'a4', sortie });
}

/** Préparation permise : onglet visible, aperçu fermé, aucune génération en cours. */
export function canPrewarmPreview(): boolean {
    const preview = document.getElementById('presentationModal') as HTMLDialogElement | null;
    const loader = document.getElementById('pdfLoadingModal');
    const busy = !!loader && loader.style.display !== '' && loader.style.display !== 'none';
    return !document.hidden && !preview?.open && !busy;
}

export const PDFEngineV2 = {
    /**
     * Lance l'aperçu dans `#presentationModal` : construit le MÊME blob PDF
     * vectoriel que le téléchargement (source unique de vérité, R4-a) et le
     * rend PAGE PAR PAGE dans des `<canvas>` via pdf.js embarqué
     * (`defaultRenderPdf`) — AUCUNE URL `blob:`, AUCUN `<iframe>`, aucune
     * dépendance au lecteur PDF du navigateur (SPEC §1 : parc Gendarmerie
     * verrouillé, `blob:` inexploitable en `<iframe>`, lecteur PDF natif
     * souvent désactivé). Rendu progressif avec avancement affiché dans
     * `#pdfLoadingStatus` ; un `openPreview()` plus récent OU la fermeture de
     * la modale annulent proprement un rendu encore en vol
     * (`cancelPendingPreviewRender`).
     */
    openPreview(deps?: OiPdfBuildDeps): Promise<void> {
        return runOpenPreview(deps);
    },

    /**
     * MODE PRÉSENTATION DÉDIÉ « Présenter ici ». Ouvre le MÊME blob PDF
     * vectoriel (R4-a) dans un NOUVEL ONGLET (`window.open` sur un Blob URL) :
     * quand le navigateur le permet, son visualiseur PDF natif fournit déjà
     * zoom, plein écran, navigation clavier/tactile et impression — inutile
     * de réassembler un « deck » HTML autonome. Sur le parc Gendarmerie
     * verrouillé visé par SPEC §1, `window.open` peut être bloqué (pop-up) ou
     * déboucher sur un onglet incapable d'afficher le blob : dans ce cas, on
     * retombe PROPREMENT sur l'aperçu intégré (`openPreview`, pdf.js/canvas)
     * en réutilisant les données/blob déjà construits, plutôt que de laisser
     * l'utilisateur avec un simple toast d'erreur.
     */
    async openPresentInPlace(deps?: OiPdfBuildDeps): Promise<void> {
        const lockToken = acquirePdfLock('presentation');
        if (lockToken === null) return;
        const loader = document.getElementById('pdfLoadingModal');
        const statusText = document.getElementById('pdfLoadingStatus');
        const updateStatus = (msg: string): void => {
            if (statusText) statusText.textContent = msg;
        };

        if (loader) loader.style.display = 'flex';
        try {
            updateStatus('Collecte des données…');
            const collect = deps?.collect ?? ((): Promise<OiPdfCollectedData> => this.collectAllData());
            const data = await collect();

            const format = currentPdfFormat();

            updateStatus('Préparation des images…');
            updateStatus('Composition du document…');
            const blob = await buildPreviewBlob(data, { format, sortie: currentOiPdfOptions().sortie }, deps);

            const url = URL.createObjectURL(blob);
            const win = window.open(url, '_blank');
            if (!win) {
                URL.revokeObjectURL(url);
                toast("La fenêtre de présentation a été bloquée par le navigateur (pop-up). Affichage dans l'aperçu intégré à la place.", { kind: 'error' });
                // Le PDF est construit : l'aperçu de repli prend son propre verrou.
                releasePdfLock(lockToken);
                // Repli : même blob déjà construit, aucune recollecte/reconstruction.
                // `exactOptionalPropertyTypes` : `renderPdf` omise plutôt que
                // valant `undefined` si `deps` n'en fournit pas (couture de test).
                await runOpenPreview({
                    collect: () => Promise.resolve(data),
                    buildBlob: () => Promise.resolve(blob),
                    ...(deps?.renderPdf ? { renderPdf: deps.renderPdf } : {}),
                });
                const modal = document.getElementById('presentationModal') as HTMLDialogElement | null;
                if (modal && !modal.open) {
                    if (typeof modal.showModal === 'function') modal.showModal();
                    else modal.style.display = 'flex';
                }
                return;
            }
            // On révoque l'URL après un délai large : l'onglet a eu le temps de charger.
            setTimeout(() => URL.revokeObjectURL(url), 120000);
        } catch (e) {
            console.error('[Présenter ici] échec:', e);
            // U19 — toast unique (@shared/feedback.js), plus de window.toast.
            // Décision 43 : un refus « une page = un usage » a sa fenêtre.
            if (e instanceof OiPdfFitRefusalError) void showOiFitRefusal(e);
            else if (e instanceof OiScriptsCancelledError) toast('Génération annulée.', { kind: 'info' }); // R4
            else toast("Erreur lors de l'ouverture de la présentation.", { kind: 'error' });
        } finally {
            if (loader) loader.style.display = 'none';
            releasePdfLock(lockToken);
        }
    },

    async collectAllData(): Promise<OiPdfCollectedData> {
        console.log("📸 Début collecte exhaustive des données et fusion des annotations...");
        // JUSTIFICATION as : JSON.parse renvoie `any` (lib.es5) ; copie PROFONDE de
        // Store.state.formData, même forme que la source — aucune validation dans
        // l'original non plus.
        const formData = JSON.parse(JSON.stringify(Store.state.formData)) as OiFormData;
        const photosBase64: Record<string, string> = {};

        const usedAnnotated: AnnotatedCache = new Map();
        const dynamicPhotos = formData.dynamic_photos;
        if (dynamicPhotos) {
            const promises: Promise<void>[] = [];
            for (const category in dynamicPhotos) {
                // noUncheckedIndexedAccess : category provient d'un for...in sur ce
                // même objet, donc toujours défini — assertion de type, aucune garde
                // ajoutée (fidélité), même pattern que init.ts (checkIntegrity).
                const metas = dynamicPhotos[category] as (typeof dynamicPhotos)[string];
                metas.forEach(photoMeta => {
                    promises.push((async () => {
                        try {
                            const blob = await dbManager.getItem(photoMeta.id);
                            if (blob) {
                                if (!(await blobWithinLimits(blob))) {
                                    console.warn(`⚠ Photo refusée (format illisible ou dimensions démesurées) : ${photoMeta.id}`);
                                    notePhotoIssue(photoMeta.id, 'illisible');
                                    return;
                                }
                                const sourceUrl = await this.blobToBase64(blob);
                                const annotationsKey = photoMeta.annotations || '[]';
                                const reused = annotatedCache.get(sourceUrl)?.get(annotationsKey);
                                if (reused !== undefined) {
                                    keepAnnotated(usedAnnotated, sourceUrl, annotationsKey, reused);
                                    photosBase64[photoMeta.id] = reused;
                                    console.log(`✓ Photo préparée: ${photoMeta.id} (${category})`);
                                    return;
                                }
                                let finalBlob: Blob = blob;
                                let fused = false;
                                // Fusion des annotations si présentes
                                const annotations = safeJsonParse<OiAnnotation[]>(photoMeta.annotations || '[]', []);
                                // pdf_engine_v2.js:367 — createAnnotatedImageBlob est importée
                                // de @oi/dessin.js (non exposée sur window, SPEC §7) : la garde
                                // `typeof … === 'function'` est réécrite en test de forme sur le
                                // symbole importé, branchement conservé.
                                if (annotations.length > 0 && typeof createAnnotatedImageBlob === 'function') {
                                    console.log(`🎨 Fusion annotations pour ${photoMeta.id}...`);
                                    try {
                                        finalBlob = await createAnnotatedImageBlob(blob, annotations);
                                        fused = true;
                                    } catch (err) {
                                        console.warn(`Échec fusion annotations pour ${photoMeta.id}, utilisation original.`, err);
                                        notePhotoIssue(photoMeta.id, 'annotation');
                                    }
                                }
                                const prepared = fused ? await this.blobToBase64(finalBlob) : sourceUrl;
                                if (fused) keepAnnotated(usedAnnotated, sourceUrl, annotationsKey, prepared);
                                photosBase64[photoMeta.id] = prepared;
                                console.log(`✓ Photo préparée: ${photoMeta.id} (${category})`);
                            } else {
                                console.warn(`⚠ Photo non trouvée dans DB: ${photoMeta.id}`);
                            }
                        } catch (e) { console.error(`✗ Erreur préparation photo ${photoMeta.id}`, e); }
                    })());
                });
            }
            await Promise.all(promises);
            annotatedCache = usedAnnotated;
            // Point 11 : photo absente de la base ou illisible à la lecture, relevée pour le bilan (photo-bilan.ts).
            for (const metas of Object.values(dynamicPhotos)) for (const m of metas) if (!(m.id in photosBase64)) notePhotoIssue(m.id, 'absente');
        }

        // --- NOUVEAU: Collecte du fond personnalisé ---
        try {
            const customBg = await dbManager.getItem('custom_pdf_background');
            if (customBg && !(await blobWithinLimits(customBg))) {
                console.warn('⚠ Fond personnalisé refusé (format illisible ou dimensions démesurées).');
            } else if (customBg) {
                photosBase64['custom_pdf_background'] = await this.blobToBase64(customBg);
                console.log("✓ Fond personnalisé chargé (DB).");
            }
        } catch (e) { console.warn("Erreur chargement fond personnalisé (PDF Engine):", e); }

        console.log(`📸 Fin collecte. ${Object.keys(photosBase64).length} photos prêtes pour le rendu.`);
        // Décision 42 : thème choisi dans la fenêtre de génération (clair par
        // défaut) — jamais le thème de l'application ni `pdf_theme` (audit F02).
        return { formData, photosBase64, isDark: currentOiPdfOptions().theme === 'sombre' };
    },

    blobToBase64(blob: Blob): Promise<string> {
        return new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            // pdf_engine_v2.js:406 — readAsDataURL() ne produit que du texte (jamais un
            // ArrayBuffer) ; FileReader.result est typé largement par lib.dom
            // (string | ArrayBuffer | null) — assertion fidèle, aucune garde ajoutée
            // (identique à l'original qui ne vérifie rien non plus).
            reader.onloadend = () => resolve(reader.result as string);
            reader.onerror = reject;
            reader.readAsDataURL(blob);
        });
    },
} satisfies PdfEngineV2Contract;

window.PDFEngineV2 = PDFEngineV2;
window.openPresentInPlace = function () { void PDFEngineV2.openPresentInPlace(); };
