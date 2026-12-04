/**
 * oi-medias.test.ts — Tests unitaires de `medias.ts` (P3.CONV, paquet
 * `oi-medias`, port de `modules/medias.js`, GStart-main, 283 LOC intégral).
 * Cf. SPEC-OI-CONVERSION.md §11.8, PAQUETS-OI.json (`oi-medias`).
 *
 * `Store` RÉEL (pas de double) : importé depuis `@oi/init.js`, même précédent
 * que `oi-articulation.test.ts` / `oi-outils.test.ts` — `Store.state.formData`
 * et `Store.state.objectUrlsCache` réinitialisés avant chaque test.
 *
 * `dbManager` MOCKÉ (`vi.spyOn` sur l'objet réel exporté par `@oi/init.js` —
 * MÊME référence que celle consommée par `medias.ts`, un import nommé d'objet
 * n'est pas une liaison ESM à part) : `putItem`/`getItem`/`deleteItem`
 * redirigés vers une `Map` en mémoire, jamais de vraie IndexedDB ouverte
 * (absente sous jsdom, règle commune §13.5).
 *
 * `compressImage` (`@oi/outils.js`) MOCKÉ via `vi.mock` + `vi.hoisted` : c'est
 * un import NOMMÉ de FONCTION (pas un objet/méthode), impossible à intercepter
 * par un simple `vi.spyOn` — même précédent que `pc-pdfexport.test.ts` pour
 * `@pctac/image-store.js`. Permet d'observer les PARAMÈTRES RELEVÉS DANS LA
 * SOURCE (`file, 0.95, 2560`, medias.js:50) sans dépendre de `canvas`/`Image`
 * (inertes sous jsdom) ni de la vraie compression.
 *
 * `input.files` : `FileList` n'a pas de constructeur public et `DataTransfer`
 * est absent de jsdom (précédent `oi-carto-panels-capture.test.ts`, en-tête) —
 * un `Object.defineProperty(input, 'files', { value: File[] })` suffit :
 * `medias.ts` ne lit que `.length` et itère (`Array.from`), jamais
 * `instanceof FileList`.
 *
 * `window.syncDomToStore`/`window.toast` stubbés (`vi.fn()`) : modules
 * consommateurs (`formulaires.ts`, `notifications.ts`) non chargés dans ce
 * test unitaire — RÈGLE D'OR §2.2, mêmes gardes que l'original (aucune pour
 * `syncDomToStore`, `typeof … === 'function'` pour `toast`).
 *
 * `alert` : absent sous jsdom (règle commune §13.5) → `vi.stubGlobal`.
 * `URL.revokeObjectURL` : RÉELLEMENT implémenté sous jsdom 30 (même précédent
 * que `oi-outils.test.ts:142`) → `vi.spyOn` direct, pas de stub nécessaire.
 *
 * Tests obligatoires (PAQUETS-OI.json id="oi-medias") :
 *  (a) upload d'un File factice → compressImage appelée avec (file, 0.95, 2560)
 *      puis dbManager.putItem appelée avec une clé `img_*`.
 *  (b) isSingle=true remplace la preview existante (DOM + suppression IndexedDB
 *      de l'ancienne clé) ; isSingle=false l'ajoute à côté (2 previews).
 *  (c) removeImage supprime l'entrée IndexedDB (dbManager mocké) ET l'élément
 *      DOM, et révoque l'URL d'objet mise en cache.
 *  (d) handleCustomBackgroundChange écrit sous 'custom_pdf_background'.
 *  (e) removeCustomBackground le supprime.
 *  (f) syncAllThumbnails ne jette pas sur un DOM vide.
 *
 * Couverture supplémentaire (invariant central du paquet, cf. routage Sonnet
 * PAQUETS-OI.json : « une erreur y est une perte de données silencieuse ») :
 *  (a2) échec de compression → repli sur le Blob original (medias.js:54-57).
 *  (a3) échec IndexedDB → toast fail-loud (« OI3 », medias.js:88-93).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { compressImageMock, reencodeSansExifMock } = vi.hoisted(() => ({
    // Signature volontairement non déclarée (params ignorés) : `vi.fn()`
    // capture les arguments d'appel réels indépendamment de l'arité de cette
    // implémentation, et un paramètre nommé mais inutilisé (même préfixé `_`)
    // est signalé par `@typescript-eslint/no-unused-vars` dès lors qu'AUCUN
    // paramètre suivant n'est utilisé (option par défaut `args: "after-used"`).
    compressImageMock: vi.fn(async (): Promise<ArrayBuffer> => new ArrayBuffer(8)),
    // Audit PDF F09 : le fond personnalisé est désormais ré-encodé AVANT d'être
    // stocké. Doublé renvoyant un Blob DISTINCT de l'entrée, pour prouver que
    // c'est bien sa sortie qui part en base et non le fichier choisi.
    reencodeSansExifMock: vi.fn(async (): Promise<Blob> => new Blob(['reencode-sans-exif'], { type: 'image/jpeg' })),
}));

vi.mock('@oi/outils.js', async (orig) => ({
    ...(await orig<typeof import('@oi/outils.js')>()),
    compressImage: compressImageMock,
    reencodeSansExif: reencodeSansExifMock,
}));

// `removeImage` demande désormais confirmation (quick win U9) : auto-confirmer sous jsdom.
// U19 — `toast` mocké aussi (système de toast unique, `@shared/feedback.js`).
const toastSpy = vi.hoisted(() => vi.fn());
vi.mock('@shared/feedback.js', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@shared/feedback.js')>()),
    confirmDialog: vi.fn(async () => true),
    toast: toastSpy,
}));

import { dbManager, Store } from '@oi/init.js';
import { OI_PHOTO_CAPTION_MAX } from '@oi/sections.js';
import {
    PHOTO_DROP_MAX_BYTES,
    handleCustomBackgroundChange,
    handleDroppedPhotoFiles,
    handleFileChange,
    removeCustomBackground,
    removeImage,
    syncAllThumbnails,
    updateCustomBgPreview,
} from '@oi/medias.js';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function byId<T extends HTMLElement>(id: string): T {
    const el = document.getElementById(id);
    if (!el) throw new Error(`#${id} introuvable dans le test`);
    return el as T;
}

function makeFile(name = 'photo.jpg', type = 'image/jpeg', content = 'fake-bytes'): File {
    return new File([content], name, { type });
}

/** cf. en-tête : `Object.defineProperty` remplace `DataTransfer`/`FileList`, absents de jsdom. */
function makeFileInput(files: File[]): HTMLInputElement {
    const input = document.createElement('input');
    input.type = 'file';
    Object.defineProperty(input, 'files', {
        value: files,
        writable: false,
        configurable: true,
    });
    document.body.appendChild(input);
    return input;
}

/** Conteneurs statiques réels de `displayMap` (medias.js:13-26), pour exercer `syncAllThumbnails`. */
function setupContainers(): void {
    document.body.innerHTML = `
        <div id="adversary_photo_preview_container"></div>
        <div id="adversary_photo_display"></div>
        <div id="custom_bg_preview_container"></div>
    `;
}

/** Double IndexedDB en mémoire (règle commune §13.5 : pas de vraie IndexedDB sous jsdom). */
const dbStore = new Map<string, Blob>();

beforeEach(() => {
    setupContainers();
    Store.state.formData = {};
    Store.state.objectUrlsCache = {};
    dbStore.clear();
    compressImageMock.mockClear();
    compressImageMock.mockImplementation(async () => new ArrayBuffer(8));

    vi.spyOn(dbManager, 'putItem').mockImplementation(async (key: string, blob: Blob) => {
        dbStore.set(key, blob);
    });
    vi.spyOn(dbManager, 'getItem').mockImplementation(async (key: string) => dbStore.get(key));
    vi.spyOn(dbManager, 'deleteItem').mockImplementation(async (key: string) => {
        dbStore.delete(key);
    });

    window.syncDomToStore = vi.fn();
    toastSpy.mockClear();
    vi.stubGlobal('alert', vi.fn());
});

afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

// ---------------------------------------------------------------------------
// (a) handleFileChange — upload, compression, stockage IndexedDB
// ---------------------------------------------------------------------------

describe('(a) handleFileChange — upload', () => {
    it('appelle compressImage(file, 0.95, 2560) puis dbManager.putItem avec une clé img_*', async () => {
        const file = makeFile();
        const input = makeFileInput([file]);

        await handleFileChange(input, 'adversary_photo_preview_container', false);

        expect(compressImageMock).toHaveBeenCalledTimes(1);
        expect(compressImageMock).toHaveBeenCalledWith(file, 0.95, 2560);

        expect(dbManager.putItem).toHaveBeenCalledTimes(1);
        const [key, blob] = vi.mocked(dbManager.putItem).mock.calls[0] as [string, Blob];
        expect(key).toMatch(/^img_/);
        expect(blob).toBeInstanceOf(Blob);
    });

    it('une capture de carte (fichier carte_…, carto/capture.ts) reçoit une clé img_plan_* : le PDF la met seule sur sa page (décision 44)', async () => {
        const input = makeFileInput([makeFile('carte_1727300000000.jpg')]);

        await handleFileChange(input, 'adversary_photo_preview_container', false);

        const [key] = vi.mocked(dbManager.putItem).mock.calls[0] as [string, Blob];
        expect(key).toMatch(/^img_plan_/);
    });

    it('ajoute une .image-preview-item dans le conteneur, réinitialise l’input et synchronise le Store', async () => {
        const input = makeFileInput([makeFile()]);

        await handleFileChange(input, 'adversary_photo_preview_container', false);

        const container = byId('adversary_photo_preview_container');
        const items = container.querySelectorAll('.image-preview-item');
        expect(items).toHaveLength(1);
        const img = items[0]?.querySelector<HTMLImageElement>('img.image-preview');
        expect(img).not.toBeNull();
        expect(img?.id).toMatch(/^img_/);
        expect(img?.src.startsWith('data:')).toBe(true);

        expect(input.value).toBe('');
        expect(window.syncDomToStore).toHaveBeenCalled();
    });

    it('(a2) repli sur le Blob original si compressImage échoue (medias.js:54-57)', async () => {
        const file = makeFile('boom.png', 'image/png');
        compressImageMock.mockRejectedValueOnce(new Error('compression échouée'));
        const input = makeFileInput([file]);

        await handleFileChange(input, 'adversary_photo_preview_container', false);

        expect(dbManager.putItem).toHaveBeenCalledTimes(1);
        const [, storedBlob] = vi.mocked(dbManager.putItem).mock.calls[0] as [string, Blob];
        // medias.js:56 : `blobToStore = file;` — le Blob stocké est l'objet
        // File d'origine (même référence), pas une recompression de repli.
        expect(storedBlob).toBe(file);
    });

    it('(a3) échec IndexedDB → toast fail-loud, sans jeter (medias.js:88-93, invariant « OI3 »)', async () => {
        vi.mocked(dbManager.putItem).mockRejectedValueOnce(new Error('quota dépassé'));
        const input = makeFileInput([makeFile()]);

        await expect(handleFileChange(input, 'adversary_photo_preview_container', false)).resolves.toBe(0);

        expect(toastSpy).toHaveBeenCalledWith(
            "Échec d'enregistrement d'une photo (stockage saturé/indisponible). Exportez votre session puis réessayez.",
            { kind: 'error' },
        );
        // Aucune vignette ajoutée pour ce fichier en échec.
        const container = byId('adversary_photo_preview_container');
        expect(container.querySelectorAll('.image-preview-item')).toHaveLength(0);
    });
});

// ---------------------------------------------------------------------------
// (b) isSingle : remplace vs ajoute
// ---------------------------------------------------------------------------

describe('(b) handleFileChange — isSingle remplace au lieu d’ajouter', () => {
    it('isSingle=true : la 2e sélection remplace la 1re (DOM à 1 item, ancienne clé supprimée d’IndexedDB)', async () => {
        const container = byId('adversary_photo_preview_container');

        await handleFileChange(makeFileInput([makeFile('a.jpg')]), 'adversary_photo_preview_container', true);
        expect(container.querySelectorAll('.image-preview-item')).toHaveLength(1);
        const firstId = container.querySelector<HTMLImageElement>('img.image-preview')?.id;
        expect(firstId).toBeDefined();

        await handleFileChange(makeFileInput([makeFile('b.jpg')]), 'adversary_photo_preview_container', true);

        const items = container.querySelectorAll('.image-preview-item');
        expect(items).toHaveLength(1);
        const secondId = container.querySelector<HTMLImageElement>('img.image-preview')?.id;
        expect(secondId).toBeDefined();
        expect(secondId).not.toBe(firstId);

        // L'ancienne image a bien été retirée d'IndexedDB via removeImage.
        expect(dbManager.deleteItem).toHaveBeenCalledWith(firstId);
        expect(dbStore.has(firstId as string)).toBe(false);
    });

    it('isSingle=false : la 2e sélection s’ajoute à côté (DOM à 2 items)', async () => {
        const container = byId('adversary_photo_preview_container');

        await handleFileChange(makeFileInput([makeFile('a.jpg')]), 'adversary_photo_preview_container', false);
        await handleFileChange(makeFileInput([makeFile('b.jpg')]), 'adversary_photo_preview_container', false);

        expect(container.querySelectorAll('.image-preview-item')).toHaveLength(2);
        expect(dbManager.deleteItem).not.toHaveBeenCalled();
    });
});

describe('handleFileChange — champ limité (data-max-photos, « Baptême terrain » : 2 photos)', () => {
    const limited = (): HTMLElement => {
        document.body.insertAdjacentHTML('beforeend', '<div id="bapt" data-max-photos="2"></div>');
        return byId('bapt');
    };

    it('champ plein : la photo est refusée, rien n’est stocké, le message le dit', async () => {
        const container = limited();
        await handleFileChange(makeFileInput([makeFile('a.jpg'), makeFile('b.jpg')]), 'bapt', false);
        toastSpy.mockClear();
        vi.mocked(dbManager.putItem).mockClear();

        const added = await handleFileChange(makeFileInput([makeFile('c.jpg')]), 'bapt', false);

        expect(added).toBe(0);
        expect(container.querySelectorAll('.image-preview-item')).toHaveLength(2);
        expect(dbManager.putItem).not.toHaveBeenCalled();
        expect(toastSpy).toHaveBeenCalledWith(expect.stringMatching(/Champ plein \(2 photos au plus\)/), { kind: 'error' });
    });

    it('trois photos choisies d’un coup dans un champ vide : les deux premières entrent, la troisième est refusée', async () => {
        const container = limited();

        const added = await handleFileChange(makeFileInput([makeFile('a.jpg'), makeFile('b.jpg'), makeFile('c.jpg')]), 'bapt', false);

        expect(added).toBe(2);
        expect(container.querySelectorAll('.image-preview-item')).toHaveLength(2);
        expect(dbManager.putItem).toHaveBeenCalledTimes(2);
        expect(toastSpy).toHaveBeenCalledWith(expect.stringMatching(/2 photos au plus.*1 non ajoutée/), { kind: 'error' });
    });

    it('une photo illisible ne prend pas la place d’une photo valide', async () => {
        const container = limited();
        const decodeError = Object.assign(new Error('illisible'), { name: 'ImageDecodeError' });
        compressImageMock.mockImplementationOnce(async () => { throw decodeError; });

        const added = await handleFileChange(makeFileInput([makeFile('bad.jpg'), makeFile('a.jpg'), makeFile('b.jpg')]), 'bapt', false);

        expect(added).toBe(2);
        expect(container.querySelectorAll('.image-preview-item')).toHaveLength(2);
        expect(toastSpy).not.toHaveBeenCalledWith(expect.stringMatching(/non ajoutée/), expect.anything());
    });

    it('légende : saisie bornée à la limite du PDF, nom par défaut « champ (rang/total) » affiché', async () => {
        document.body.insertAdjacentHTML('beforeend', '<div id="photo_container_bapteme_terrain_preview_container" data-max-photos="2"></div>');
        await handleFileChange(makeFileInput([makeFile('a.jpg'), makeFile('b.jpg')]), 'photo_container_bapteme_terrain_preview_container', false);

        const inputs = Array.from(document.querySelectorAll<HTMLInputElement>('#photo_container_bapteme_terrain_preview_container .photo-title-input'));
        expect(inputs.map((i) => i.maxLength)).toEqual([OI_PHOTO_CAPTION_MAX, OI_PHOTO_CAPTION_MAX]);
        expect(inputs.map((i) => i.placeholder)).toEqual(['Baptême terrain (1/2)', 'Baptême terrain (2/2)']);
    });

    it('champ sans légende (photo principale d’adversaire) : aucun champ de légende', async () => {
        document.body.insertAdjacentHTML('beforeend', '<div id="photo_main_a1" data-no-caption></div>');
        await handleFileChange(makeFileInput([makeFile('a.jpg')]), 'photo_main_a1', true);
        expect(document.querySelectorAll('#photo_main_a1 .image-preview')).toHaveLength(1);
        expect(document.querySelectorAll('#photo_main_a1 .photo-title-input')).toHaveLength(0);
    });

    it('un champ sans limite reçoit toutes les photos', async () => {
        const added = await handleFileChange(makeFileInput([makeFile('a.jpg'), makeFile('b.jpg'), makeFile('c.jpg')]), 'adversary_photo_preview_container', false);
        expect(added).toBe(3);
    });
});

// ---------------------------------------------------------------------------
// (c) removeImage
// ---------------------------------------------------------------------------

describe('(c) removeImage', () => {
    it('supprime l’entrée IndexedDB, l’élément DOM, et révoque l’URL d’objet mise en cache', async () => {
        dbStore.set('img_del_1', new Blob(['x']));
        Store.state.objectUrlsCache['img_del_1'] = 'blob:mock-url-1';

        const container = byId('adversary_photo_preview_container');
        const item = document.createElement('div');
        item.className = 'image-preview-item';
        item.innerHTML = '<img id="img_del_1" class="image-preview">';
        container.appendChild(item);

        const revokeSpy = vi.spyOn(URL, 'revokeObjectURL');

        await removeImage('img_del_1', item);

        expect(dbManager.deleteItem).toHaveBeenCalledWith('img_del_1');
        expect(dbStore.has('img_del_1')).toBe(false);
        expect(document.getElementById('img_del_1')).toBeNull();
        expect(container.contains(item)).toBe(false);
        expect(revokeSpy).toHaveBeenCalledWith('blob:mock-url-1');
        expect(Store.state.objectUrlsCache['img_del_1']).toBeUndefined();
        expect(window.syncDomToStore).toHaveBeenCalled();
    });

    it('itemElement=null (medias.js:35, .closest peut renvoyer null) : ne jette pas, supprime quand même d’IndexedDB', async () => {
        dbStore.set('img_del_2', new Blob(['x']));

        await expect(removeImage('img_del_2', null)).resolves.toBeUndefined();

        expect(dbManager.deleteItem).toHaveBeenCalledWith('img_del_2');
        expect(dbStore.has('img_del_2')).toBe(false);
    });

    it('échec dbManager.deleteItem : retire quand même l’élément DOM (medias.js:119-126, catch)', async () => {
        vi.mocked(dbManager.deleteItem).mockRejectedValueOnce(new Error('IDB indisponible'));
        const container = byId('adversary_photo_preview_container');
        const item = document.createElement('div');
        item.className = 'image-preview-item';
        container.appendChild(item);

        await expect(removeImage('img_missing', item)).resolves.toBeUndefined();

        expect(container.contains(item)).toBe(false);
    });
});

// ---------------------------------------------------------------------------
// (d)/(e) fond PDF personnalisé
// ---------------------------------------------------------------------------

describe('(d) handleCustomBackgroundChange', () => {
    it('ré-encode le fond puis l’écrit sous la clé custom_pdf_background et rafraîchit l’aperçu', async () => {
        const file = makeFile('fond.png', 'image/png');
        const input = makeFileInput([file]);

        await handleCustomBackgroundChange(input);

        // Audit PDF F09 : le fond est ré-encodé par canvas AVANT d'être stocké
        // (il partait sinon tel quel dans le PDF, EXIF et coordonnées GPS
        // comprises) — c'est la SORTIE du ré-encodage qui part en base, pas le
        // fichier choisi par l'utilisateur.
        expect(reencodeSansExifMock).toHaveBeenCalledWith(file);
        const stocke = dbStore.get('custom_pdf_background');
        expect(stocke).not.toBe(file);
        expect(dbManager.putItem).toHaveBeenCalledWith('custom_pdf_background', stocke);
        expect(input.value).toBe('');

        // medias.js:164 — `updateCustomBgPreview()` est appelée SANS `await`
        // (fire-and-forget, iso-comportement) : sa propre lecture IndexedDB +
        // FileReader peut encore être en vol quand `handleCustomBackgroundChange`
        // résout déjà — `vi.waitFor` attend la mise à jour DOM asynchrone
        // (même précédent que `pm-geo.test.ts`), sans changer le comportement
        // testé.
        const preview = byId('custom_bg_preview_container');
        await vi.waitFor(() => {
            if (!preview.querySelector('img.image-preview')) {
                throw new Error('aperçu du fond personnalisé pas encore rendu');
            }
        });
    });

    it('aucun fichier sélectionné : n’écrit rien dans IndexedDB', async () => {
        const input = makeFileInput([]);

        await handleCustomBackgroundChange(input);

        expect(dbManager.putItem).not.toHaveBeenCalled();
    });
});

describe('(e) removeCustomBackground', () => {
    it('supprime la clé custom_pdf_background et rafraîchit l’aperçu (message par défaut)', async () => {
        dbStore.set('custom_pdf_background', new Blob(['bg']));

        await removeCustomBackground();

        expect(dbManager.deleteItem).toHaveBeenCalledWith('custom_pdf_background');
        expect(dbStore.has('custom_pdf_background')).toBe(false);

        // medias.js:177 — même fire-and-forget que (d) : `vi.waitFor` attend le
        // rendu asynchrone du message par défaut.
        const preview = byId('custom_bg_preview_container');
        await vi.waitFor(() => {
            if (!preview.textContent?.includes('Aucun fond personnalisé')) {
                throw new Error('message par défaut pas encore rendu');
            }
        });
    });
});

describe('updateCustomBgPreview', () => {
    it('conteneur absent du DOM : ne jette pas (retour anticipé, medias.js:186)', async () => {
        document.body.innerHTML = '';
        await expect(updateCustomBgPreview()).resolves.toBeUndefined();
    });
});

// ---------------------------------------------------------------------------
// (f) syncAllThumbnails
// ---------------------------------------------------------------------------

describe('(f) syncAllThumbnails', () => {
    it('ne jette pas sur un DOM vide (aucun conteneur de displayMap présent)', () => {
        document.body.innerHTML = '';
        expect(() => syncAllThumbnails()).not.toThrow();
    });

    it('mire les vignettes du conteneur preview vers son conteneur display (medias.js:139-156)', async () => {
        await handleFileChange(makeFileInput([makeFile()]), 'adversary_photo_preview_container', false);

        const display = byId('adversary_photo_display');
        const previewImg = byId('adversary_photo_preview_container').querySelector<HTMLImageElement>(
            'img.image-preview',
        );
        expect(previewImg).not.toBeNull();

        const mirrored = display.querySelector<HTMLImageElement>('img.image-preview');
        expect(mirrored).not.toBeNull();
        expect(mirrored?.dataset.refId).toBe(previewImg?.id);
        expect(mirrored?.src).toBe(previewImg?.src);
    });
});


// ---------------------------------------------------------------------------
// (g) Dépôt de fichiers photo (drag & drop depuis le bureau)
// ---------------------------------------------------------------------------

/** Événement `drop` minimal : jsdom n'a ni DragEvent ni DataTransfer. */
function dropEvent(files: File[]): Event {
    const evt = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(evt, 'dataTransfer', {
        value: { files, types: ['Files'] },
        configurable: true,
    });
    return evt;
}

describe('(g) dépôt de photos — sûr en cas d’échec', () => {
    function dropField(): HTMLElement {
        document.body.innerHTML = '<div id="drop_field" class="image-preview-container" data-is-single="false"></div>';
        return byId('drop_field');
    }

    it('importe une image déposée sur le champ (même pipeline que le sélecteur)', async () => {
        const container = dropField();
        const added = await handleDroppedPhotoFiles([makeFile('drop.jpg')], container);

        expect(added).toBe(1);
        expect(compressImageMock).toHaveBeenCalledTimes(1);
        expect(dbManager.putItem).toHaveBeenCalledTimes(1);
        expect(container.querySelectorAll('.image-preview-item')).toHaveLength(1);
    });

    it('refuse un fichier non image, sans rien stocker ni casser l’état', async () => {
        const container = dropField();
        const added = await handleDroppedPhotoFiles([makeFile('notes.txt', 'text/plain')], container);

        expect(added).toBe(0);
        expect(compressImageMock).not.toHaveBeenCalled();
        expect(dbManager.putItem).not.toHaveBeenCalled();
        expect(container.querySelectorAll('.image-preview-item')).toHaveLength(0);
        expect(toastSpy.mock.calls.some(([msg]) => String(msg).includes('notes.txt'))).toBe(true);
    });

    it('refuse un fichier trop lourd AVANT de le décoder (message clair)', async () => {
        const container = dropField();
        const huge = makeFile('enorme.jpg');
        Object.defineProperty(huge, 'size', { value: PHOTO_DROP_MAX_BYTES + 1 });

        const added = await handleDroppedPhotoFiles([huge], container);

        expect(added).toBe(0);
        expect(compressImageMock).not.toHaveBeenCalled();
        expect(dbManager.putItem).not.toHaveBeenCalled();
        expect(toastSpy.mock.calls.some(([msg]) => String(msg).includes('trop lourde'))).toBe(true);
        expect(toastSpy.mock.calls.some(([msg]) => String(msg).includes('enorme.jpg'))).toBe(true);
    });

    it('quota de stockage : message clair, aucune vignette, photos existantes intactes', async () => {
        const container = dropField();
        const existing = document.createElement('div');
        existing.className = 'image-preview-item';
        existing.id = 'existing_item';
        existing.innerHTML = '<img id="existing" class="image-preview">';
        container.appendChild(existing);
        vi.mocked(dbManager.putItem).mockRejectedValueOnce(new DOMException('quota', 'QuotaExceededError'));

        const added = await handleDroppedPhotoFiles([makeFile('quota.jpg')], container);

        expect(added).toBe(0);
        expect(container.querySelectorAll('.image-preview-item')).toHaveLength(1);
        expect(container.querySelector('#existing_item')).not.toBeNull();
        expect(toastSpy.mock.calls.some(([msg]) => String(msg).includes('Stockage plein'))).toBe(true);
    });

    it('un drop sur un champ photo déclenche l’import (écouteur délégué)', async () => {
        const container = dropField();
        container.dispatchEvent(dropEvent([makeFile('delegue.jpg')]));

        await vi.waitFor(() => {
            expect(container.querySelectorAll('.image-preview-item')).toHaveLength(1);
        });
    });

    it('un drop hors champ photo (abandon) ne stocke rien', async () => {
        document.body.innerHTML = '<div id="hors_champ">hors champ</div>';
        document.getElementById('hors_champ')?.dispatchEvent(dropEvent([makeFile('abandon.jpg')]));

        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(dbManager.putItem).not.toHaveBeenCalled();
    });
});
