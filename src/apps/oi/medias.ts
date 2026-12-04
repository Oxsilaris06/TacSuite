/**
 * medias.ts — Import/compression/miniatures des photos et fond PDF personnalisé
 * (P3.CONV, paquet `oi-medias`).
 * ===========================================================================
 *
 * Port TypeScript VERBATIM, fonction par fonction dans l'ordre du fichier, de
 * `modules/medias.js` (GStart-main, lecture seule, 283 LOC intégral) :
 * `displayMap` (:13), `handleFileChange` (:28), `removeImage` (:107),
 * `syncAllThumbnails` (:129), `handleCustomBackgroundChange` (:159),
 * `removeCustomBackground` (:174), `updateCustomBgPreview` (:184).
 * Cf. `docs/SPEC-OI-CONVERSION.md` §2.2/§11.8, `PAQUETS-OI.json` (`oi-medias`).
 *
 * Implémente `OiMediaGlobals` (`@shared/types/contracts.js`) : `handleFileChange`,
 * `removeImage`, `syncAllThumbnails`, `handleCustomBackgroundChange`,
 * `removeCustomBackground`, `updateCustomBgPreview`.
 *
 * ÉCART ASSUMÉ vs original, SIGNALÉ (pas un bug) : `medias.js:103-105` ne pose
 * QUE 3 des 6 noms sur `window`, au MILIEU du fichier (`handleFileChange`,
 * `removeImage`, `updateCustomBgPreview`) ; les 3 autres (`syncAllThumbnails`,
 * `handleCustomBackgroundChange`, `removeCustomBackground`) étaient déjà des
 * propriétés globales implicites en script classique (déclarations de fonction
 * top-level hoistées). Un module ESM ne le fait pas : le contrat `OiMediaGlobals`
 * (figé) exige les 6. Ce port pose donc LES 6 EXPLICITEMENT, groupées EN FIN DE
 * MODULE (après les 10 déclarations), dans l'ordre du contrat. Iso-comportement :
 * `syncAllThumbnails` est appelée depuis `init.ts` (`checkIntegrity`, via
 * `window.syncAllThumbnails`) uniquement à l'exécution (jamais pendant le
 * chargement des modules), et l'ordre de chargement `medias → formulaires → …`
 * (SPEC §12.2) garantit que ce module a fini de s'exécuter (donc posé les 6
 * propriétés) avant qu'aucun autre module ne puisse les invoquer.
 *
 * RÈGLE D'OR (SPEC §2.2) — appels cross-module vers des symboles exposés sur
 * `window` par D'AUTRES modules, jamais importés :
 *   - `window.syncDomToStore()` (formulaires.ts, version débouncée) — AUCUNE
 *     garde `typeof`, comme l'original (`medias.js:99,118,125`, appels nus).
 *   - `toast(...)` : import direct de `@shared/feedback.js` (U19 — système
 *     de toast unique, l'ancien `notifications.ts` est supprimé).
 *   - `openAnnotationModal` (dessin.ts) et `openEffractionToolsModal`
 *     (articulation.ts) n'apparaissent que dans des attributs `onclick`
 *     VERBATIM de gabarits `innerHTML` (chaînes JS jamais évaluées par TS,
 *     `medias.js:82-83`) : aucune référence directe nécessaire dans ce fichier.
 *   - Ce paquet ne dépend donc NI de `dessin.ts` NI de `articulation.ts`
 *     (aucun import), conformément à la consigne.
 *
 * IMPORTS RÉELS (acycliques, SPEC §2.3 `medias.ts ← init, outils`) :
 * `Store`/`dbManager` depuis `@oi/init.js`, `compressImage` depuis
 * `@oi/outils.js` (NE PAS réimplémenter la compression — paramètres relevés
 * dans la source : `compressImage(file, 0.95, 2560)`, `medias.js:50`).
 *
 * Clés IndexedDB INCHANGÉES : `img_<timestamp>_<random>` (`medias.js:42`) et
 * `custom_pdf_background` (`medias.js:163,176,189`).
 *
 * Code mort SUPPRIMÉ (U-coupe 2026-08-11) : `fetchImageAndCompress`,
 * `getAdversaryImageInfo` et leur unique dépendance
 * `loadImageAsBlobViaImageElement` (aucun appelant dans le graphe porté —
 * leur seul appelant dans GStart-main était `modules/presentation_legacy.js`,
 * exclu du portage, SPEC §1.2).
 *
 * ÉCART DE CONTRAT SIGNALÉ AU GATE (règle commune (6), SPEC §2.2) :
 * `OiMediaGlobals.removeImage` (contracts.ts) type `itemElement: HTMLElement`
 * (NON nullable). L'original (`medias.js:107,116,123`) accepte explicitement
 * un `itemElement` possiblement `null` (garde `if (itemElement) itemElement.remove();`
 * dans le corps) — nécessaire car son unique appelant interne
 * (`handleFileChange:35`, mode `isSingle`) lui passe `img.closest(...)`, qui
 * peut renvoyer `null`. Ignorer un `itemElement` nul en amont changerait le
 * comportement : `dbManager.deleteItem`/`syncAllThumbnails`/`syncDomToStore`
 * doivent s'exécuter même si l'élément DOM à retirer est introuvable. Ce port
 * type donc `itemElement: HTMLElement | null` (compatible côté `window.removeImage`
 * par sous-typage simple : `HTMLElement` est assignable à `HTMLElement | null`,
 * aucune incompatibilité de compilation) ; `contracts.ts` n'est PAS modifié
 * (hors périmètre de ce paquet, interdiction commune (2)).
 *
 * Adaptations de TYPAGE PUR (aucune restructuration de logique, règle commune
 * §3/§9 ; même patron que `outils.ts`, `articulation.ts`, déjà portés) :
 *   - `document.getElementById` renvoie `HTMLElement | null` en TS strict :
 *     garde `if (!x) return;` ajoutée en tête de `handleFileChange`
 *     (conteneur statique du gabarit, jamais absent en pratique — même
 *     précédent que `articulation.ts`, cf. son en-tête). `updateCustomBgPreview`
 *     avait déjà cette garde dans l'original (`medias.js:186`), conservée telle
 *     quelle.
 *   - `HTMLInputElement.files` est `FileList | null` : capture locale
 *     (`const files = input.files; if (files && files.length > 0)`) au lieu de
 *     l'accès nu de l'original — même idiome que `@pctac/main.ts` (`files?.[0]`)
 *     et que `init.ts`/`outils.ts` (« capture locale avant lecture »).
 *   - `Store.state.objectUrlsCache[imgId]` / `…dynamic_photos[key]` :
 *     `noUncheckedIndexedAccess` impose une capture locale avant lecture —
 *     même idiome qu'`outils.ts` `cleanupObjectUrls` / `init.ts` `dbManager.deleteItem`.
 *   - `FileReader.result` est `string | ArrayBuffer | null` côté TS ; toujours
 *     une chaîne avec `readAsDataURL` — narrowing `typeof result === 'string'`
 *     avec `reject` de repli (jamais emprunté en pratique), même précédent que
 *     `@pctac/utils.ts:67-73`. Dupliqué deux fois (`handleFileChange`,
 *     `updateCustomBgPreview`) car l'original duplique déjà ce bloc sans le
 *     factoriser — fidélité, pas de helper introduit.
 *   - `querySelectorAll`/`closest` : generic explicite `<HTMLElement>` /
 *     `<HTMLImageElement>` (ce dernier pour lire `.src` dans `syncAllThumbnails`)
 *     — même précédent que `outils.ts`, `articulation.ts`, `@pctac/ui.ts`.
 *
 * Source : `GStart-main/modules/medias.js` (lecture
 * seule).
 *
 * ÉCARTS 04/12/2026 (défauts signalés par Nico) :
 *  - le cœur d'import est extrait dans `importPhotoFiles` (même pipeline que
 *    le sélecteur), pour être appelé aussi par le dépôt de fichiers ;
 *  - `handleDroppedPhotoFiles` accepte un glisser de fichiers sur un champ
 *    photo : refus explicites (type, taille > 50 Mo) AVANT stockage, quota
 *    IndexedDB signalé nommément, champ `single` respecté ;
 *  - écouteurs `dragover`/`dragleave`/`drop` délégués au document (les champs
 *    photo sont créés dynamiquement après le chargement).
 */
import { Store, dbManager } from '@oi/init.js';
import { compressImage, photoRoom, reencodeSansExif, refreshCaptionPlaceholders } from '@oi/outils.js';
import { OI_PHOTO_CAPTION_MAX } from '@oi/sections.js';
import { confirmDialog, toast } from '@shared/feedback.js';

// ==================== MediaManager.js ====================

// medias.js:13-26 — table de correspondance aperçu (upload) → affichage
// (lecture seule dans les autres onglets). `null` = pas de miroir pour ce
// conteneur (Display map: preview container id => display container id).
const displayMap: Record<string, string | null> = {
    'adversary_photo_preview_container': 'adversary_photo_display',
    'adversary_extra_photos_preview_container': 'adversary_extra_photos_display',
    'renforts_photo_preview_container': 'renforts_photo_display',
    'adversary_photo_preview_container_2': 'adversary_photo_display_2',
    'adversary_extra_photos_preview_container_2': 'adversary_extra_photos_display_2',
    'photo_container_itineraire_exterieur_preview_container': 'photo_container_itineraire_exterieur_display',
    'photo_container_itineraire_interieur_preview_container': 'photo_container_itineraire_interieur_display',
    'photo_container_bapteme_terrain_preview_container': 'photo_container_bapteme_terrain_display',
    'photo_container_emplacement_ao_preview_container': 'photo_container_emplacement_ao_display',
    'photo_container_transport_pr_preview_container': null,
    'photo_container_transport_domicile_preview_container': null,
    'photo_container_cellule_effraction_preview_container': null,
};

/** Taille maximale d'une photo déposée : au-delà, refus AVANT décodage/décodage canvas. */
export const PHOTO_DROP_MAX_BYTES = 50 * 1024 * 1024;

/** Un fichier image acceptable : type MIME image, ou extension HEIC/HEIF (converti ensuite). */
function isPhotoFile(file: File): boolean {
    return file.type.startsWith('image/') || /\.(heic|heif)$/i.test(file.name);
}

/**
 * Cœur d'import, partagé par le sélecteur de fichiers et le glisser-déposer de
 * fichiers. `files` est déjà validé par l'appelant pour le type et la taille.
 */
export async function importPhotoFiles(
    files: readonly File[],
    previewContainer: HTMLElement,
    isSingle: boolean,
): Promise<number> {
    // A-MEDIA-01 : l'ancienne photo n'est retirée qu'après validation et
    // enregistrement de la nouvelle (plus bas) ; un fichier refusé ou une
    // confirmation annulée laisse le champ intact.
    const existingImages = isSingle
        ? Array.from(previewContainer.querySelectorAll<HTMLElement>('.image-preview'))
        : [];

    // Champ limité (`data-max-photos`) : au-delà de la place, les photos sont
    // refusées, jamais stockées, et le message le dit. Compté à l'ajout : une
    // photo illisible ne prend pas la place d'une photo valide.
    const room = photoRoom(previewContainer);
    let overLimit = 0;
    let added = 0;
    const addedIds: string[] = [];
    if (files.length === 0) return 0;

    // U26 — état de chargement pendant l'import (compression + IndexedDB).
    previewContainer.setAttribute('aria-busy', 'true');
    const progressEl = document.createElement('p');
    progressEl.className = 'upload-progress';
    previewContainer.appendChild(progressEl);
    const total = files.length;
    // Fichiers que le navigateur ne sait pas décoder, même convertis
    // (HEIC) : refusés et nommés, jamais stockés (audit F10).
    const refused: string[] = [];
    let heicRefused = false;
    for (const file of files) {
        if (added >= room) {
            overLimit++;
            continue;
        }
        progressEl.textContent = `Import de la photo ${added + 1}/${total}…`;
        // Capture de carte (`carto/capture.ts`, fichier `carte_…`) : clé
        // `img_plan_…`, le PDF met un plan seul sur sa page (décision 44).
        const planPrefix = file.name.startsWith('carte_') ? 'plan_' : '';
        const previewImgId = `img_${planPrefix}${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

        try {
            // Compression à l'upload : quasi sans perte (JPEG q0.95) avec
            // résolution généreuse (2560px max) pour préserver le détail
            // tout en allégeant IndexedDB et l'embarquement PDF.
            let blobToStore: Blob = file;
            try {
                const compressedBuffer = await compressImage(file, 0.95, 2560);
                blobToStore = new Blob([compressedBuffer], {
                    type: file.type === 'image/png' ? 'image/png' : 'image/jpeg'
                });
            } catch (compressErr) {
                if (compressErr instanceof Error && compressErr.name === 'ImageDecodeError') {
                    refused.push(file.name);
                    heicRefused ||= /HEIC/.test(compressErr.message);
                    continue;
                }
                console.warn("Compression échouée, stockage de l'original:", compressErr);
                blobToStore = file;
            }

            await dbManager.putItem(previewImgId, blobToStore);

            // On utilise FileReader pour obtenir du Base64 (DataURL)
            const base64Data = await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onloadend = () => {
                    // medias.js:64 — `FileReader.result` est
                    // `string | ArrayBuffer | null` côté TS ; toujours une
                    // chaîne avec `readAsDataURL` (même précédent que
                    // `@pctac/utils.ts:67-73`), jamais emprunté en pratique.
                    const result = reader.result;
                    if (typeof result === 'string') {
                        resolve(result);
                    } else {
                        reject(new Error("FileReader n'a pas renvoyé de chaîne (readAsDataURL)."));
                    }
                };
                reader.onerror = reject;
                reader.readAsDataURL(blobToStore);
            });

            const interactiveItem = document.createElement('div');
            interactiveItem.className = 'image-preview-item draggable';
            interactiveItem.draggable = true;
            interactiveItem.id = previewImgId + "_item";

            const isEffrac = previewContainer.id.includes('effrac');

            interactiveItem.innerHTML = `
                            <img id="${previewImgId}" class="image-preview" src="${base64Data}" style="display:block;" data-annotations="[]" data-tools="[]" data-other-tools="">
                            <input type="text" class="photo-title-input" maxlength="${OI_PHOTO_CAPTION_MAX}" aria-label="Légende de la photo"
                                style="width: 100%; margin-top: 5px; background: var(--bg-interactive); border: 1px solid var(--border-color); color: var(--text-primary); border-radius: 4px; padding: 2px 5px; font-size: 0.8em;"
                                data-action="sync-dom-to-store">
                            <div style="display: flex; gap: 5px; margin-top: 5px;">
                                <button type="button" class="add-btn" style="background-color: var(--accent-blue); padding: 4px 8px;" data-action="annotate-photo" aria-label="Annoter la photo"><span class="material-symbols-outlined" style="font-size: 1.2em;">edit</span></button>
                                ${isEffrac ? `<button type="button" class="add-btn" style="background-color: var(--effraction-gold); padding: 4px 8px;" data-action="effraction-tools-photo" aria-label="Sélectionner les outils d'effraction"><span class="material-symbols-outlined" style="font-size: 1.2em;">hardware</span></button>` : ''}
                                <button type="button" class="remove-btn" style="padding: 4px 8px;" data-action="remove-photo" aria-label="Supprimer la photo">&times;</button>
                            </div>`;
            // Photo principale d'adversaire : jamais de légende (Nico 09-26).
            if (previewContainer.hasAttribute('data-no-caption')) interactiveItem.querySelector('.photo-title-input')?.remove();
            previewContainer.appendChild(interactiveItem);
            added++;
            addedIds.push(previewImgId);

        } catch (error) {
            console.error("Erreur lors du stockage de l'image (IndexedDB) - Persistance indisponible:", error);
            // OI3 — fail-loud : ne pas perdre une photo en silence. Un quota
            // plein a son propre message (cause distincte, action distincte).
            const quota = error instanceof DOMException
                && (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED');
            toast(quota
                ? `Stockage plein : la photo ${file.name} n'a pas été enregistrée. Exportez votre session puis supprimez des photos.`
                : "Échec d'enregistrement d'une photo (stockage saturé/indisponible). Exportez votre session puis réessayez.",
            { kind: 'error' });
        }
    }
    // A-MEDIA-01 : remplacer seulement après un ajout réussi, et rendre le
    // champ à son état d'origine si la confirmation de suppression est annulée.
    if (isSingle && added > 0) {
        for (const img of existingImages) {
            await removeImage(img.id, img.closest<HTMLElement>('.image-preview-item'));
            if (document.getElementById(img.id)) {
                for (const id of addedIds) {
                    document.getElementById(`${id}_item`)?.remove();
                    try { await dbManager.deleteItem(id); } catch { /* blobs orphelins tolérés */ }
                }
                added = 0;
                break;
            }
        }
    }
    // U26 — fin d'import : restauration + bilan unique.
    progressEl.remove();
    refreshCaptionPlaceholders(previewContainer);
    previewContainer.removeAttribute('aria-busy');
    if (added > 0) toast(`${added} photo${added > 1 ? 's' : ''} ajoutée${added > 1 ? 's' : ''}`, { kind: 'success' });
    if (overLimit > 0) {
        const max = previewContainer.dataset.maxPhotos;
        toast(added === 0
            ? `Champ plein (${max} photos au plus) : supprimez-en pour en ajouter.`
            : `Ce champ accepte ${max} photos au plus : ${overLimit} non ajoutée${overLimit > 1 ? 's' : ''}.`, { kind: 'error' });
    }
    if (refused.length) {
        const why = heicRefused
            ? 'Photo HEIC non convertible (hors ligne ?) ou image illisible.'
            : 'Image illisible ou format non pris en charge.';
        toast(`${refused.length > 1 ? `${refused.length} photos refusées` : 'Photo refusée'} : ${refused.join(', ')}. ${why}`, { kind: 'error', duration: 10000 });
    }
    syncAllThumbnails();
    window.syncDomToStore();
    return added;
}

// medias.js:28-100 — le sélecteur de fichiers garde son contrat ; le cœur est
// partagé avec le dépôt de fichiers (handleDroppedPhotoFiles ci-dessous).
export async function handleFileChange(
    input: HTMLInputElement,
    previewContainerId: string,
    isSingle: boolean,
): Promise<number> {
    // medias.js:29 — getElementById renvoie `HTMLElement | null` en TS strict ;
    // conteneur statique du gabarit, jamais absent en pratique (même précédent
    // que `articulation.ts`, cf. en-tête de ce fichier).
    const previewContainer = document.getElementById(previewContainerId);
    if (!previewContainer) return 0;

    // medias.js:40 — capture locale (`files`) : `HTMLInputElement.files` est
    // `FileList | null` côté TS, jamais gardé dans l'original.
    const files = Array.from(input.files ?? []);
    if (files.length === 0) {
        syncAllThumbnails();
        input.value = '';
        window.syncDomToStore();
        return 0;
    }

    input.disabled = true;
    try {
        return await importPhotoFiles(files, previewContainer, isSingle);
    } finally {
        input.disabled = false;
        input.value = '';
    }
}

/**
 * Dépôt de fichiers depuis le bureau sur un champ photo.
 *
 * Sûr en cas d'échec : refus explicites AVANT tout stockage (mauvais type,
 * fichier trop lourd), champ `single` traité comme tel, et quota IndexedDB
 * signalé sans ajouter de vignette ni toucher aux photos existantes.
 */
export async function handleDroppedPhotoFiles(
    files: readonly File[],
    previewContainer: HTMLElement,
): Promise<number> {
    if (files.length === 0) return 0;
    const single = previewContainer.dataset.isSingle === 'true' || previewContainer.classList.contains('single-photo');
    const accepted: File[] = [];
    const refused: Array<{ file: File; reason: string }> = [];
    for (const file of files) {
        if (!isPhotoFile(file)) {
            refused.push({ file, reason: 'format non pris en charge' });
            continue;
        }
        if (file.size > PHOTO_DROP_MAX_BYTES) {
            const mo = (file.size / (1024 * 1024)).toFixed(0);
            const maxMo = PHOTO_DROP_MAX_BYTES / (1024 * 1024);
            refused.push({ file, reason: `photo trop lourde (${mo} Mo, ${maxMo} Mo au plus)` });
            continue;
        }
        accepted.push(file);
    }
    if (single && accepted.length > 1) {
        toast(`Une seule photo acceptée dans ce champ : ${accepted.length - 1} ignorée${accepted.length > 2 ? 's' : ''}.`, { kind: 'error' });
        accepted.length = 1;
    }
    if (refused.length > 0) {
        const detail = refused.map((r) => `${r.file.name} (${r.reason})`).join(', ');
        toast(`${refused.length} fichier${refused.length > 1 ? 's' : ''} refusé${refused.length > 1 ? 's' : ''} : ${detail}.`, { kind: 'error', duration: 10000 });
    }
    if (accepted.length === 0) return 0;
    return importPhotoFiles(accepted, previewContainer, single);
}

/** Le glisser contient-il des fichiers (et non une vignette interne) ? */
function hasFilePayload(e: DragEvent): boolean {
    const types = e.dataTransfer?.types;
    if (!types) return false;
    return Array.from(types).includes('Files');
}

/** Champ photo sous la cible du drop (délégation : couvre les champs créés dynamiquement). */
function photoDropContainer(target: EventTarget | null): HTMLElement | null {
    return target instanceof Element ? target.closest<HTMLElement>('.image-preview-container') : null;
}

// Dépôt de fichiers (bureau -> champ photo), délégué au document : les
// conteneurs photo sont créés après le chargement (fiches adversaire, blocs
// d'articulation), un câblage statique au démarrage les manquerait.
document.addEventListener('dragover', (e) => {
    if (!hasFilePayload(e)) return;
    const container = photoDropContainer(e.target);
    if (!container) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    document.querySelectorAll('.photo-drop-target').forEach((el) => el.classList.remove('photo-drop-target'));
    container.classList.add('photo-drop-target');
});

document.addEventListener('dragleave', (e) => {
    if (!hasFilePayload(e)) return;
    const container = photoDropContainer(e.target);
    if (!container) return;
    const next = e.relatedTarget;
    if (!(next instanceof Node) || !container.contains(next)) container.classList.remove('photo-drop-target');
});

document.addEventListener('drop', (e) => {
    if (!hasFilePayload(e)) return;
    const container = photoDropContainer(e.target);
    document.querySelectorAll('.photo-drop-target').forEach((el) => el.classList.remove('photo-drop-target'));
    if (!container) return;
    e.preventDefault();
    const files = Array.from(e.dataTransfer?.files ?? []);
    void handleDroppedPhotoFiles(files, container);
});

// medias.js:107-127
export async function removeImage(imgId: string, itemElement: HTMLElement | null): Promise<void> {
    // U9 — suppression destructive : confirmation avant tout retrait.
    if (!(await confirmDialog({ message: 'Supprimer cette photo ?', confirmLabel: 'Supprimer', danger: true }))) return;
    try {
        // medias.js:110-112 — noUncheckedIndexedAccess : capture locale avant
        // lecture (même idiome qu'`init.ts` `dbManager.deleteItem` / `outils.ts`
        // `cleanupObjectUrls`), même condition qu'à l'origine.
        const cachedUrl = Store.state.objectUrlsCache[imgId];
        if (cachedUrl) {
            // Révocation de l'URL de l'objet et suppression du cache
            URL.revokeObjectURL(cachedUrl);
            delete Store.state.objectUrlsCache[imgId];
        }

        await dbManager.deleteItem(imgId);
        if (itemElement) itemElement.remove();
        syncAllThumbnails();
        window.syncDomToStore();
    } catch (error) {
        console.error("Erreur lors de la suppression de l'image:", error);
        // On n'alerte pas ici, car l'erreur pourrait être liée à IndexedDB,
        // mais on retire quand même l'élément de l'UI si possible.
        if (itemElement) itemElement.remove();
        syncAllThumbnails();
        window.syncDomToStore();
    }
}

// medias.js:129-157
export function syncAllThumbnails(): void {
    // Nettoyer UNIQUEMENT les conteneurs qui sont des cibles de synchronisation dans displayMap
    for (const previewId in displayMap) {
        const displayId = displayMap[previewId];
        if (displayId) {
            const displayContainer = document.getElementById(displayId);
            if (displayContainer) displayContainer.innerHTML = '';
        }
    }

    for (const previewId in displayMap) {
        const displayId = displayMap[previewId];
        if (!displayId) continue;

        const previewContainer = document.getElementById(previewId);
        const displayContainer = document.getElementById(displayId);

        if (previewContainer && displayContainer) {
            previewContainer.querySelectorAll<HTMLImageElement>('.image-preview-item img').forEach(previewImg => {
                const displayImg = document.createElement('img');
                displayImg.className = 'image-preview';
                // IMPORTANT: Utilisez toujours l'URL de l'objet du DOM, qui est l'URL de l'objet Blob
                displayImg.src = previewImg.src;
                displayImg.dataset.refId = previewImg.id;
                displayContainer.appendChild(displayImg);
            });
        }
    }
}

// medias.js:159-172
export async function handleCustomBackgroundChange(input: HTMLInputElement): Promise<void> {
    // medias.js:160 — noUncheckedIndexedAccess : capture locale avant lecture
    // (même idiome qu'ailleurs dans ce fichier), même condition
    // (`input.files && input.files[0]`) qu'à l'origine.
    const file = input.files?.[0];
    if (file) {
        try {
            // Ré-encodage canvas à l'ENTRÉE (audit PDF du 2026-09-25, F09) : ce
            // fond partait tel quel dans le PDF, EXIF et coordonnées GPS
            // compris. Il est refusé s'il n'est pas décodable — un fichier que
            // le PDF n'aurait jamais pu afficher.
            const fond = await reencodeSansExif(file);
            await dbManager.putItem('custom_pdf_background', fond);
            updateCustomBgPreview();
            toast("Fond personnalisé enregistré.", { kind: 'success' });
        } catch (e) {
            console.error(e);
            toast("Fond refusé : image illisible ou format non pris en charge.", { kind: 'error' });
        }
    }
    input.value = '';
}

// medias.js:174-182
export async function removeCustomBackground(): Promise<void> {
    try {
        await dbManager.deleteItem('custom_pdf_background');
        updateCustomBgPreview();
        toast("Fond personnalisé supprimé. Le fond par défaut sera utilisé.", { kind: 'success' });
    } catch (e) {
        console.error(e);
    }
}

// medias.js:184-208
export async function updateCustomBgPreview(): Promise<void> {
    const container = document.getElementById('custom_bg_preview_container');
    if (!container) return;
    container.innerHTML = '';
    try {
        const blob = await dbManager.getItem('custom_pdf_background');
        if (blob) {
            const base64Data = await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onloadend = () => {
                    // medias.js:193 — mêmes raisons qu'en :64 (cf. commentaire
                    // `handleFileChange`).
                    const result = reader.result;
                    if (typeof result === 'string') {
                        resolve(result);
                    } else {
                        reject(new Error("FileReader n'a pas renvoyé de chaîne (readAsDataURL)."));
                    }
                };
                reader.onerror = reject;
                reader.readAsDataURL(blob);
            });
            const img = document.createElement('img');
            img.src = base64Data;
            img.className = 'image-preview';
            img.style.maxWidth = '200px';
            container.appendChild(img);
        } else {
            container.innerHTML = '<p style="font-style:italic; color:var(--text-secondary);">Aucun fond personnalisé. Fond par défaut actif.</p>';
        }
    } catch (e) {
        console.error(e);
    }
}

// medias.js:103-105 — export des fonctions au scope global. L'original ne pose
// que 3 des 6 noms ICI (les 3 autres étaient déjà globales, déclarations de
// fonction hoistées en script classique) ; ce port pose LES 6, EN FIN DE
// MODULE, ordre du contrat `OiMediaGlobals` (cf. en-tête de ce fichier).
window.handleFileChange = handleFileChange;
window.removeImage = removeImage;
window.syncAllThumbnails = syncAllThumbnails;
window.handleCustomBackgroundChange = handleCustomBackgroundChange;
window.removeCustomBackground = removeCustomBackground;
window.updateCustomBgPreview = updateCustomBgPreview;
