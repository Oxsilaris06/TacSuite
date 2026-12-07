import { describe, expect, it } from 'vitest';
import { autoScrollStep } from '@oi/drag-autoscroll.js';

describe('autoScrollStep', () => {
    it('ne défile pas au milieu de l’écran', () => {
        expect(autoScrollStep(400, 800)).toBe(0);
    });
    it('remonte près du bord haut, plus vite au bord', () => {
        expect(autoScrollStep(70, 800)).toBeLessThan(0);
        expect(autoScrollStep(0, 800)).toBe(-18);
    });
    it('descend près du bord bas, plus vite au bord', () => {
        expect(autoScrollStep(730, 800)).toBeGreaterThan(0);
        expect(autoScrollStep(800, 800)).toBe(18);
    });
});

describe('pointerOverFixedColumn', () => {
    it('vrai au-dessus d’une colonne fixe (personnel, corbeille), faux ailleurs', async () => {
        const { pointerOverFixedColumn } = await import('@oi/drag-autoscroll.js');
        document.body.innerHTML = '<div class="patrac-side" style="position:fixed"><div id="trashCan"></div></div><p id="milieu"></p>';
        const trash = document.getElementById('trashCan')!;
        const milieu = document.getElementById('milieu')!;
        document.elementFromPoint = (x: number) => (x > 100 ? trash : milieu);
        expect(pointerOverFixedColumn(500, 700)).toBe(true);
        expect(pointerOverFixedColumn(50, 700)).toBe(false);
    });
    it('faux si la colonne n’est pas fixe (mobile)', async () => {
        const { pointerOverFixedColumn } = await import('@oi/drag-autoscroll.js');
        document.body.innerHTML = '<div class="patrac-side"><div id="trashCan"></div></div>';
        const trash = document.getElementById('trashCan')!;
        document.elementFromPoint = () => trash;
        expect(pointerOverFixedColumn(500, 700)).toBe(false);
    });
});
