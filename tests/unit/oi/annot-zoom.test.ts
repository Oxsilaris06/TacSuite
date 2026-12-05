import { describe, expect, it } from 'vitest';
import { clampZoom, zoomAt, MAX_ZOOM, MIN_ZOOM } from '@oi/annot-zoom.js';

describe('zoomAt', () => {
    it('garde fixe le point visé', () => {
        const v0 = { z: 1, tx: 10, ty: -20 };
        const px = 100, py = 50;
        const local = { x: (px - v0.tx) / v0.z, y: (py - v0.ty) / v0.z };
        const v1 = zoomAt(v0, 2, px, py);
        expect(v1.z).toBe(2);
        expect(v1.tx + v1.z * local.x).toBeCloseTo(px);
        expect(v1.ty + v1.z * local.y).toBeCloseTo(py);
    });
    it('borne le zoom et ne bouge pas quand il est déjà au bord', () => {
        const v = { z: MAX_ZOOM, tx: 5, ty: 5 };
        expect(zoomAt(v, 3, 40, 40)).toEqual(v);
        expect(clampZoom(0)).toBe(MIN_ZOOM);
        expect(clampZoom(Number.NaN)).toBe(1);
    });
});
