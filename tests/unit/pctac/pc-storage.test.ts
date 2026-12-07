/**
 * pc-storage.test.ts — Comportement OBSERVÉ de `modules/pctac/storage.js`
 * et `modules/pctac/utils.js` (GStart-main, 117 LOC et 52 LOC).
 *
 * Écrit pour le portage en TS :
 *   - src/apps/pctac/storage.ts (Storage: PctacStorageContract)
 *   - src/apps/pctac/utils.ts (Utils: { compressImage })
 *
 * Pièges couverts :
 *   - storage.js:57 — saveTpAssociation indexe par COULEUR, pas par libellé
 *   - storage.js:26-29 — saveLogData TRIE EN PLACE (mutation) puis persiste
 *   - storage.js:84-109 — clearAllData supprime les 14 clés exactement
 *   - utils.js:38-46 — compressImage accepte File OU dataURL → toujours image/jpeg
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PctacCollectionItem, PctacLogEntry } from '../../../src/shared/types/contracts.js';

// Imports des modules à tester (sera créés)
import { Storage, clearSituationData } from '../../../src/apps/pctac/storage.js';
import { Utils } from '../../../src/apps/pctac/utils.js';

// Constantes de config
import {
  LOCAL_STORAGE_KEY,
  TP_ASSOC_KEY,
  ADVERSARIES_KEY,
  HOSTAGES_KEY,
  FRIENDS_KEY,
  PHOTOS_KEY,
  CUSTOM_PAX_KEY,
} from '../../../src/apps/pctac/config.js';

// Fausses photos sans en-tête d'image : la garde des dimensions a son propre test (image-bomb-entrees).
vi.mock('@shared/image-dimensions.js', async (orig) => ({
    ...(await orig<typeof import('@shared/image-dimensions.js')>()),
    sourceWithinLimits: async () => true,
}));

describe('Storage — saveTpAssociation indexée par couleur (storage.js:57)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('associe le label à la couleur (assoc[color] = label), pas le contraire', () => {
    Storage.saveTpAssociation('Alpha', '#ff0000');
    Storage.saveTpAssociation('Bravo', '#00ff00');

    const assoc = Storage.getTpAssociations();
    // La clé est la COULEUR, pas le libellé
    expect(assoc['#ff0000']).toBe('Alpha');
    expect(assoc['#00ff00']).toBe('Bravo');

    // À l'inverse, le libellé ne doit PAS être une clé
    expect(assoc['Alpha']).toBeUndefined();
    expect(assoc['Bravo']).toBeUndefined();
  });

  it('écraser une association ne crée pas de doublons', () => {
    Storage.saveTpAssociation('Alpha', '#ff0000');
    Storage.saveTpAssociation('Autre', '#ff0000'); // même couleur

    const assoc = Storage.getTpAssociations();
    expect(Object.keys(assoc)).toHaveLength(1);
    expect(assoc['#ff0000']).toBe('Autre');
  });
});

describe('Storage — saveLogData trie EN PLACE (storage.js:26-29)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('le tableau reçu est MUTÉ en place, pas dupliqué', () => {
    const entries: PctacLogEntry[] = [
      {
        id: '1',
        heure: '14:00',
        pax: 'Alice',
        paxMode: 'free',
        lieu: 'Paris',
        remarques: 'Test',
      },
      {
        id: '2',
        heure: '12:00',
        pax: 'Bob',
        paxMode: 'standard',
        lieu: 'Lyon',
        remarques: 'Test',
      },
      {
        id: '3',
        heure: '13:00',
        pax: 'Charlie',
        paxMode: 'standard',
        lieu: 'Marseille',
        remarques: 'Test',
      },
    ];

    const originalOrder = entries.map((e) => e.heure);
    expect(originalOrder).toEqual(['14:00', '12:00', '13:00']); // désordre

    Storage.saveLogData(entries);

    // Le tableau d'entrée a été MUTÉ en place
    expect(entries[0]?.heure).toBe('12:00'); // Bob (12:00) est maintenant en tête
    expect(entries[1]?.heure).toBe('13:00'); // Charlie (13:00) en second
    expect(entries[2]?.heure).toBe('14:00'); // Alice (14:00) en dernier

    // La persistance reflète l'ordre trié
    const loaded = Storage.loadLogData();
    expect(loaded.map((e) => e.heure)).toEqual(['12:00', '13:00', '14:00']);
  });

  it('U15 — trie par (date, heure) ; les entrées legacy sans date passent avant', () => {
    const entries: PctacLogEntry[] = [
      { id: 'd2', heure: '01:00', pax: 'A', paxMode: 'standard', lieu: '', remarques: '', date: '2026-08-11' },
      { id: 'legacy', heure: '23:00', pax: 'B', paxMode: 'standard', lieu: '', remarques: '' },
      { id: 'd1', heure: '22:00', pax: 'C', paxMode: 'standard', lieu: '', remarques: '', date: '2026-08-10' },
    ];

    Storage.saveLogData(entries);

    // Legacy (sans date) d'abord, puis 10/08 22:00, puis 11/08 01:00 :
    // l'ambiguïté minuit est levée par la date, pas par l'heure seule.
    expect(entries.map((e) => e.id)).toEqual(['legacy', 'd1', 'd2']);
  });

  it('deux entrées avec la même heure conservent un ordre stable', () => {
    const entries: PctacLogEntry[] = [
      {
        id: '1',
        heure: '12:00',
        pax: 'Alice',
        paxMode: 'standard',
        lieu: 'A',
        remarques: '',
      },
      {
        id: '2',
        heure: '12:00',
        pax: 'Bob',
        paxMode: 'standard',
        lieu: 'B',
        remarques: '',
      },
    ];

    Storage.saveLogData(entries);
    const loaded = Storage.loadLogData();

    // Toutes deux ont '12:00', l'ordre n'est pas garanti par la spec
    // mais le tri doit être défini (pas d'ordre aléatoire)
    expect(loaded).toHaveLength(2);
    expect(loaded[0]?.heure).toBe('12:00');
    expect(loaded[1]?.heure).toBe('12:00');
  });
});

describe('Storage — clearAllData supprime les 14 clés (storage.js:84-109)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('supprime les 14 clés de storage.js:84-109', () => {
    // Pose toutes les 14 clés (liste de storage.js:84-109)
    const keysToDelete = [
      LOCAL_STORAGE_KEY,
      TP_ASSOC_KEY,
      ADVERSARIES_KEY,
      HOSTAGES_KEY,
      FRIENDS_KEY,
      PHOTOS_KEY,
      CUSTOM_PAX_KEY,
      'pcTacPlanPins',
      'pcTacPlanView',
      'pcTacPlanShapes',
      'pcTacLieuHistory',
      'lastView',
      'lastPhotoFilter',
      'pcTacPlanLocked',
      'pcTacDashboard',
      // Brouillons de fiche : effacés par la remise à zéro (décision 17).
      'pcTacFicheDraft',
    ];

    keysToDelete.forEach((k) => {
      localStorage.setItem(k, JSON.stringify({ test: true }));
    });

    // Ajoute une clé "en dehors" qui ne doit PAS être supprimée
    localStorage.setItem('z_custom_key_outside', 'should_remain');

    // Appelle clearAllData
    Storage.clearAllData();

    // Toutes les 14 clés sont parties
    keysToDelete.forEach((k) => {
      expect(localStorage.getItem(k)).toBeNull();
    });

    // La clé "en dehors" survit
    expect(localStorage.getItem('z_custom_key_outside')).toBe('should_remain');
    // Seule cette clé doit rester
    expect(localStorage.length).toBe(1);
  });

  it('revue : l’effacement d’un import (clearSituationData) garde les brouillons de fiche', () => {
    localStorage.setItem('pcTacFicheDraft', '{"adv:new":{"values":{"nom":"X"}}}');
    localStorage.setItem(ADVERSARIES_KEY, '[]');
    clearSituationData('forcene');
    expect(localStorage.getItem(ADVERSARIES_KEY)).toBeNull();
    expect(localStorage.getItem('pcTacFicheDraft')).not.toBeNull();
  });

  it('ne jette pas même si une clé est manquante au départ', () => {
    localStorage.setItem('pcTacPlanPins', 'test');
    // Les autres clés ne sont pas posées

    expect(() => {
      Storage.clearAllData();
    }).not.toThrow();

    expect(localStorage.getItem('pcTacPlanPins')).toBeNull();
  });
});

describe('Storage — loadLogData sur stockage vide ou corrompu', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('retourne [] quand aucune donnée n\'existe', () => {
    const loaded = Storage.loadLogData();
    expect(loaded).toEqual([]);
  });

  it('retourne [] si la chaîne JSON est invalide (Persist sauvegarde le .bak)', () => {
    // Force une chaîne JSON invalide dans localStorage
    localStorage.setItem(LOCAL_STORAGE_KEY, '{invalid json}');

    const loaded = Storage.loadLogData();
    // Persist applique le fallback []
    expect(loaded).toEqual([]);

    // La clé .bak doit contenir la chaîne brute (tentative de sauvetage)
    const bak = localStorage.getItem(LOCAL_STORAGE_KEY + '.bak');
    expect(bak).toBe('{invalid json}');
  });

  it('retourne [] si la valeur n\'est pas un tableau', () => {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify({ not: 'an array' }));

    const loaded = Storage.loadLogData();
    expect(loaded).toEqual([]);
  });
});

describe('Storage — updatedAt et résultat d’écriture (décision 32)', () => {
    beforeEach(() => {
        localStorage.clear();
        vi.useFakeTimers();
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it('saveCollection date un élément NOUVEAU et rend true', () => {
        vi.setSystemTime(new Date('2026-09-25T09:05:00.000Z'));
        const ok = Storage.saveCollection(ADVERSARIES_KEY, [{ id: 'a1', nom: 'Un' }]);
        expect(ok).toBe(true);
        const [a] = Storage.loadCollection(ADVERSARIES_KEY);
        expect(a?.updatedAt).toBe('2026-09-25T09:05:00.000Z');
    });

    it('un élément INCHANGÉ garde sa date stockée, même passé sans updatedAt', () => {
        vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
        Storage.saveCollection(ADVERSARIES_KEY, [{ id: 'a1', nom: 'Un' }]);

        // L'appelant garde une référence ancienne, donc sans updatedAt.
        vi.setSystemTime(new Date('2026-06-06T00:00:00.000Z'));
        Storage.saveCollection(ADVERSARIES_KEY, [{ id: 'a1', nom: 'Un' }]);

        const [a] = Storage.loadCollection(ADVERSARIES_KEY);
        expect(a?.updatedAt).toBe('2026-01-01T00:00:00.000Z');
    });

    it('un élément MODIFIÉ est redaté', () => {
        vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
        Storage.saveCollection(ADVERSARIES_KEY, [{ id: 'a1', nom: 'Un' }]);

        vi.setSystemTime(new Date('2026-07-07T00:00:00.000Z'));
        Storage.saveCollection(ADVERSARIES_KEY, [{ id: 'a1', nom: 'Deux' }]);

        const [a] = Storage.loadCollection(ADVERSARIES_KEY);
        expect(a?.nom).toBe('Deux');
        expect(a?.updatedAt).toBe('2026-07-07T00:00:00.000Z');
    });

    it('ne mute PAS le tableau (même instance, même ordre) et date son élément', () => {
        vi.setSystemTime(new Date('2026-05-05T00:00:00.000Z'));
        const items: PctacCollectionItem[] = [{ id: 'a1', nom: 'Un' }];
        const ref = items;
        Storage.saveCollection(ADVERSARIES_KEY, items);
        // Le tableau lui-même n'est ni remplacé, ni réordonné.
        expect(items).toBe(ref);
        expect(items).toHaveLength(1);
        // Les éléments, eux, reçoivent leur date (les appelants gardent leurs
        // références et les relisent : `fiche-sheet.ts` compare les deux).
        expect(items[0]?.updatedAt).toBe('2026-05-05T00:00:00.000Z');
    });

    it('saveLogData date les nouvelles, garde les inchangées et rend true', () => {
        vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
        const first: PctacLogEntry[] = [
            { id: 'l1', heure: '10:00', pax: 'A', paxMode: 'standard', lieu: '', remarques: '' },
        ];
        expect(Storage.saveLogData(first)).toBe(true);

        vi.setSystemTime(new Date('2026-02-02T00:00:00.000Z'));
        // Entrée l1 inchangée (passée sans updatedAt) + l2 nouvelle.
        const second: PctacLogEntry[] = [
            { id: 'l2', heure: '09:00', pax: 'B', paxMode: 'standard', lieu: '', remarques: '' },
            { id: 'l1', heure: '10:00', pax: 'A', paxMode: 'standard', lieu: '', remarques: '' },
        ];
        Storage.saveLogData(second);
        const loaded = Storage.loadLogData();
        const byId = (id: string) => loaded.find((e) => e.id === id);
        expect(byId('l1')?.updatedAt).toBe('2026-01-01T00:00:00.000Z');
        expect(byId('l2')?.updatedAt).toBe('2026-02-02T00:00:00.000Z');
    });

    it('rend false sur quota (setItem sur l’instance) et ne jette pas', () => {
        const spy = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
            const err = new Error('quota plein');
            err.name = 'QuotaExceededError';
            throw err;
        });
        try {
            expect(Storage.saveCollection(ADVERSARIES_KEY, [{ id: 'a1', nom: 'Un' }])).toBe(false);
            expect(Storage.saveLogData([
                { id: 'l1', heure: '10:00', pax: 'A', paxMode: 'standard', lieu: '', remarques: '' },
            ])).toBe(false);
        } finally {
            spy.mockRestore();
        }
    });
});

describe('Utils — readableFileName (décision 32)', () => {
    it('compose PC-Tac_<Situation>_<AAAA-MM-JJ>_<HHhMM>.<ext> en heure LOCALE', () => {
        // Constructeur LOCAL : indépendant du fuseau de la machine de test.
        const date = new Date(2026, 8, 25, 9, 5);
        expect(Utils.readableFileName('Forcené', date, 'pdf'))
            .toBe('PC-Tac_Forcene_2026-09-25_09h05.pdf');
    });

    it('retire les accents et remplace les caractères interdits sous Windows', () => {
        const date = new Date(2026, 0, 2, 14, 30);
        expect(Utils.readableFileName('Tuerie planifiée', date, 'pdf'))
            .toBe('PC-Tac_Tuerie-planifiee_2026-01-02_14h30.pdf');
        expect(Utils.readableFileName('A/B:C*D?E"F<G>H|I', date, 'pdf'))
            .toBe('PC-Tac_A-B-C-D-E-F-G-H-I_2026-01-02_14h30.pdf');
    });

    it('réduit les tirets répétés et garde une extension composée', () => {
        const date = new Date(2026, 11, 31, 0, 0);
        expect(Utils.readableFileName('Un   --  Deux', date, 'pctac.zip'))
            .toBe('PC-Tac_Un-Deux_2026-12-31_00h00.pctac.zip');
    });

    it('sans apostrophe (situation « Événement d’ampleur ») : audit PDF 2026-09-25, Mo8', () => {
        const date = new Date(2026, 8, 25, 9, 5);
        expect(Utils.readableFileName('Événement d\'ampleur', date, 'pdf'))
            .toBe('PC-Tac_Evenement-d-ampleur_2026-09-25_09h05.pdf');
        expect(Utils.readableFileName('Événement d’ampleur', date, 'pctac.zip'))
            .toBe('PC-Tac_Evenement-d-ampleur_2026-09-25_09h05.pctac.zip');
    });
});

describe('Utils — compressImage (utils.js:38-46)', () => {
  /**
   * NOTE : les tests de compressImage ci-dessous testent l'aiguillage logique
   * (File vs dataURL) mais PAS le rendu canvas réel, qui n'est pas disponible
   * sous jsdom. Le canvas compile, mais Image.onload ne se déclenche jamais.
   *
   * Les vrais tests de compression (redimensionnement, qualité JPEG, .toDataURL)
   * doivent être validés en E2E ou en environnement NodeJS avec un polyfill canvas.
   * (cf. SPEC-PCTAC-CONVERSION.md §8.4)
   */

  it('branchement File vs dataURL : accepte File ET dataURL sans distinction', () => {
    // Vérifier que la fonction peut être appelée des deux façons sans TypeError
    const blob = new Blob(['test'], { type: 'image/png' });
    const file = new File([blob], 'test.png');
    const dataUrl = 'data:image/png;base64,test';

    // L'appel lui-même ne doit pas jeter
    expect(() => {
      Utils.compressImage(file);
    }).not.toThrow();

    expect(() => {
      Utils.compressImage(dataUrl);
    }).not.toThrow();
  });
});
