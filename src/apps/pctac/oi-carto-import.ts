/**
 * oi-carto-import.ts — Conversion de la carto de l'OI (épingles et dessins)
 * en points et formes du plan PC-Tac.
 *
 * Module pur : aucune carte, aucun stockage. Toute valeur venue de l'archive
 * passe par les gardes du plan (`pin-safe.ts`) ; une entrée illisible est
 * écartée plutôt que réparée.
 */

import type { LngLatTuple, PlanPin, PlanShape, PlanShapeType } from '@pctac/planmap/types.js';
import { safePinColor, safePinIcon } from '@pctac/planmap/pin-safe.js';

export const OI_CARTO_ID_PREFIX = 'oi_';

const KIND_ICONS: Record<string, string> = {
    member: 'person',
    cyno: 'pets',
    rame_vl: 'local_taxi',
    vl_target: 'directions_car',
    rassemblement: 'groups',
};

const SHAPE_TYPES: readonly PlanShapeType[] = ['line', 'rectangle', 'circle', 'text', 'measure', 'measure-rings'];
const SAFE_ID = /^[A-Za-z0-9_-]{1,80}$/;

function isLngLat(v: unknown): v is LngLatTuple {
    return Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number' && Number.isFinite(n));
}

function text(v: unknown, max = 200): string | undefined {
    return typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined;
}

function finite(v: unknown): number | undefined {
    return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
}

function oiId(v: unknown): string | null {
    return typeof v === 'string' && SAFE_ID.test(v) ? OI_CARTO_ID_PREFIX + v : null;
}

/** Épingle de l'OI → point du plan ; `null` si l'épingle est inexploitable. */
export function oiPinToPlan(raw: unknown): PlanPin | null {
    if (!raw || typeof raw !== 'object') return null;
    const p = raw as Record<string, unknown>;
    const id = oiId(p.id);
    const lng = finite(p.lng), lat = finite(p.lat);
    if (!id || lng === undefined || lat === undefined) return null;
    const kind = typeof p.kind === 'string' ? p.kind : '';
    const pin: PlanPin = {
        id, lng, lat,
        label: text(p.label) ?? text(p.memberTri) ?? 'OI',
        color: safePinColor(typeof p.color === 'string' ? p.color : undefined),
    };
    const icon = safePinIcon(p.icon) ?? safePinIcon(KIND_ICONS[kind]);
    if (icon) pin.icon = icon;
    const note = text(p.text, 500);
    if (note) pin.text = note;
    if (p.locked === true) pin.locked = true;
    return pin;
}

/** Dessin de l'OI → forme du plan ; `null` si le dessin est inexploitable. */
export function oiShapeToPlan(raw: unknown): PlanShape | null {
    if (!raw || typeof raw !== 'object') return null;
    const s = raw as Record<string, unknown>;
    const id = oiId(s.id);
    const type = SHAPE_TYPES.find((t) => t === s.type);
    if (!id || !type) return null;
    const coords = Array.isArray(s.coords) ? s.coords.filter(isLngLat) : [];
    const shape: PlanShape = { id, type, color: safePinColor(typeof s.color === 'string' ? s.color : undefined), coords };
    if (isLngLat(s.center)) shape.center = s.center;
    if (isLngLat(s.edge)) shape.edge = s.edge;
    const centred = type === 'circle' || type === 'measure-rings';
    if (centred ? !shape.center : coords.length === 0) return null;
    const label = text(s.text, 500);
    if (label) shape.text = label;
    if (typeof s.textColor === 'string') shape.textColor = safePinColor(s.textColor);
    const fontSize = finite(s.fontSize);
    if (fontSize !== undefined && fontSize > 0 && fontSize <= 200) shape.fontSize = fontSize;
    const totalM = finite(s.totalM);
    if (totalM !== undefined) shape.totalM = totalM;
    if (Array.isArray(s.rings)) {
        shape.rings = s.rings.flatMap((r) => {
            const ring = r as { radiusM?: unknown; coords?: unknown } | null;
            const radiusM = finite(ring?.radiusM);
            const rc = Array.isArray(ring?.coords) ? ring.coords.filter(isLngLat) : [];
            return radiusM !== undefined && rc.length ? [{ radiusM, coords: rc }] : [];
        });
    }
    if (s.locked === true) shape.locked = true;
    return shape;
}

/**
 * Remplace dans `current` les éléments issus d'un import d'OI précédent par
 * `incoming` : un réimport ne double rien, et ce qui a été posé au PC reste.
 */
export function mergeOiCarto<T extends { id: string }>(current: readonly T[], incoming: readonly T[]): T[] {
    const ids = new Set(incoming.map((x) => x.id));
    return [...current.filter((x) => !ids.has(x.id)), ...incoming];
}

const OI_HIDDEN_KEY = 'pcTacOiLayerHidden';

/** Calque « OI » masqué sur le plan (choix retenu par le navigateur). */
export function isOiHidden(): boolean {
    try { return localStorage.getItem(OI_HIDDEN_KEY) === '1'; } catch { return false; }
}

export function setOiHidden(hidden: boolean): void {
    try { localStorage.setItem(OI_HIDDEN_KEY, hidden ? '1' : '0'); } catch { /* choix non retenu, sans effet sur les données */ }
}

/** Éléments à dessiner : ceux de l'OI disparaissent quand le calque est masqué. */
export function visibleCarto<T extends { id: string }>(list: readonly T[]): T[] {
    return isOiHidden() ? list.filter((x) => !x.id.startsWith(OI_CARTO_ID_PREFIX)) : [...list];
}
