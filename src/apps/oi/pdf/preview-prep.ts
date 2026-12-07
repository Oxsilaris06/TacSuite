/**
 * PDF de l'OI déjà construit, réutilisé tant que ses entrées sont identiques :
 * données du formulaire, photos, thème, format et sortie. Les entrées sont
 * comparées en entier (aucune empreinte, donc aucune collision possible).
 * La promesse est partagée : l'aperçu et sa préparation en arrière-plan ne
 * construisent jamais deux fois le même PDF.
 */

import type { OiPdfCollectedData } from '@shared/types/contracts.js';
import type { PdfSortie } from '@shared/pdf-options.js';
import type { OiPdfFormat } from '@oi/pdf/theme.js';

export interface PrepOptions {
    format: OiPdfFormat;
    sortie: PdfSortie;
}

type BuildBlob = (data: OiPdfCollectedData, opts: PrepOptions) => Promise<Blob>;

interface Inputs {
    formDataJson: string;
    photos: Record<string, string>;
    isDark: boolean;
    format: OiPdfFormat;
    sortie: PdfSortie;
}

let prepared: { inputs: Inputs; blob: Promise<Blob> } | null = null;
let lastPhotos: Record<string, string> | null = null;
let version = 0;
let unknown = 0;
const blobVersions = new WeakMap<Blob, number>();

function samePhotos(a: Record<string, string>, b: Record<string, string>): boolean {
    const keys = Object.keys(a);
    if (keys.length !== Object.keys(b).length) return false;
    return keys.every((k) => Object.prototype.hasOwnProperty.call(b, k) && a[k] === b[k]);
}

function sameInputs(a: Inputs, b: Inputs): boolean {
    return (
        a.format === b.format &&
        a.sortie === b.sortie &&
        a.isDark === b.isDark &&
        a.formDataJson === b.formDataJson &&
        samePhotos(a.photos, b.photos)
    );
}

/** Change dès qu'une photo diffère de la construction précédente : une page à image doit alors être redessinée. */
export function photosVersion(): number {
    return version;
}

/** Version des photos d'un PDF préparé ici ; un PDF venu d'ailleurs reçoit une version neuve (tout redessiné). */
export function blobPhotosVersion(blob: Blob): number {
    return blobVersions.get(blob) ?? -++unknown;
}

export function preparedBlob(data: OiPdfCollectedData, opts: PrepOptions, build: BuildBlob): Promise<Blob> {
    const inputs: Inputs = {
        formDataJson: JSON.stringify(data.formData),
        photos: data.photosBase64,
        isDark: data.isDark,
        format: opts.format,
        sortie: opts.sortie,
    };
    if (prepared && sameInputs(prepared.inputs, inputs)) return prepared.blob;
    if (!lastPhotos || !samePhotos(lastPhotos, inputs.photos)) version++;
    lastPhotos = inputs.photos;
    const builtWith = version;
    const blob = build(data, opts);
    blob.then((b) => blobVersions.set(b, builtWith), () => undefined);
    const entry = { inputs, blob };
    prepared = entry;
    blob.catch(() => {
        if (prepared === entry) prepared = null;
    });
    return blob;
}
