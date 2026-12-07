/**
 * Dimensions d'une image lues dans son en-tête, sans la décoder : une photo
 * piégée de quelques Ko peut déclarer 60 000 × 60 000 pixels, et son décodage
 * (canvas, createImageBitmap) fait planter l'onglet. Formats lus : JPEG, PNG,
 * GIF, WebP, BMP. Tout autre format est refusé.
 */

/** Plafond de pixels d'une image décodée : 64 Mpx, soit 256 Mo une fois décodée. */
export const MAX_IMAGE_PIXELS = 64 * 1024 * 1024;
/** Plus grand côté accepté : limite de canvas des navigateurs mobiles. */
export const MAX_IMAGE_SIDE = 16384;

export interface ImageSize {
    width: number;
    height: number;
}

function be16(b: Uint8Array, i: number): number {
    return ((b[i] ?? 0) << 8) | (b[i + 1] ?? 0);
}
function be32(b: Uint8Array, i: number): number {
    return (be16(b, i) * 65536 + be16(b, i + 2)) >>> 0;
}
function le16(b: Uint8Array, i: number): number {
    return (b[i] ?? 0) | ((b[i + 1] ?? 0) << 8);
}
function le24(b: Uint8Array, i: number): number {
    return le16(b, i) | ((b[i + 2] ?? 0) << 16);
}
function le32s(b: Uint8Array, i: number): number {
    return le16(b, i) | (le16(b, i + 2) << 16);
}
function ascii(b: Uint8Array, i: number, text: string): boolean {
    for (let k = 0; k < text.length; k++) if (b[i + k] !== text.charCodeAt(k)) return false;
    return true;
}

function jpegSize(b: Uint8Array): ImageSize | null {
    let i = 2;
    while (i + 3 < b.length) {
        if (b[i] !== 0xff) return null;
        const marker = b[i + 1] ?? 0;
        if (marker === 0xff) {
            i++;
            continue;
        }
        if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
            i += 2;
            continue;
        }
        const isFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
        if (isFrame) return i + 8 < b.length ? { width: be16(b, i + 7), height: be16(b, i + 5) } : null;
        const length = be16(b, i + 2);
        if (length < 2) return null;
        i += 2 + length;
    }
    return null;
}

function webpSize(b: Uint8Array): ImageSize | null {
    if (ascii(b, 12, 'VP8X') && b.length >= 30) return { width: le24(b, 24) + 1, height: le24(b, 27) + 1 };
    if (ascii(b, 12, 'VP8L') && b.length >= 25) {
        const bits = le32s(b, 21);
        return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
    }
    if (ascii(b, 12, 'VP8 ') && b.length >= 30) return { width: le16(b, 26) & 0x3fff, height: le16(b, 28) & 0x3fff };
    return null;
}

function bmpSize(b: Uint8Array): ImageSize | null {
    if (b.length < 26) return null;
    if (le32s(b, 14) === 12) return { width: le16(b, 18), height: le16(b, 20) };
    return { width: Math.abs(le32s(b, 18)), height: Math.abs(le32s(b, 22)) };
}

/** Dimensions déclarées par l'en-tête, ou `null` (format inconnu, en-tête tronqué). */
export function imageDimensions(bytes: Uint8Array): ImageSize | null {
    const b = bytes;
    if (b[0] === 0xff && b[1] === 0xd8) return jpegSize(b);
    if (b.length >= 24 && b[0] === 0x89 && ascii(b, 1, 'PNG') && ascii(b, 12, 'IHDR')) return { width: be32(b, 16), height: be32(b, 20) };
    if (b.length >= 10 && ascii(b, 0, 'GIF8')) return { width: le16(b, 6), height: le16(b, 8) };
    if (ascii(b, 0, 'RIFF') && ascii(b, 8, 'WEBP')) return webpSize(b);
    if (ascii(b, 0, 'BM')) return bmpSize(b);
    return null;
}

/** Vrai si l'image peut être décodée sans risque : format lu, dimensions non nulles et sous les plafonds. */
export function imageWithinLimits(bytes: Uint8Array): boolean {
    const size = imageDimensions(bytes);
    if (!size || size.width <= 0 || size.height <= 0) return false;
    return size.width <= MAX_IMAGE_SIDE && size.height <= MAX_IMAGE_SIDE && size.width * size.height <= MAX_IMAGE_PIXELS;
}

/** L'en-tête JPEG peut suivre de longs segments EXIF : on lit d'abord ce début, le fichier entier seulement s'il ne suffit pas. */
const HEAD_BYTES = 256 * 1024;

/** `imageWithinLimits` appliqué à un Blob, sans le décoder. */
export async function blobWithinLimits(blob: Blob): Promise<boolean> {
    const head = new Uint8Array(await blob.slice(0, HEAD_BYTES).arrayBuffer());
    if (imageDimensions(head) || blob.size <= HEAD_BYTES) return imageWithinLimits(head);
    return imageWithinLimits(new Uint8Array(await blob.arrayBuffer()));
}

/** Assez de base64 pour couvrir `HEAD_BYTES` octets (multiple de 4). */
const HEAD_B64 = Math.ceil(HEAD_BYTES / 3) * 4;

function base64Bytes(b64: string): Uint8Array | null {
    try {
        return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    } catch {
        return null;
    }
}

/** `imageWithinLimits` appliqué à un data URL base64, sans le décoder. */
export function dataUrlWithinLimits(dataUrl: string): boolean {
    const comma = dataUrl.indexOf(',');
    if (comma < 0 || !/;base64$/i.test(dataUrl.slice(0, comma))) return false;
    const b64 = dataUrl.slice(comma + 1).replace(/=+$/, '');
    const head = base64Bytes(b64.slice(0, HEAD_B64 - (HEAD_B64 % 4)));
    if (head && (imageDimensions(head) || b64.length <= HEAD_B64)) return imageWithinLimits(head);
    const all = base64Bytes(b64);
    return all !== null && imageWithinLimits(all);
}

/** Vrai si un Blob ou un data URL d'image peut être décodé sans risque. */
export async function sourceWithinLimits(source: Blob | string): Promise<boolean> {
    return typeof source === 'string' ? dataUrlWithinLimits(source) : blobWithinLimits(source);
}
