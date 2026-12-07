import { describe, it, expect, vi, afterEach } from 'vitest';
import { dataUrlWithinLimits } from '../../../src/shared/image-dimensions.js';
import { sanitizeImageDataUrl } from '@pctac/archive.js';
import { Utils } from '@pctac/utils.js';
import { compressImage } from '@oi/outils.js';

const pngHead = (w: number, h: number): Uint8Array<ArrayBuffer> => {
    const b = new Uint8Array(33);
    b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
    new DataView(b.buffer).setUint32(16, w);
    new DataView(b.buffer).setUint32(20, h);
    b[24] = 8;
    b[25] = 6;
    return b;
};
const dataUrl = (b: Uint8Array): string => `data:image/png;base64,${Buffer.from(b).toString('base64')}`;
const BOMBE = pngHead(60000, 60000);
const SAINE = pngHead(4000, 3000);

afterEach(() => vi.restoreAllMocks());

describe('bombe de pixels : toutes les entrées refusent avant décodage', () => {
    it('data URL : dimensions lues sans décoder', () => {
        expect(dataUrlWithinLimits(dataUrl(BOMBE))).toBe(false);
        expect(dataUrlWithinLimits(dataUrl(SAINE))).toBe(true);
        expect(dataUrlWithinLimits('pas une image')).toBe(false);
    });

    it("import d'archive PC-Tac : la bombe est écartée, une vraie photo passe", () => {
        expect(sanitizeImageDataUrl(dataUrl(BOMBE))).toBeNull();
        expect(sanitizeImageDataUrl(dataUrl(SAINE))).toBe(dataUrl(SAINE));
    });

    it("photo ajoutée dans PC-Tac (fichier ou data URL) : refusée sans créer d'image", async () => {
        const created = vi.spyOn(document, 'createElement');
        await expect(Utils.compressImage(new Blob([BOMBE], { type: 'image/png' }))).rejects.toThrow();
        await expect(Utils.compressImage(dataUrl(BOMBE))).rejects.toThrow();
        expect(created).not.toHaveBeenCalledWith('canvas');
    });

    it("photo ajoutée dans l'OI : refusée sans créer d'image", async () => {
        const created = vi.spyOn(document, 'createElement');
        await expect(compressImage(new Blob([BOMBE], { type: 'image/png' }), 0.9)).rejects.toThrow();
        expect(created).not.toHaveBeenCalledWith('canvas');
    });
});
