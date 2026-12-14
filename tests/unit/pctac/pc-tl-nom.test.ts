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
    it('donne le trigramme : initiale du prénom et deux lettres du nom', () => {
        expect(nomAffiche('@x:y', 'Jean Dupont [Gendarmerie]', 'trigramme')).toBe('JDU');
        expect(nomAffiche('@x:y', 'Élodie Ébert', 'trigramme')).toBe('EEB');
        expect(nomAffiche('@echo:x', null, 'trigramme')).toBe('ECH');
    });
});
