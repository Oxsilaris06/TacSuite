/**
 * photo-layout.test.ts — galerie adaptative commune aux PDF de l'OI et de
 * PC-Tac (décision 44) : 2 portraits par page, 3 à 4 captures de téléphone,
 * panoramas empilés, 1 seule photo pour les paysages et les plans ; jamais
 * agrandie au-delà de ~150 ppi (sinon « basse définition »).
 */
import { describe, expect, it } from 'vitest';
import { layoutGallery, layoutSplitPage, photoShape, type GalleryPhoto, type GallerySlot } from '@shared/photo-layout.js';

const A4_PAYSAGE = { width: 770, height: 480 };
const A4_PORTRAIT = { width: 515, height: 720 };

const photo = (id: string, w: number, h: number, isPlan = false): GalleryPhoto => ({ id, widthPx: w, heightPx: h, isPlan });

function inside(s: GallerySlot, box: { width: number; height: number }): boolean {
    return s.x >= -0.01 && s.y >= -0.01 && s.x + s.width <= box.width + 0.01 && s.captionY + 12 <= box.height + 0.01;
}
function overlap(a: GallerySlot, b: GallerySlot): boolean {
    const ay2 = a.captionY + 12, by2 = b.captionY + 12;
    return a.x < b.x + b.width && b.x < a.x + a.width && a.y < by2 && b.y < ay2;
}

describe('photoShape', () => {
    it('classe par rapport largeur/hauteur, le plan d’abord', () => {
        expect(photoShape(photo('a', 4000, 3000))).toBe('paysage');
        expect(photoShape(photo('b', 3000, 4000))).toBe('portrait');
        expect(photoShape(photo('c', 1170, 2532))).toBe('ecran');
        expect(photoShape(photo('d', 8000, 2000))).toBe('panorama');
        expect(photoShape(photo('e', 3000, 4000, true))).toBe('plan');
    });

    it('une image sans dimensions lisibles est traitée comme un paysage', () => {
        expect(photoShape(photo('z', 0, 0))).toBe('paysage');
        expect(photoShape(photo('z', Number.NaN, 10))).toBe('paysage');
    });
});

describe('layoutGallery', () => {
    it('rien à placer : aucune page', () => {
        expect(layoutGallery([], A4_PAYSAGE)).toEqual([]);
    });

    it('2 portraits par page, côte à côte, même taille', () => {
        const pages = layoutGallery([photo('p1', 3000, 4000), photo('p2', 3000, 4000), photo('p3', 3000, 4000)], A4_PAYSAGE);
        expect(pages.map((p) => p.map((s) => s.id))).toEqual([['p1', 'p2'], ['p3']]);
        const [a, b] = pages[0] as [GallerySlot, GallerySlot];
        expect(a.width).toBeCloseTo(b.width, 5);
        expect(a.x + a.width).toBeLessThanOrEqual(b.x);
    });

    it('un paysage ou un plan est seul sur sa page', () => {
        const pages = layoutGallery([photo('l1', 4000, 3000), photo('pl', 3000, 4000, true), photo('l2', 4000, 3000)], A4_PAYSAGE);
        expect(pages.map((p) => p.map((s) => s.id))).toEqual([['l1'], ['pl'], ['l2']]);
    });

    it('4 captures de téléphone par page en paysage, 3 en portrait', () => {
        const shots = Array.from({ length: 5 }, (_, i) => photo(`s${i}`, 1170, 2532));
        expect(layoutGallery(shots, A4_PAYSAGE).map((p) => p.length)).toEqual([4, 1]);
        expect(layoutGallery(shots, A4_PORTRAIT).map((p) => p.length)).toEqual([3, 2]);
    });

    it('les panoramas s’empilent tant qu’ils tiennent en hauteur', () => {
        const panos = Array.from({ length: 3 }, (_, i) => photo(`n${i}`, 8000, 2000));
        const pages = layoutGallery(panos, A4_PAYSAGE);
        expect(pages[0]?.length).toBeGreaterThanOrEqual(2);
        expect(pages.flat()).toHaveLength(3);
    });

    it('garde l’ordre de saisie', () => {
        const list = [photo('a', 3000, 4000), photo('b', 4000, 3000), photo('c', 3000, 4000), photo('d', 3000, 4000)];
        expect(layoutGallery(list, A4_PAYSAGE).flat().map((s) => s.id)).toEqual(['a', 'b', 'c', 'd']);
    });

    it('n’agrandit jamais au-delà de 150 ppi et signale une image trop petite', () => {
        const [[tiny]] = layoutGallery([photo('t', 40, 30)], A4_PAYSAGE) as [[GallerySlot]];
        expect(tiny.width).toBeLessThanOrEqual((40 / 150) * 72 + 0.01);
        expect(tiny.lowRes).toBe(true);
    });

    it('une photo de 1024 px reste grande et n’est pas marquée basse définition', () => {
        const [[s]] = layoutGallery([photo('m', 1024, 768)], A4_PAYSAGE) as [[GallerySlot]];
        expect(s.width).toBeCloseTo((1024 / 150) * 72, 1);
        expect(s.lowRes).toBe(false);
    });

    it('conserve le rapport largeur/hauteur de chaque image', () => {
        const list = [photo('a', 3000, 4000), photo('b', 1170, 2532), photo('c', 8000, 2000), photo('d', 4000, 3000)];
        for (const s of layoutGallery(list, A4_PAYSAGE).flat()) {
            const src = list.find((p) => p.id === s.id)!;
            expect(s.width / s.height).toBeCloseTo(src.widthPx / src.heightPx, 3);
        }
    });

    it('invariants : tout dans la zone, aucun chevauchement (jeu mêlé de 60 images)', () => {
        const dims: [number, number][] = [[3000, 4000], [4000, 3000], [1170, 2532], [8000, 2000], [40, 30], [2000, 2000], [6000, 1000]];
        const list = Array.from({ length: 60 }, (_, i) => {
            const [w, h] = dims[i % dims.length]!;
            return photo(`x${i}`, w, h, i % 11 === 0);
        });
        for (const box of [A4_PAYSAGE, A4_PORTRAIT]) {
            const pages = layoutGallery(list, box);
            expect(pages.flat()).toHaveLength(60);
            for (const page of pages) {
                for (const s of page) expect(inside(s, box)).toBe(true);
                for (let i = 0; i < page.length; i++) for (let j = i + 1; j < page.length; j++) {
                    expect(overlap(page[i]!, page[j]!)).toBe(false);
                }
            }
        }
    });
});

// Photos « Baptême terrain » (Nico 2026-09-26) : 1 photo = toute la page,
// 2 photos = la page partagée à parts égales.
describe('layoutSplitPage', () => {
    const area = (s: GallerySlot): number => s.width * s.height;

    it('une photo prend toute la zone, quelle que soit sa forme', () => {
        for (const [w, h] of [[4000, 3000], [3000, 4000], [1170, 2532], [8000, 2000]] as const) {
            const [s] = layoutSplitPage([photo('a', w, h)], A4_PAYSAGE, { captionHeight: 14 });
            const fit = Math.min(A4_PAYSAGE.width, (A4_PAYSAGE.height - 14) * (w / h));
            expect(s!.width).toBeCloseTo(fit, 5);
            expect(inside(s!, A4_PAYSAGE)).toBe(true);
        }
    });

    it('deux photos paysage : empilées, même taille, largeur au ratio (jamais rognées)', () => {
        const page = layoutSplitPage([photo('a', 4000, 3000), photo('b', 4000, 3000)], A4_PAYSAGE);
        expect(page).toHaveLength(2);
        expect(page[1]!.y).toBeGreaterThan(page[0]!.y + page[0]!.height);
        expect(page[0]!.width).toBeCloseTo(page[1]!.width, 5);
        expect(page[0]!.height).toBeCloseTo(page[1]!.height, 5);
        for (const s of page) {
            expect(s.width / s.height).toBeCloseTo(4 / 3, 5);
            expect(inside(s, A4_PAYSAGE)).toBe(true);
        }
    });

    it('deux panoramas : l’un sous l’autre, la découpe qui leur donne le plus de place', () => {
        const page = layoutSplitPage([photo('a', 8000, 2000), photo('b', 8000, 2000)], A4_PAYSAGE);
        expect(page[1]!.y).toBeGreaterThan(page[0]!.y + page[0]!.height);
        const sideBySide = ((A4_PAYSAGE.width - 12) / 2) ** 2 / 4;
        expect(area(page[0]!)).toBeGreaterThan(sideBySide);
    });

    it('un panorama seul reste centré dans la hauteur disponible', () => {
        const [pano] = layoutSplitPage([photo('a', 8000, 2000)], A4_PAYSAGE, { captionHeight: 14 });
        expect(pano!.y).toBeCloseTo((A4_PAYSAGE.height - pano!.height - 14) / 2, 5);
    });

    it('deux photos paysage (captures Nico) : empilées, entières, même hauteur', () => {
        // Décision Nico du 04/12/2026 : jamais rogner. Les deux paysages sont
        // empilés ; le PNG (1,76) et la capture carto (1,64) gardent leur
        // ratio et la même hauteur de rangée, centrés dans la largeur.
        const png = photo('png', 3520, 2000); // 1,76
        const capture = photo('carto', 1450, 884); // 1,64
        const [a, b] = layoutSplitPage([png, capture], A4_PAYSAGE, { captionHeight: 50 }) as [GallerySlot, GallerySlot];
        expect(b.y).toBeGreaterThan(a.y + a.height);
        expect(a.height).toBeCloseTo(b.height, 5);
        expect(a.width / a.height).toBeCloseTo(3520 / 2000, 5);
        expect(b.width / b.height).toBeCloseTo(1450 / 884, 5);
        for (const s of [a, b]) {
            expect(s.x + s.width / 2).toBeCloseTo(A4_PAYSAGE.width / 2, 5);
            expect(s.y).toBeGreaterThanOrEqual(0);
            expect(s.captionY + 12).toBeLessThanOrEqual(A4_PAYSAGE.height + 0.01);
        }
    });

    it('la photo la moins définie borne la hauteur COMMUNE (aucun agrandissement au-delà de 150 ppi)', () => {
        // Deux portraits restent côte à côte : la définition de la plus petite
        // borne la hauteur commune, sans jamais dépasser 150 ppi.
        const high = photo('high', 3000, 4000);
        const low = photo('low', 400, 600); // 600 px -> 288 pt de haut max à 150 ppi
        const [a, b] = layoutSplitPage([high, low], A4_PAYSAGE, { captionHeight: 50 }) as [GallerySlot, GallerySlot];
        expect(a.height).toBeCloseTo(b.height, 5);
        expect(b.width).toBeCloseTo((400 / 150) * 72, 5);
        expect(b.lowRes).toBe(false);
    });

    it('deux photos portrait : côte à côte, hauteur commune maximale, entières', () => {
        const [a, b] = layoutSplitPage([photo('a', 3000, 4000), photo('b', 3000, 4000)], A4_PAYSAGE, { captionHeight: 50 }) as [GallerySlot, GallerySlot];
        const cellHeight = A4_PAYSAGE.height - 50;
        expect(a.y).toBeCloseTo(b.y, 5);
        expect(a.height).toBeCloseTo(cellHeight, 5);
        expect(b.height).toBeCloseTo(cellHeight, 5);
        expect(a.width).toBeCloseTo(cellHeight * (3 / 4), 5);
        expect(b.width).toBeCloseTo(cellHeight * (3 / 4), 5);
        expect(a.width / a.height).toBeCloseTo(3 / 4, 5);
        expect(b.width / b.height).toBeCloseTo(3 / 4, 5);
    });

    it('légende plus haute qu’une demi-page : jamais de taille négative, les deux côte à côte', () => {
        const page = layoutSplitPage([photo('a', 8000, 2000), photo('b', 8000, 2000)], A4_PAYSAGE, { captionHeight: 300 });
        for (const s of page) expect(s.width).toBeGreaterThan(0);
        expect(page[0]!.y).toBe(page[1]!.y);
    });

    it('garde l’ordre, les proportions, la zone, et le plafond de 150 ppi', () => {
        for (const box of [A4_PAYSAGE, A4_PORTRAIT]) {
            const page = layoutSplitPage([photo('a', 3000, 4000), photo('b', 40, 30)], box);
            expect(page.map((s) => s.id)).toEqual(['a', 'b']);
            expect(page[0]!.width / page[0]!.height).toBeCloseTo(3 / 4, 5);
            for (const s of page) expect(inside(s, box)).toBe(true);
            expect(overlap(page[0]!, page[1]!)).toBe(false);
            expect(page[1]!.width).toBeCloseTo(40 / 150 * 72, 5);
            expect(page[1]!.lowRes).toBe(true);
        }
    });

    it('aucune photo rendue ne perd de pixels : la boîte garde le ratio source', () => {
        const cases: GalleryPhoto[][] = [
            [photo('l1', 4000, 3000)],
            [photo('p1', 3000, 4000)],
            [photo('l1', 4000, 3000), photo('l2', 4000, 3000)],
            [photo('p1', 3000, 4000), photo('p2', 3000, 4000)],
        ];
        for (const list of cases) {
            const page = layoutSplitPage(list, A4_PAYSAGE, { captionHeight: 50 });
            for (const slot of page) {
                const src = list.find((p) => p.id === slot.id)!;
                expect(slot.width / slot.height, slot.id).toBeCloseTo(src.widthPx / src.heightPx, 5);
            }
        }
    });

    it('deux paysages 1,51 : empilés, entiers, bloc plus haut que le contain côte à côte', () => {
        // Décision Nico du 04/12/2026 : jamais rogner. Deux paysages identiques
        // sont empilés ; le bloc occupe toute la hauteur alors que le côte à
        // côte laisse le bas de page vide. Chaque image garde son ratio.
        const list = [photo('a', 910, 601), photo('b', 910, 601)];
        const page = layoutSplitPage(list, A4_PAYSAGE, { captionHeight: 50 });
        expect(page).toHaveLength(2);
        expect(page[1]!.y).toBeGreaterThan(page[0]!.y + page[0]!.height);
        const block = page[1]!.y + page[1]!.height - page[0]!.y;
        const sideHeight = Math.min(A4_PAYSAGE.height - 50, (A4_PAYSAGE.width - 12) / 2 / (910 / 601));
        expect(block).toBeGreaterThan(sideHeight);
        for (const slot of page) {
            expect(slot.width / slot.height).toBeCloseTo(910 / 601, 5);
            expect(slot.x + slot.width / 2).toBeCloseTo(A4_PAYSAGE.width / 2, 5);
        }
    });
});
