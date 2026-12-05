export interface ZoomView { z: number; tx: number; ty: number }

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 5;

export function clampZoom(z: number): number {
    if (!Number.isFinite(z)) return 1;
    return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));
}

/** `px`, `py` : point visé, relatif au centre de mise en page du canvas. */
export function zoomAt(v: ZoomView, factor: number, px: number, py: number): ZoomView {
    const z = clampZoom(v.z * factor);
    if (z === v.z) return v;
    const k = z / v.z;
    return { z, tx: px - (px - v.tx) * k, ty: py - (py - v.ty) * k };
}
