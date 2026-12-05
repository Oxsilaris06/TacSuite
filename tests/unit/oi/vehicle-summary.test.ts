import { describe, expect, it } from 'vitest';
import { commonDir } from '@oi/vehicle-summary.js';

describe('commonDir', () => {
    it('rend le canal quand tous les membres le partagent', () => {
        expect(commonDir(['TAC 2', 'TAC 2'])).toBe('TAC 2');
    });
    it('ignore les membres sans canal et les espaces', () => {
        expect(commonDir(['TAC 2', '', ' TAC 2 '])).toBe('TAC 2');
    });
    it('rend le canal majoritaire quand ils diffèrent', () => {
        expect(commonDir(['TAC 2', 'TAC 4', 'TAC 2'])).toBe('TAC 2');
    });
    it('rend vide sans canal ou à égalité', () => {
        expect(commonDir([])).toBe('');
        expect(commonDir(['', ''])).toBe('');
        expect(commonDir(['TAC 2', 'TAC 4'])).toBe('');
    });
});
