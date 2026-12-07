// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';

type Pages = typeof import('../../../../src/apps/oi/pdf/preview-pages.js');
let pages: Pages;
const IMAGE = 85;
const imageOps = new Set([IMAGE]);

function fausse(fnArray: number[], argsArray: unknown[]) {
    return {
        view: [0, 0, 595, 842],
        getOperatorList: vi.fn(async () => ({ fnArray, argsArray })),
        render: vi.fn(() => ({ promise: Promise.resolve() })),
    };
}
const vue = { width: 1000, height: 1414 };

describe('aperçu : seules les pages modifiées sont redessinées', () => {
    beforeEach(async () => {
        vi.resetModules();
        pages = await import('../../../../src/apps/oi/pdf/preview-pages.js');
    });

    it('page identique : même canvas, aucun nouveau dessin', async () => {
        const a = fausse([1, 2], [['Bonjour'], [0, 0]]);
        const c1 = await pages.rasterPage(a as never, 1, vue as never, 7, imageOps);
        const b = fausse([1, 2], [['Bonjour'], [0, 0]]);
        const c2 = await pages.rasterPage(b as never, 1, vue as never, 7, imageOps);
        expect(c2).toBe(c1);
        expect(b.render).not.toHaveBeenCalled();
    });

    it('texte modifié : redessinée', async () => {
        await pages.rasterPage(fausse([1], [['Bonjour']]) as never, 1, vue as never, 7, imageOps);
        const b = fausse([1], [['Bonsoir']]);
        await pages.rasterPage(b as never, 1, vue as never, 7, imageOps);
        expect(b.render).toHaveBeenCalled();
    });

    it('page à image et photos modifiées : redessinée ; page sans image : gardée', async () => {
        await pages.rasterPage(fausse([IMAGE], [['img_p0_1', 10, 10]]) as never, 1, vue as never, 7, imageOps);
        await pages.rasterPage(fausse([1], [['Texte']]) as never, 2, vue as never, 7, imageOps);
        const img = fausse([IMAGE], [['img_p0_1', 10, 10]]);
        const txt = fausse([1], [['Texte']]);
        await pages.rasterPage(img as never, 1, vue as never, 8, imageOps);
        await pages.rasterPage(txt as never, 2, vue as never, 8, imageOps);
        expect(img.render).toHaveBeenCalled();
        expect(txt.render).not.toHaveBeenCalled();
    });

    it('canvas gardé trop petit pour la nouvelle largeur : redessinée', async () => {
        await pages.rasterPage(fausse([1], [['A']]) as never, 1, vue as never, 7, imageOps);
        const b = fausse([1], [['A']]);
        await pages.rasterPage(b as never, 1, { width: 1600, height: 2262 } as never, 7, imageOps);
        expect(b.render).toHaveBeenCalled();
    });
});

describe('signature indépendante du document pdf.js chargé', () => {
    it('même police sous un autre numéro de document : page reprise', async () => {
        vi.resetModules();
        const p = await import('../../../../src/apps/oi/pdf/preview-pages.js');
        const vue = { width: 1000, height: 1414 };
        await p.rasterPage(fausse([1], [['g_d0_f1', 12]]) as never, 1, vue as never, 1, imageOps);
        const b = fausse([1], [['g_d7_f1', 12]]);
        await p.rasterPage(b as never, 1, vue as never, 1, imageOps);
        expect(b.render).not.toHaveBeenCalled();
    });
});
