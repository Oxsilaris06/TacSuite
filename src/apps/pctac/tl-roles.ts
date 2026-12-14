/**
 * tl-roles.ts — Cellule et fonctions d'un opérateur Tchap, sur le modèle du
 * PATRACDVR de l'OI : une cellule (India n, AO n, Effrac, Sans) et une liste
 * de fonctions séparées par « , ».
 */

export interface TlRole {
    fonction?: string | null | undefined;
    cellule?: string | null | undefined;
}

const SEP = ', ';
const CELL_ORDER = ['India', 'AO', 'Effrac'];

export function cellOf(a: TlRole | undefined): string {
    return a?.cellule || 'Sans';
}

function cellRank(key: string): number {
    if (key === 'Sans') return 99;
    const i = CELL_ORDER.findIndex((p) => key.startsWith(p));
    return i < 0 ? CELL_ORDER.length : i;
}

export function compareCellules(x: string, y: string): number {
    return (cellRank(x) - cellRank(y)) || x.localeCompare(y, 'fr', { numeric: true });
}

export function fonctionList(fonction: string | null | undefined): string[] {
    return (fonction || '').split(',').map((f) => f.trim()).filter((f) => f && f !== 'Sans');
}

export function primaryFonction(fonction: string | null | undefined): string | null {
    return fonctionList(fonction)[0] ?? null;
}

export function toggleFonction(fonction: string | null | undefined, f: string): string | null {
    const list = fonctionList(fonction);
    const next = list.includes(f) ? list.filter((x) => x !== f) : [...list, f];
    return next.length ? next.join(SEP) : null;
}
