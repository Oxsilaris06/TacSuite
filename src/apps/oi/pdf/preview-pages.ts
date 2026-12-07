/**
 * Pages de l'aperçu déjà dessinées, gardées d'un rendu à l'autre : une page
 * dont les opérations de dessin (texte, traits, couleurs, taille) n'ont pas
 * changé reprend son canvas au lieu d'être redessinée. Une page qui contient
 * une image est redessinée dès que les photos du PDF ont changé, car pdf.js
 * désigne une image par un identifiant, pas par son contenu.
 */

import type { PageViewport, PDFPageProxy } from 'pdfjs-dist';

type RasterPage = Pick<PDFPageProxy, 'view' | 'getOperatorList' | 'render'>;

const MAX_DEPTH = 6;
let unique = 0;
const cache = new Map<number, { signature: string; canvas: HTMLCanvasElement }>();

function serialize(value: unknown, depth: number): string {
    if (value === null || value === undefined) return '_';
    // pdf.js numérote chaque document chargé dans ses noms d'objets (`g_d3_f1`) : ce numéro ne dit rien du dessin.
    if (typeof value === 'string') return value.replace(/_d\d+_/g, '_d_');
    if (typeof value !== 'object') return String(value);
    // Trop profond pour être comparé en entier : signature unique, la page sera redessinée.
    if (depth > MAX_DEPTH) return `…${++unique}`;
    if (ArrayBuffer.isView(value)) return `[${Array.from(value as unknown as ArrayLike<number>).join(',')}]`;
    if (Array.isArray(value)) return `[${value.map((v) => serialize(v, depth + 1)).join(',')}]`;
    const record = value as Record<string, unknown>;
    if (typeof record['unicode'] === 'string') return `g${record['unicode']}:${String(record['width'])}`;
    return `{${Object.keys(record)
        .sort()
        .map((k) => `${k}=${serialize(record[k], depth + 1)}`)
        .join(';')}}`;
}

async function signatureOf(page: RasterPage, photosVersion: number, imageOps: ReadonlySet<number>): Promise<string> {
    const ops = await page.getOperatorList();
    const withImage = ops.fnArray.some((fn) => imageOps.has(fn));
    return `${page.view.join(',')}|${withImage ? photosVersion : '-'}|${ops.fnArray.join(',')}|${serialize(ops.argsArray, 0)}`;
}

/** Canvas de la page `pageNumber` au `viewport` demandé, repris si son dessin est inchangé et assez défini. */
export async function rasterPage(
    page: RasterPage,
    pageNumber: number,
    viewport: PageViewport,
    photosVersion: number,
    imageOps: ReadonlySet<number>,
): Promise<HTMLCanvasElement> {
    const signature = await signatureOf(page, photosVersion, imageOps);
    const width = Math.ceil(viewport.width);
    const kept = cache.get(pageNumber);
    if (kept && kept.signature === signature && kept.canvas.width >= width) return kept.canvas;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = Math.ceil(viewport.height);
    await page.render({ canvas, viewport }).promise;
    cache.set(pageNumber, { signature, canvas });
    return canvas;
}

/** Opérations pdf.js qui peignent une image. */
export function imageOpsOf(ops: Record<string, number>): ReadonlySet<number> {
    const names = [
        'paintImageXObject',
        'paintInlineImageXObject',
        'paintInlineImageXObjectGroup',
        'paintImageXObjectRepeat',
        'paintImageMaskXObject',
        'paintImageMaskXObjectGroup',
        'paintImageMaskXObjectRepeat',
        'paintSolidColorImageMask',
    ];
    return new Set(names.map((n) => ops[n]).filter((n): n is number => typeof n === 'number'));
}

/** Oublie les pages au-delà de `total` (document raccourci). */
export function forgetPagesAfter(total: number): void {
    for (const n of cache.keys()) if (n > total) cache.delete(n);
}
