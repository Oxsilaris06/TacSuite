import { describe, expect, it } from 'vitest';
import { cellOf, compareCellules, fonctionList, primaryFonction, toggleFonction } from '@pctac/tl-roles.js';

describe('rôles PATRACDVR des opérateurs Tchap', () => {
    it('range India, puis AO, puis Effrac, puis le reste, et Sans en dernier', () => {
        const keys = ['Sans', 'AO2', 'Effrac', 'India 2', 'Cyno', 'AO10', 'India 1'];
        expect([...keys].sort(compareCellules)).toEqual(['India 1', 'India 2', 'AO2', 'AO10', 'Effrac', 'Cyno', 'Sans']);
    });

    it('classe sans cellule dans Sans', () => {
        expect(cellOf(undefined)).toBe('Sans');
        expect(cellOf({ cellule: null })).toBe('Sans');
        expect(cellOf({ cellule: 'AO3' })).toBe('AO3');
    });

    it('cumule et retire des fonctions comme le PATRACDVR', () => {
        expect(toggleFonction(null, 'Inter')).toBe('Inter');
        expect(toggleFonction('Inter', 'Chef inter')).toBe('Inter, Chef inter');
        expect(toggleFonction('Inter, Chef inter', 'Inter')).toBe('Chef inter');
        expect(toggleFonction('Chef inter', 'Chef inter')).toBeNull();
        expect(toggleFonction('Sans', 'AO')).toBe('AO');
    });

    it('lit la liste et la fonction principale', () => {
        expect(fonctionList('Inter, Chef inter')).toEqual(['Inter', 'Chef inter']);
        expect(fonctionList('Sans')).toEqual([]);
        expect(primaryFonction('Inter, Chef inter')).toBe('Inter');
        expect(primaryFonction(null)).toBeNull();
    });
});
