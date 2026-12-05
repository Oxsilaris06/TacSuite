import { describe, expect, it } from 'vitest';
import { roleIcon, roleIconHtml } from '@oi/role-icon.js';

describe('roleIcon', () => {
    it('suit la fonction la plus haute (chefs d’abord)', () => {
        expect(roleIcon('Chef inter, DE', 'India 1')).toEqual({ glyph: 'electric_bolt', star: true, tone: 'inter' });
        expect(roleIcon('Chef dispo', 'Sans')).toEqual({ glyph: 'star', star: false, tone: 'dispo' });
        expect(roleIcon('Chef Oscar', 'AO 1')).toEqual({ glyph: 'undereye', star: false });
        expect(roleIcon('Chef de bord', 'Sans')).toEqual({ glyph: 'search_hands_free', star: true });
        expect(roleIcon('Cyno', 'Sans')).toEqual({ glyph: 'pets', star: false });
        expect(roleIcon('Effrac, Chef inter', 'India 3')).toEqual({ glyph: 'electric_bolt', star: true, tone: 'inter' });
    });
    it('retombe sur la cellule quand la fonction est Sans', () => {
        expect(roleIcon('Sans', 'India 2')?.glyph).toBe('electric_bolt');
        expect(roleIcon('Sans', 'AO 1')?.glyph).toBe('visibility');
        expect(roleIcon('Sans', 'Effrac')?.glyph).toBe('hardware');
    });
    it("n'affiche rien sans fonction ni cellule", () => {
        expect(roleIcon('Sans', 'Sans')).toBeNull();
        expect(roleIconHtml('Sans', 'Sans')).toBe('');
    });
});
