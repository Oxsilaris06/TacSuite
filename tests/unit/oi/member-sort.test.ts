import { describe, expect, it } from 'vitest';
import { groupMembersForPicker } from '@oi/member-sort.js';

const m = (trigramme: string, cellule?: string, fonction?: string) => ({ trigramme, cellule, fonction });
const flat = (g: ReturnType<typeof groupMembersForPicker>) => g.map(x => `${x.label}:${x.members.map(y => y.trigramme).join(',')}`);

describe('groupMembersForPicker', () => {
    it('range par type de cellule puis numéro naturel', () => {
        const g = groupMembersForPicker([m('E', 'Effrac', 'Effrac'), m('A', 'AO 1', 'AO'), m('I10', 'India 10', 'Inter'), m('I2', 'India 2', 'Inter'), m('P', 'PAM', 'AO'), m('S', 'Sans', 'DE')]);
        expect(flat(g)).toEqual(['India 2:I2', 'India 10:I10', 'AO 1:A', 'Effrac:E', 'PAM:P', 'Sans cellule:S']);
    });
    it('met les chefs en tête de cellule, même en seconde fonction', () => {
        const g = groupMembersForPicker([m('ZZZ', 'India 3', 'Inter'), m('MHX', 'India 3', 'Effrac, Chef inter'), m('AAA', 'India 3', 'Inter')]);
        expect(flat(g)).toEqual(['India 3:MHX,AAA,ZZZ']);
    });
    it('normalise AO3 et AO 3, et tolère champs absents ou inconnus', () => {
        const g = groupMembersForPicker([m('X', 'AO3', 'DE'), m('Y', 'AO 3', 'Fonction maison'), m('Z'), m('W', '', 'Sans')]);
        expect(flat(g)).toEqual(['AO 3:X,Y', 'Sans cellule:W,Z']);
    });
    it('rend une liste vide sans membre', () => {
        expect(groupMembersForPicker([])).toEqual([]);
    });
});
