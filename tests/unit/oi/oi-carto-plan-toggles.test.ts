import { describe, expect, it } from 'vitest';
import { circleDiameterLabel, pinIsFixed } from '@oi/carto/plan-toggles.js';

describe('circleDiameterLabel', () => {
    it('donne le diamètre d’un cercle (2 × rayon)', () => {
        expect(circleDiameterLabel({ id: 'c', type: 'circle', color: '#fff', coords: [], center: [0, 0], edge: [0, 0.0009] })).toBe('⌀ 200 m');
    });
    it('rien pour une forme qui n’est pas un cercle', () => {
        expect(circleDiameterLabel({ id: 'l', type: 'line', color: '#fff', coords: [[0, 0], [1, 1]] })).toBeNull();
    });
});

describe('pinIsFixed', () => {
    it('figé par son verrou propre ou par le verrou global', () => {
        expect(pinIsFixed({ locked: true }, false)).toBe(true);
        expect(pinIsFixed({ locked: false }, true)).toBe(true);
        expect(pinIsFixed({}, false)).toBe(false);
    });
});

describe('verrou global mémorisé', () => {
    it('relit au rechargement la valeur enregistrée', async () => {
        const { loadPlanLocked, savePlanLocked } = await import('@oi/carto/plan-toggles.js');
        localStorage.clear();
        expect(loadPlanLocked()).toBe(false);
        savePlanLocked(true);
        expect(loadPlanLocked()).toBe(true);
        savePlanLocked(false);
        expect(loadPlanLocked()).toBe(false);
        localStorage.clear();
    });
});
