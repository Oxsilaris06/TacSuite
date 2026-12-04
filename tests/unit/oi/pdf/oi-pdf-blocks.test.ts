/**
 * oi-pdf-blocks.test.ts — Tests unitaires de `src/apps/oi/pdf/blocks.ts`
 * (SPEC-PDF-V3.md §2.1 « contrat blocks.ts », §3.1 tableau T4-T15, §3.3
 * galeries ; paquet P3 « pdf-p3-blocks »). Module PUR : aucun rendu PDF réel,
 * uniquement des assertions sur la STRUCTURE des objets `Content`/`TableCell`
 * pdfmake retournés.
 *
 * TDD : ce fichier est écrit AVANT `blocks.ts` — il doit échouer (module
 * introuvable) avant l'implémentation.
 *
 * Notes de résolution d'ambiguïtés (documentées ici, pas dans le code de
 * production, pour ne pas polluer blocks.ts de méta-commentaire) :
 * - `badgeRow` n'a PAS d'option `numbered` dans son contrat d'export exact
 *   (seulement `{ perRow?: number }`). La consigne « badgeRow numérote
 *   correctement quand numbered » ne peut donc viser que `pillRow(..., {
 *   numbered: true })` — c'est ce que ce fichier teste sous ce libellé.
 * - `emptyLine` figure dans SPEC-PDF-V3.md §2.1 mais PAS dans la liste
 *   « EXPORTS ATTENDUS » donnée explicitement par le contremaître pour ce
 *   paquet : non implémenté, non testé ici (le contrat du paquet prime).
 */
import { describe, expect, it } from 'vitest';
import type { Content, ContentCanvas, ContentColumns, ContentImage, ContentStack, ContentTable, ContentText } from 'pdfmake/interfaces';

import {
    accentCard,
    badgeRow,
    card,
    figure,
    galleryAllTools,
    galleryPages,
    galleryToolsReservePt,
    splitGalleryPages,
    grid2,
    h1,
    h2,
    h3,
    kvTable,
    labelValue,
    LAYOUT_BORDERED,
    LAYOUT_NONE,
    LAYOUT_PILL,
    LAYOUT_PILL_GRID,
    pill,
    pillRow,
} from '@oi/pdf/blocks.js';
import { mm, pageGeometry, PDF_LIGHT, photoPageGalleryHeightMm } from '@oi/pdf/theme.js';
import type { OiPhotoMeta } from '@shared/types/contracts.js';

const p = PDF_LIGHT;
const geo = pageGeometry('a4');

function makePhoto(overrides: Partial<OiPhotoMeta> = {}): OiPhotoMeta {
    return {
        id: 'photo-1',
        annotations: '[]',
        tools: '[]',
        other_tools: '',
        customTitle: '',
        ...overrides,
    };
}

describe('h1 (OrderHtml.kt:118, T4)', () => {
    it('rend un texte Oswald 36pt couleur accent, non encadré par défaut', () => {
        const result = h1('ORDRE INITIAL', p) as ContentText;
        expect(result.text).toBe('ORDRE INITIAL');
        expect(result.font).toBe('Oswald');
        expect(result.fontSize).toBe(36);
        expect(result.color).toBe(p.accent);
        expect('table' in result).toBe(false);
    });

    it('respecte opts.fontSize', () => {
        const result = h1('AVEZ-VOUS DES QUESTIONS ?', p, { fontSize: 44 }) as ContentText;
        expect(result.fontSize).toBe(44);
    });

    it('opts.boxed encadre le titre dans une table 1x1 à bordure 4pt', () => {
        const result = h1('ORDRE INITIAL', p, { boxed: true }) as ContentTable;
        expect(result.table).toBeDefined();
        expect(result.table.body).toHaveLength(1);
        expect(result.table.body[0]).toHaveLength(1);
        const layout = result.layout;
        if (typeof layout === 'object' && layout !== null) {
            expect(layout.hLineWidth?.(0, {} as never)).toBe(4);
        } else {
            throw new Error('layout attendu: CustomTableLayout');
        }
    });
});

describe('h2 (OrderPdfStyle.kt:98-101, T5)', () => {
    it('produit un stack : texte Oswald 17pt majuscule couleur accent + filet 2pt sur toute la largeur', () => {
        const result = h2('5. exécution', p, geo.contentWidthPt) as ContentStack;
        expect(result.stack).toHaveLength(2);
        const [titleNode, lineNode] = result.stack as [ContentText, ContentCanvas];
        expect(titleNode.text).toBe('5. EXÉCUTION');
        expect(titleNode.font).toBe('Oswald');
        expect(titleNode.fontSize).toBe(17);
        expect(titleNode.color).toBe(p.accent);
        expect(lineNode.canvas).toHaveLength(1);
        expect(lineNode.canvas[0]).toMatchObject({
            type: 'line',
            x1: 0,
            y1: 0,
            x2: geo.contentWidthPt,
            y2: 0,
            lineWidth: 2,
            lineColor: p.accent,
        });
    });

    it('est insécable (unbreakable, équivalent page-break-after:avoid)', () => {
        const result = h2('titre', p, 500) as ContentStack;
        expect(result.unbreakable).toBe(true);
    });
});

describe('h3 (OrderPdfStyle.kt:102-103, T6)', () => {
    it('12pt, gras, souligné, couleur accent par défaut', () => {
        const result = h3('Identité', p) as ContentText;
        expect(result.fontSize).toBe(12);
        expect(result.bold).toBe(true);
        expect(result.decoration).toBe('underline');
        expect(result.color).toBe(p.accent);
    });

    it('opts.color override (ex: filet danger de la fiche adversaire)', () => {
        const result = h3('Dangerosité', p, { color: p.danger }) as ContentText;
        expect(result.color).toBe(p.danger);
    });
});

describe('labelValue (pdf-engine-v2.ts:709-710, T9)', () => {
    it('label en majuscules gras accent suivi de " : ", valeur en pre-wrap', () => {
        const result = labelValue('naissance', 'Paris, 01/01/1990', p) as ContentText;
        expect(Array.isArray(result.text)).toBe(true);
        const [labelSpan, valueSpan] = result.text as [ContentText, ContentText];
        expect(labelSpan.text).toBe('NAISSANCE : ');
        expect(labelSpan.bold).toBe(true);
        expect(labelSpan.color).toBe(p.accent);
        expect(valueSpan.text).toBe('Paris, 01/01/1990');
        expect(result.preserveLeadingSpaces).toBe(true);
    });

    it('opts (fontSize/valueColor/valueBold) répercutés', () => {
        const result = labelValue('heure h', '08:00', p, {
            fontSize: 14,
            valueColor: p.accent,
            valueBold: true,
        }) as ContentText;
        expect(result.fontSize).toBe(14);
        const valueSpan = (result.text as ContentText[])[1] as ContentText;
        expect(valueSpan.color).toBe(p.accent);
        expect(valueSpan.bold).toBe(true);
    });
});

describe('card (OrderPdfStyle.kt:121-122, T8 — D8 pdfv3-design-fix/DEFAUTS.md)', () => {
    it('est une table 1x1 SANS fillColor par défaut (transparente, comme .box qui ne porte aucun `background`, print-style.ts:73-74)', () => {
        const result = card([{ text: 'contenu' }], p) as ContentTable;
        expect(result.table.body).toHaveLength(1);
        expect(result.table.body[0]).toHaveLength(1);
        const cell = result.table.body[0]?.[0] as ContentStack & { fillColor?: string };
        expect(cell.fillColor).toBeUndefined();
        expect(cell.stack).toEqual([{ text: 'contenu' }]);
    });

    it('opts.fillColor pose explicitement une couleur de fond', () => {
        const result = card([{ text: 'x' }], p, { fillColor: '#123456' }) as ContentTable;
        const cell = result.table.body[0]?.[0] as { fillColor?: string };
        expect(cell.fillColor).toBe('#123456');
    });

    it('la bordure reste toujours p.border, indépendamment de opts.fillColor', () => {
        const result = card([{ text: 'x' }], p) as ContentTable;
        const cell = result.table.body[0]?.[0] as { borderColor?: string[] };
        expect(cell.borderColor).toEqual([p.border, p.border, p.border, p.border]);
    });
});

describe('accentCard (OrderPdfStyle.kt:131-136, T4 section 4/9)', () => {
    it.each([
        ['accent', () => p.accent],
        ['danger', () => p.danger],
        ['warning', () => p.warning],
        ['uda', () => p.uda],
    ] as const)('la couleur du liseré suit kind=%s', (kind, expected) => {
        const result = accentCard('Titre', [{ text: 'corps' }], p, kind) as ContentTable;
        const stripeCell = result.table.body[0]?.[0] as { fillColor?: string };
        expect(stripeCell.fillColor).toBe(expected());
    });

    it('title=null n\'ajoute pas de ligne de titre', () => {
        const withTitle = accentCard('Titre', [{ text: 'corps' }], p, 'accent') as ContentTable;
        const withoutTitle = accentCard(null, [{ text: 'corps' }], p, 'accent') as ContentTable;
        const bodyCellWith = withTitle.table.body[0]?.[1] as ContentStack;
        const bodyCellWithout = withoutTitle.table.body[0]?.[1] as ContentStack;
        expect(bodyCellWith.stack.length).toBeGreaterThan(bodyCellWithout.stack.length);
    });
});

describe('grid2 (OrderPdfStyle.kt:115-116, T7)', () => {
    it('deux colonnes de largeur "*" séparées par columnGap', () => {
        const result = grid2([{ text: 'gauche' }], [{ text: 'droite' }]) as ContentColumns;
        expect(result.columns).toHaveLength(2);
        expect(result.columns[0]).toMatchObject({ width: '*' });
        expect(result.columns[1]).toMatchObject({ width: '*' });
        expect(result.columnGap).toBeGreaterThan(0);
    });

    it('gapPt explicite prioritaire sur mm(6)', () => {
        const result = grid2([], [], 12) as ContentColumns;
        expect(result.columnGap).toBe(12);
    });
});

describe('pill (OrderPdfStyle.kt:137-139, T11/T12)', () => {
    it('table 1x1 avec bordure accent', () => {
        const result = pill('DLT', p) as ContentTable;
        expect(result.table.body).toHaveLength(1);
        expect(result.layout).toBe(LAYOUT_PILL);
    });

    it('opts.index préfixe un numéro gras accent (port pdf-engine-v2.ts:1047)', () => {
        const result = pill('Alpha', p, { index: 0 }) as ContentTable;
        const cell = result.table.body[0]?.[0] as ContentText;
        const spans = cell.text as ContentText[];
        expect(spans[0]?.text).toBe('1 ');
        expect(spans[0]?.bold).toBe(true);
        expect(spans[1]?.text).toBe('Alpha');
    });

    it('opts.fillColor/textColor répercutés sur la cellule', () => {
        const result = pill('Outil', p, { fillColor: p.warning, textColor: '#000000' }) as ContentTable;
        const cell = result.table.body[0]?.[0] as { fillColor?: string; color?: string };
        expect(cell.fillColor).toBe(p.warning);
        expect(cell.color).toBe('#000000');
    });
});

describe('pillRow (T7, T11)', () => {
    it('découpe en lignes de perRow, complète la dernière avec une cellule vide', () => {
        const result = pillRow(['a', 'b', 'c', 'd', 'e'], p, { perRow: 2 }) as ContentTable;
        // Grille pleine largeur (04/12/2026) : gouttière horizontale de 3 pt,
        // aucune bordure propre (chaque pilule dessine la sienne).
        expect(result.layout).toBe(LAYOUT_PILL_GRID);
        expect(result.table.body).toHaveLength(3);
        result.table.body.forEach((row) => expect(row).toHaveLength(2));
        expect(result.table.body[2]?.[1]).toEqual({ text: '' });
    });

    it('perRow par défaut = 4', () => {
        const result = pillRow(['a', 'b', 'c', 'd', 'e'], p) as ContentTable;
        expect(result.table.body[0]).toHaveLength(4);
        expect(result.table.body).toHaveLength(2);
    });

    it('numbered=true numérote correctement (0-based -> "1 ", "2 "...) — voir note en tête de fichier sur badgeRow/numbered', () => {
        const result = pillRow(['x', 'y', 'z'], p, { perRow: 2, numbered: true }) as ContentTable;
        const firstCell = result.table.body[0]?.[0] as ContentTable;
        const secondCell = result.table.body[0]?.[1] as ContentTable;
        const thirdCell = result.table.body[1]?.[0] as ContentTable;
        const numberOf = (cell: ContentTable): string | undefined => {
            const inner = cell.table.body[0]?.[0] as ContentText;
            const spans = inner.text as ContentText[];
            return spans[0]?.text as string | undefined;
        };
        expect(numberOf(firstCell)).toBe('1 ');
        expect(numberOf(secondCell)).toBe('2 ');
        expect(numberOf(thirdCell)).toBe('3 ');
    });

    it('items vide -> Content neutre (pas de table)', () => {
        const result = pillRow([], p);
        expect(result).toEqual({ text: '' });
    });
});

describe('badgeRow (pdf-engine-v2.ts:757, T11 — redesign flow premium, revue design 2026-08-10)', () => {
    it('badge premium (canvas arrondi + texte accent superposé), items courts -> une seule rangée', () => {
        const items = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
        const result = badgeRow(items, p) as ContentStack;
        expect(result.stack).toHaveLength(1); // tous les items tiennent sur une seule rangée (flow)
        const row = result.stack[0] as ContentColumns;
        expect(row.columns).toHaveLength(7);
        const firstCol = row.columns[0] as { stack: Content[] };
        const chip = (firstCol.stack[0] as ContentStack).stack;
        const canvasNode = chip[0] as ContentCanvas;
        const textNode = chip[1] as ContentText;
        expect(canvasNode.canvas[0]).toMatchObject({ type: 'rect', r: expect.any(Number) });
        expect(textNode.text).toBe('A');
        expect(textNode.color).toBe(p.accent);
    });

    it('empaquetage en flow : passe à la rangée suivante quand la largeur cumulée dépasse le conteneur (jamais de grille perRow figée)', () => {
        // 3 items larges (10 caractères) dans le conteneur de repli mm(70) —
        // 2 tiennent sur la 1re rangée, le 3e est reporté sur la 2e.
        const items = ['AAAAAAAAAA', 'BBBBBBBBBB', 'CCCCCCCCCC'];
        const result = badgeRow(items, p) as ContentStack;
        expect(result.stack.length).toBeGreaterThanOrEqual(2);
        const row1 = result.stack[0] as ContentColumns;
        expect(row1.columns.length).toBeLessThan(3);
    });

    it('opts.perRow est ignoré (flow automatique, plus de grille figée) — n’empêche pas le rendu', () => {
        const result = badgeRow(['A', 'B', 'C'], p, { perRow: 2 }) as ContentStack;
        expect(result.stack).toHaveLength(1);
        const row = result.stack[0] as ContentColumns;
        expect(row.columns).toHaveLength(3);
    });
});

describe('kvTable (.k strategica, OrderPdfStyle.kt:114)', () => {
    it('une ligne par entrée, label gras fillColor cardAlt', () => {
        const result = kvTable(
            [
                ['Statut', 'Confirmé'],
                ['Cellule', 'Alpha'],
            ],
            p,
        ) as ContentTable;
        expect(result.table.body).toHaveLength(2);
        const labelCell = result.table.body[0]?.[0] as { text?: string; bold?: boolean; fillColor?: string };
        expect(labelCell.text).toBe('Statut');
        expect(labelCell.bold).toBe(true);
        expect(labelCell.fillColor).toBe(p.cardAlt);
        expect(result.layout).toBe(LAYOUT_BORDERED);
    });
});

describe('figure (fit préserve le ratio, T15/§3.3 — SANS encadré, directive Nico 2026-08-10)', () => {
    it('dataUrl valide -> { image, fit } DIRECT, aucun cadre/table autour', () => {
        const result = figure('data:image/jpeg;base64,AAA', [100, 80], p) as ContentImage;
        expect('table' in (result as object)).toBe(false);
        expect(result.image).toBe('data:image/jpeg;base64,AAA');
        expect(result.fit).toEqual([100, 80]);
    });

    it('dataUrl null -> AUCUNE clé image (jamais de <img> vide qui ferait échouer pdfkit)', () => {
        const result = figure(null, [100, 80], p);
        expect('image' in (result as object)).toBe(false);
        expect('table' in (result as object)).toBe(false);
        expect(result).toEqual({ text: '' });
    });

    it('dataUrl vide ("") traité comme absent', () => {
        const result = figure('', [100, 80], p);
        expect(result).toEqual({ text: '' });
    });

    it('caption ajoute une légende discrète (fine, non grasse, p.muted) sous la photo', () => {
        const result = figure('data:image/jpeg;base64,AAA', [100, 80], p, 'Détail') as ContentStack;
        expect(result.stack).toHaveLength(2);
        const captionNode = result.stack[1] as ContentText;
        expect(captionNode.text).toBe('Détail');
        expect(captionNode.bold).toBeUndefined();
        expect(captionNode.color).toBe(p.muted);
        expect(captionNode.alignment).toBe('center');
        expect(captionNode.fontSize).toBeLessThan(12);
    });
});

// Galerie ADAPTATIVE (décision 44, `layoutGallery` de `shared/photo-layout.ts`) :
// remplace « une photo par page » (directive 2026-08-10). Les tests de
// structure de l'ancienne galerie sont réécrits sur la nouvelle : même titre,
// même convention de saut de page, mêmes légendes et badges d'outils, mais
// 2 portraits ou 4 captures d'écran par page, plans seuls, jamais d'image
// agrandie au-delà de 150 ppi (« basse définition »).

/** Tous les nœuds d'un arbre pdfmake (stack, columns, table), en profondeur. */
function walk(node: unknown): Record<string, unknown>[] {
    if (!node || typeof node !== 'object') return [];
    if (Array.isArray(node)) return node.flatMap(walk);
    const n = node as Record<string, unknown>;
    const children = [n.stack, n.columns, n.text, (n.table as { body?: unknown } | undefined)?.body].filter((c) => c !== undefined);
    return [n, ...children.flatMap(walk)];
}
const imagesOf = (page: Content): ContentImage[] => walk(page).filter((n) => 'image' in n) as unknown as ContentImage[];
const textsOf = (page: Content): string[] => walk(page).map((n) => n.text).filter((t): t is string => typeof t === 'string');
function titleOf(page: Content): string {
    const h2Node = (page as ContentStack).stack[0] as ContentStack;
    const line = h2Node.stack[0] as { text: ContentText[] };
    return line.text.map((t) => t.text).join('');
}

describe('galleryPages — galerie adaptative (décision 44, OrderHtmlPhotos.kt:69-92)', () => {
    const photosBase64: Record<string, string> = {
        'photo-1': 'img1', 'photo-2': 'img2', 'photo-3': 'img3', 'photo-4': 'img4', 'img_plan_1': 'plan1',
    };
    const PORTRAIT = { widthPx: 1500, heightPx: 2000 };
    const PAYSAGE = { widthPx: 4000, heightPx: 3000 };
    const ECRAN = { widthPx: 1080, heightPx: 2340 };
    const sizes = (map: Record<string, { widthPx: number; heightPx: number }>) => (id: string) => map[id] ?? null;
    const photos = (n: number): OiPhotoMeta[] => Array.from({ length: n }, (_, i) => makePhoto({ id: `photo-${i + 1}` }));

    it('photos=[] -> [] (section omise, §3.4.1)', () => {
        expect(galleryPages('Titre', [], {}, p, geo)).toEqual([]);
    });

    it('3 photos paysage (ou de taille inconnue, repli 4:3) -> 3 pages titrées « TITRE — PHOTO i/N », jamais « (suite) »', () => {
        const pages = galleryPages('Galerie test', photos(3), photosBase64, p, geo);
        expect(pages.map(titleOf)).toEqual(['GALERIE TEST — PHOTO 1/3', 'GALERIE TEST — PHOTO 2/3', 'GALERIE TEST — PHOTO 3/3']);
        pages.forEach((page) => expect(titleOf(page)).not.toMatch(/\(suite\)/i));
        pages.forEach((page) => expect(imagesOf(page)).toHaveLength(1));
    });

    it('2 portraits -> UNE page, côte à côte, « PHOTOS 1-2/2 »', () => {
        const pages = galleryPages('Galerie', photos(2), photosBase64, p, geo, sizes({ 'photo-1': PORTRAIT, 'photo-2': PORTRAIT }));
        expect(pages).toHaveLength(1);
        expect(titleOf(pages[0] as Content)).toBe('GALERIE — PHOTOS 1-2/2');
        const images = imagesOf(pages[0] as Content);
        expect(images).toHaveLength(2);
        images.forEach((img) => expect((img.fit as number[])[0]).toBeLessThanOrEqual((geo.contentWidthPt - 12) / 2 + 0.01));
    });

    it('4 captures de téléphone -> UNE page paysage ; 3 captures gardent la taille de cellule', () => {
        const four = galleryPages('G', photos(4), photosBase64, p, geo, sizes({ 'photo-1': ECRAN, 'photo-2': ECRAN, 'photo-3': ECRAN, 'photo-4': ECRAN }));
        expect(four).toHaveLength(1);
        expect(imagesOf(four[0] as Content)).toHaveLength(4);
        const three = galleryPages('G', photos(3), photosBase64, p, geo, sizes({ 'photo-1': ECRAN, 'photo-2': ECRAN, 'photo-3': ECRAN }));
        const w4 = (imagesOf(four[0] as Content)[0]?.fit as number[])[0];
        const w3 = (imagesOf(three[0] as Content)[0]?.fit as number[])[0];
        expect(w3).toBeCloseTo(w4 as number, 6);
    });

    it('ordre de saisie gardé, formes jamais mélangées sur une page', () => {
        const pages = galleryPages('G', photos(4), photosBase64, p, geo, sizes({ 'photo-1': PAYSAGE, 'photo-2': PORTRAIT, 'photo-3': PORTRAIT, 'photo-4': PAYSAGE }));
        expect(pages.map((page) => imagesOf(page).map((i) => i.image))).toEqual([['img1'], ['img2', 'img3'], ['img4']]);
    });

    it('une capture de carte (id img_plan_…) est seule sur sa page, même de forme portrait', () => {
        const metas = [makePhoto({ id: 'photo-1' }), makePhoto({ id: 'img_plan_1' }), makePhoto({ id: 'photo-2' })];
        const pages = galleryPages('G', metas, photosBase64, p, geo, sizes({ 'photo-1': PORTRAIT, img_plan_1: PORTRAIT, 'photo-2': PORTRAIT }));
        expect(pages.map((page) => imagesOf(page).map((i) => i.image))).toEqual([['img1'], ['plan1'], ['img2']]);
    });

    it('miniature : jamais agrandie au-delà de 150 ppi, mention « basse définition » sous l’image', () => {
        const pages = galleryPages('G', photos(1), photosBase64, p, geo, sizes({ 'photo-1': { widthPx: 160, heightPx: 120 } }));
        const [img] = imagesOf(pages[0] as Content);
        expect((img?.fit as number[])[0]).toBeLessThanOrEqual((160 / 150) * 72 + 0.01);
        expect(textsOf(pages[0] as Content)).toContain('basse définition');
        // Une photo assez définie n'a pas la mention.
        const nette = galleryPages('G', photos(1), photosBase64, p, geo, sizes({ 'photo-1': PAYSAGE }));
        expect(textsOf(nette[0] as Content)).not.toContain('basse définition');
    });

    it('image minuscule (1×1 px) : légende, mention et badges gardent la largeur de la CELLULE, jamais celle de l’image', () => {
        // Gate CI volumetric-stress (C5) : une image de 1 px posée à 150 ppi
        // mesure 0,48 pt ; la légende composée dans une colonne aussi étroite
        // tombait un caractère par ligne, débordait sur une page blanche et
        // n'était plus lisible (« rien n'est tronqué »).
        const TINY = { widthPx: 1, heightPx: 1 };
        const metas = [makePhoto({ id: 'photo-1', customTitle: 'Bapteme terrain zmspcp_vol_1 — cliche 1', tools: '["Pied de biche"]' }), makePhoto({ id: 'photo-2' })];
        const pages = galleryPages('G', metas, photosBase64, p, geo, sizes({ 'photo-1': TINY, 'photo-2': TINY }));
        expect(pages).toHaveLength(1);
        const cellWidth = (geo.contentWidthPt - 12) / 2;
        const cells = walk(pages[0]).filter((n) => typeof n.width === 'number' && Array.isArray(n.stack));
        const captionCell = cells.find((c) => textsOf(c as unknown as Content).includes('Bapteme terrain zmspcp_vol_1 — cliche 1'));
        expect(captionCell?.width as number).toBeCloseTo(cellWidth, 1);
        const [img] = imagesOf(pages[0] as Content);
        expect((img?.fit as number[])[0]).toBeLessThanOrEqual((1 / 150) * 72 + 0.01);
    });

    it('convention de saut de page : pageBreak "before" sur toutes sauf la première', () => {
        const pages = galleryPages('Galerie', photos(3), photosBase64, p, geo);
        expect((pages[0] as { pageBreak?: string }).pageBreak).toBeUndefined();
        expect((pages[1] as { pageBreak?: string }).pageBreak).toBe('before');
    });

    it('une photo absente de photosBase64 est ignorée (pas de figure vide)', () => {
        const metas = [makePhoto({ id: 'photo-1' }), makePhoto({ id: 'photo-missing' })];
        const pages = galleryPages('Galerie', metas, { 'photo-1': 'img1' }, p, geo);
        expect(pages).toHaveLength(1);
        expect(titleOf(pages[0] as Content)).toBe('GALERIE — PHOTO 1/1');
    });

    it('tools JSON corrompu ("{{") ne lève pas et ne produit aucun badge ; outils valides + other_tools : badges premium', () => {
        expect(() => galleryPages('Galerie', [makePhoto({ id: 'photo-1', tools: '{{' })], photosBase64, p, geo)).not.toThrow();
        const bare = galleryPages('Galerie', [makePhoto({ id: 'photo-1', tools: '{{' })], photosBase64, p, geo);
        // Un badge est un rectangle arrondi (le filet du titre h2, lui, n'en est pas un).
        const isChip = (n: Record<string, unknown>): boolean => Array.isArray(n.canvas) && (n.canvas as { r?: number }[]).some((c) => c.r !== undefined);
        expect(walk(bare[0]).some(isChip)).toBe(false);
        const tooled = galleryPages('Galerie', [makePhoto({ id: 'photo-1', tools: '["Pied de biche"]', other_tools: 'Bélier' })], photosBase64, p, geo);
        expect(textsOf(tooled[0] as Content)).toEqual(expect.arrayContaining(['PIED DE BICHE', 'BÉLIER']));
        const chip = walk(tooled[0]).find(isChip) as unknown as ContentCanvas;
        expect(chip.canvas[0]).toMatchObject({ type: 'rect', r: expect.any(Number) });
    });

    it('customTitle utilisé comme légende si renseigné, sinon repli sur le titre (la légende par défaut est posée en amont, `withDefaultCaptions`)', () => {
        const custom = galleryPages('Porte principale', [makePhoto({ id: 'photo-1', customTitle: 'Vue de face' })], photosBase64, p, geo);
        const fallback = galleryPages('Porte principale', [makePhoto({ id: 'photo-1' })], photosBase64, p, geo);
        expect(textsOf(custom[0] as Content)).toContain('Vue de face');
        expect(textsOf(fallback[0] as Content)).toContain('Porte principale');
        expect(textsOf(fallback[0] as Content)).not.toContain('Porte principale - Détail');
    });

    it('bug PDF-GALLERY-16-9 : les images tiennent dans la page RÉELLE sous le titre, en A4 ET en 16:9', () => {
        for (const g of [pageGeometry('a4'), pageGeometry('16:9')]) {
            const pages = galleryPages('Galerie', photos(1), photosBase64, p, g, sizes({ 'photo-1': PAYSAGE }));
            const [img] = imagesOf(pages[0] as Content);
            expect((img?.fit as number[])[1]).toBeLessThanOrEqual(g.contentHeightPt - 48);
        }
        const a4 = imagesOf(galleryPages('G', photos(1), photosBase64, p, pageGeometry('a4'), sizes({ 'photo-1': PAYSAGE }))[0] as Content)[0];
        const w169 = imagesOf(galleryPages('G', photos(1), photosBase64, p, pageGeometry('16:9'), sizes({ 'photo-1': PAYSAGE }))[0] as Content)[0];
        expect((w169?.fit as number[])[1]).toBeLessThan((a4?.fit as number[])[1] as number);
    });
});

describe('légendes de galerie trop longues pour la page', () => {
    const sizeOf = (): { widthPx: number; heightPx: number } => ({ widthPx: 4000, heightPx: 3000 });
    const captionsOf = (pages: Content[]): string[] => {
        const out: string[] = [];
        JSON.stringify(pages, (_k, v: unknown) => {
            if (v && typeof v === 'object' && 'characterSpacing' in v && 'text' in v) out.push(String((v as { text: unknown }).text));
            return v;
        });
        return out;
    };

    it.each(['galleryPages', 'splitGalleryPages'] as const)('%s : une légende de 5000 caractères est raccourcie (« … »), une courte reste entière', (fn) => {
        const build = fn === 'galleryPages' ? galleryPages : splitGalleryPages;
        const long = 'Portail vert, digicode 4521B, chien dans la cour. '.repeat(100);
        const [cap] = captionsOf(build('G', [makePhoto({ id: 'a', customTitle: long })], { a: 'img' }, p, geo, sizeOf));
        expect(cap!.endsWith('…')).toBe(true);
        expect(cap!.length).toBeLessThan(long.length);
        expect(captionsOf(build('G', [makePhoto({ id: 'a', customTitle: 'Portail vert' })], { a: 'img' }, p, geo, sizeOf))).toEqual(['Portail vert']);
    });
});

describe('splitGalleryPages — « Baptême terrain » (décision 46)', () => {
    const base64 = { a: 'imgA', b: 'imgB', c: 'imgC', d: 'imgD', e: 'imgE' };
    const metas = (...ids: string[]): OiPhotoMeta[] => ids.map((id) => makePhoto({ id }));
    const sized = (map: Record<string, [number, number]>) => (id: string) => (map[id] ? { widthPx: map[id][0], heightPx: map[id][1] } : null);
    const body = (page: Content): Record<string, unknown> => (page as ContentStack).stack[1] as unknown as Record<string, unknown>;

    it('deux paysages : une page, empilés, entiers (décision 04/12/2026)', () => {
        const pages = splitGalleryPages('Baptême', metas('a', 'b'), base64, p, geo, sized({ a: [4000, 3000], b: [4000, 3000] }));
        expect(pages).toHaveLength(1);
        const b = body(pages[0]!);
        expect(b.columns).toBeUndefined();
        expect(b.stack).toHaveLength(2);
    });

    it('deux photos très larges de largeurs différentes : l’une sous l’autre, jamais deux colonnes qui débordent', () => {
        const pages = splitGalleryPages('Baptême', metas('a', 'b'), base64, p, geo, sized({ a: [4000, 1800], b: [4000, 2000] }));
        expect(body(pages[0]!).columns).toBeUndefined();
        expect(body(pages[0]!).stack).toHaveLength(2);
    });

    it('ancien OI à 5 photos : toutes imprimées, deux par page, numérotées sur le total', () => {
        const pages = splitGalleryPages('Baptême', metas('a', 'b', 'c', 'd', 'e'), base64, p, geo);
        expect(pages.map(titleOf)).toEqual(['BAPTÊME — PHOTOS 1-2/5', 'BAPTÊME — PHOTOS 3-4/5', 'BAPTÊME — PHOTO 5/5']);
        pages.forEach((page) => expect((page as ContentStack).pageBreak).toBe('before'));
    });

    it('aucune photo avec image : aucune page', () => {
        expect(splitGalleryPages('Baptême', metas('z'), base64, p, geo)).toEqual([]);
    });
});

describe('galleryToolsReservePt (SPEC-PDF-DEFINITIF §5, axe A3 — correctif D3 ; empaquetage en flow, revue design 2026-08-10)', () => {
    const boxWidthPt = 400;
    const letters = (n: number): string[] => Array.from({ length: n }, () => 'A');

    it('réserve NULLE sans outil (non-régression stricte des galeries sans outil)', () => {
        expect(galleryToolsReservePt([], boxWidthPt)).toBe(0);
    });

    it('réserve croissante avec le nombre de rangées (empaquetage en flow : 15 items courts tiennent sur 1 rangée dans 400pt, le 16e force une 2e rangée)', () => {
        const one = galleryToolsReservePt(letters(1), boxWidthPt);
        const fifteen = galleryToolsReservePt(letters(15), boxWidthPt);
        const sixteen = galleryToolsReservePt(letters(16), boxWidthPt);
        expect(one).toBeGreaterThan(0);
        expect(fifteen).toBe(one);
        expect(sixteen).toBeGreaterThan(fifteen);
    });

    it('16 outils courts => 2 rangées exactement (plus de grille à perRow figé, empaquetage en flow)', () => {
        const one = galleryToolsReservePt(letters(1), boxWidthPt);
        const sixteen = galleryToolsReservePt(letters(16), boxWidthPt);
        const oneRowHeight = one - mm(2);
        expect(sixteen - mm(2)).toBeCloseTo(2 * oneRowHeight, 6);
    });

    it('un libellé très long (repli aux espaces uniquement, cap de largeur de chip) réserve plus qu\'un libellé court', () => {
        const short = galleryToolsReservePt(['HDR50'], boxWidthPt);
        const long = galleryToolsReservePt(['Bélier hydraulique lourd de dernière génération à double poignée'], boxWidthPt);
        expect(long).toBeGreaterThan(short);
    });

    it('galleryAllTools combine tools JSON et other_tools (même assemblage que le rendu)', () => {
        expect(galleryAllTools(makePhoto({ tools: '["A","B"]', other_tools: 'C' }))).toEqual(['A', 'B', 'C']);
        expect(galleryAllTools(makePhoto({ tools: '{{', other_tools: '' }))).toEqual([]);
    });

    it('galleryPages : la place des badges d’outils est retirée à la hauteur des images, jamais sous le plancher mm(40)', () => {
        const photosBase64 = { 'photo-1': 'img1' };
        const PAYSAGE = (): { widthPx: number; heightPx: number } => ({ widthPx: 4000, heightPx: 3000 });
        const heightOf = (photos: OiPhotoMeta[]): number => {
            const pages = galleryPages('Galerie', photos, photosBase64, p, geo, PAYSAGE);
            const image = walk(pages[0]).find((n) => 'image' in n) as unknown as ContentImage;
            return (image.fit as number[])[1] as number;
        };

        const without = heightOf([makePhoto({ id: 'photo-1' })]);
        const withTools = heightOf([makePhoto({ id: 'photo-1', tools: '["HDR50","Bélier lourd","VIGIK"]', other_tools: 'Bfldkngnfl' })]);
        expect(without).toBeLessThanOrEqual(mm(photoPageGalleryHeightMm(geo.contentHeightPt)));
        expect(withTools).toBeLessThan(without);
        expect(withTools).toBeGreaterThanOrEqual(mm(40));

        // Plancher jamais franchi, même avec un déluge d'outils.
        const many = Array.from({ length: 200 }, (_, i) => `Outil numéro ${i} très long pour replier`);
        const flooded = heightOf([makePhoto({ id: 'photo-1', tools: JSON.stringify(many) })]);
        expect(flooded).toBeGreaterThanOrEqual(mm(40) - 0.01);
    });
});

describe('LAYOUT_BORDERED / LAYOUT_PILL / LAYOUT_NONE — géométrie de base', () => {
    it('LAYOUT_BORDERED : bordure 1pt', () => {
        expect(LAYOUT_BORDERED.hLineWidth?.(0, {} as never)).toBe(1);
        expect(LAYOUT_BORDERED.vLineWidth?.(0, {} as never)).toBe(1);
    });

    it('LAYOUT_PILL : bordure 1pt, marges 2/9', () => {
        expect(LAYOUT_PILL.hLineWidth?.(0, {} as never)).toBe(1);
        expect(LAYOUT_PILL.paddingLeft?.(0, {} as never)).toBe(9);
        expect(LAYOUT_PILL.paddingTop?.(0, {} as never)).toBe(2);
    });

    it('LAYOUT_NONE : aucune bordure', () => {
        expect(LAYOUT_NONE.hLineWidth?.(0, {} as never)).toBe(0);
        expect(LAYOUT_NONE.vLineWidth?.(0, {} as never)).toBe(0);
    });
});
