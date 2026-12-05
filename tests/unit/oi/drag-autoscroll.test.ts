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
