import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { OiPdfCollectedData } from '@shared/types/contracts.js';

type Prep = typeof import('../../../../src/apps/oi/pdf/preview-prep.js');
let prep: Prep;

const donnees = (texte = 'A', photo = 'data:image/jpeg;base64,AAAA', isDark = false): OiPdfCollectedData =>
    ({ formData: { situation_generale: texte }, photosBase64: { img_1: photo }, isDark }) as unknown as OiPdfCollectedData;

describe('PDF déjà construit réutilisé tant que rien ne change', () => {
    beforeEach(async () => {
        vi.resetModules();
        prep = await import('../../../../src/apps/oi/pdf/preview-prep.js');
    });

    it('mêmes données, photos et choix : un seul calcul, même en parallèle', async () => {
        const build = vi.fn(async () => new Blob(['%PDF']));
        const [a, b] = await Promise.all([
            prep.preparedBlob(donnees(), { format: 'a4', sortie: 'impression' }, build),
            prep.preparedBlob(donnees(), { format: 'a4', sortie: 'impression' }, build),
        ]);
        expect(build).toHaveBeenCalledTimes(1);
        expect(b).toBe(a);
    });

    it('texte, photo (même identifiant), thème, format ou sortie modifié : recalculé', async () => {
        const build = vi.fn(async () => new Blob(['%PDF']));
        const opts = { format: 'a4', sortie: 'impression' } as const;
        await prep.preparedBlob(donnees(), opts, build);
        await prep.preparedBlob(donnees('B'), opts, build);
        await prep.preparedBlob(donnees('B', 'data:image/jpeg;base64,BBBB'), opts, build);
        await prep.preparedBlob(donnees('B', 'data:image/jpeg;base64,BBBB', true), opts, build);
        await prep.preparedBlob(donnees('B', 'data:image/jpeg;base64,BBBB', true), { format: '16:9', sortie: 'impression' }, build);
        await prep.preparedBlob(donnees('B', 'data:image/jpeg;base64,BBBB', true), { format: '16:9', sortie: 'partage' }, build);
        expect(build).toHaveBeenCalledTimes(6);
    });

    it('un échec n\'est jamais retenu', async () => {
        const build = vi.fn().mockRejectedValueOnce(new Error('refus')).mockResolvedValue(new Blob(['%PDF']));
        const opts = { format: 'a4', sortie: 'impression' } as const;
        await expect(prep.preparedBlob(donnees(), opts, build)).rejects.toThrow('refus');
        await prep.preparedBlob(donnees(), opts, build);
        expect(build).toHaveBeenCalledTimes(2);
    });

    it('les photos changent-elles depuis la construction précédente ?', async () => {
        const build = vi.fn(async () => new Blob(['%PDF']));
        const opts = { format: 'a4', sortie: 'impression' } as const;
        await prep.preparedBlob(donnees(), opts, build);
        const v1 = prep.photosVersion();
        await prep.preparedBlob(donnees('B'), opts, build);
        expect(prep.photosVersion()).toBe(v1);
        await prep.preparedBlob(donnees('B', 'data:image/jpeg;base64,BBBB'), opts, build);
        expect(prep.photosVersion()).not.toBe(v1);
    });
});
