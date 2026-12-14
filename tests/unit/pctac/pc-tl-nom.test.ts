import { describe, expect, it } from 'vitest';
import { nomAffiche } from '@pctac/tl-nom.js';

describe('nom affiché des opérateurs Tchap', () => {
    it('retire le domaine de messagerie de l\'identifiant Tchap', () => {
        expect(nomAffiche('@jean.dupont-gendarmerie.interieur.gouv.fr:agent.tchap.gouv.fr', null, 'nom')).toBe('Jean Dupont');
    });
    it('retire une adresse mail mise en nom affiché', () => {
        expect(nomAffiche('@x:y', 'jean.dupont@gendarmerie.interieur.gouv.fr', 'nom')).toBe('Jean Dupont');
    });
    it('retire le suffixe d\'administration du nom Tchap', () => {
        expect(nomAffiche('@x:y', 'Jean Dupont [Gendarmerie]', 'nom')).toBe('Jean Dupont');
    });
    it('garde un prénom composé', () => {
        expect(nomAffiche('@jean-pierre.martin-gendarmerie.interieur.gouv.fr:a', null, 'nom')).toBe('Jean-Pierre Martin');
    });
    it('donne le trigramme du nom de famille : 1re lettre, consonne suivante, dernière consonne', () => {
        const tri = (n: string): string => nomAffiche('@x:y', n, 'trigramme');
        expect(tri('Nicolas Maheux')).toBe('MHX');
        expect(tri('Jean Prince')).toBe('PRC');
        expect(tri('Paul Lanez')).toBe('LNZ');
        expect(tri('Anne Poilpré')).toBe('PLR');
        expect(tri('Luc Guillas [Gendarmerie]')).toBe('GLS');
        expect(tri('Élodie Ébert')).toBe('EBT');
    });
    it('complète un nom trop court en consonnes', () => {
        expect(nomAffiche('@echo:x', null, 'trigramme')).toBe('ECH');
        expect(nomAffiche('@x:y', 'Max Roa', 'trigramme')).toBe('ROA');
    });
});
