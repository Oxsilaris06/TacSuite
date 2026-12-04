/**
 * oi-pdf-order-grids.test.ts — Section « ARTICULATION & ORDRES DE MOUVEMENT »
 * (captures Nico du 04/12/2026) : les trois cartes d'ordre sont EMPILÉES
 * pleine largeur (plus de `grid2` à demi-largeur où la carte « Colonne
 * Progression » débordait à droite), leurs cases sont de même taille, le
 * numéro ET le contenu sont en gras, et une grille plus haute qu'une page
 * continue sur des pages à titre distinct (jamais « (SUITE) »).
 *
 * Le défaut mesuré sur le PDF réel (cas de Nico, 7 libellés longs) :
 * `pdftotext -bbox` rend un mot à xMax 842,3 pt pour une page de 841,89 pt —
 * le texte sort de la page. La garde E1 du gate (`verify-structure.mjs`) le
 * vérifie désormais sur le PDF rendu.
 */
import { describe, expect, it } from 'vitest';
import type { Content } from 'pdfmake/interfaces';

import { buildOiDocDefinition } from '@oi/pdf/document-builder.js';
import { orderGrid } from '@oi/pdf/blocks.js';
import { PDF_LIGHT } from '@oi/pdf/theme.js';
import type { OiFormData, OiPdfCollectedData } from '@shared/types/contracts.js';

const PER_ROW = 4;
const GAP = 6;

const collect = (formData: OiFormData): OiPdfCollectedData => ({ formData, photosBase64: {}, isDark: false });

/** Long libellé réaliste : deux à trois lignes dans une case pleine largeur. */
const longLabel = (prefix: string, i: number): string =>
    `${prefix} ${String(i + 1).padStart(2, '0')} — GROUPE D'INTERVENTION SPÉCIALISÉ ${String(i + 1).padStart(2, '0')}`;

const orders = (count: number): Pick<OiFormData, 'rame_vl_order' | 'colonne_progression_order' | 'ordre_penetration_order' | 'place_chef'> => ({
    rame_vl_order: Array.from({ length: count }, (_, i) => longLabel('VÉHICULE BLINDÉ KODIAQ BANA', i)),
    colonne_progression_order: Array.from({ length: count }, (_, i) => longLabel('APPUI OBSERVATION LONGUE PORTÉE', i)),
    ordre_penetration_order: Array.from({ length: count }, (_, i) => longLabel('GROUPE INTERVENTION', i)),
    place_chef: 'PC mobile India 4',
});

interface LooseNode {
    stack?: LooseNode[];
    text?: unknown;
    table?: { widths?: unknown[]; body?: LooseNode[][] };
    columns?: unknown;
    pageBreak?: string;
    [key: string]: unknown;
}

const TITLE = 'ARTICULATION & ORDRES DE MOUVEMENT';

/** Toutes les pages (nœuds `stack` dont le premier enfant est le h2 de la section) du document. */
function sectionPages(dd: { content: Content }): LooseNode[] {
    const pages: LooseNode[] = [];
    const visit = (node: unknown): void => {
        if (node === null || typeof node !== 'object') return;
        if (Array.isArray(node)) {
            node.forEach(visit);
            return;
        }
        const o = node as LooseNode;
        const first = o.stack?.[0]?.stack?.[0];
        if (typeof first?.text === 'string' && first.text.includes(TITLE)) {
            pages.push(o);
        }
        Object.values(o).forEach(visit);
    };
    visit(dd.content);
    return pages;
}

function pageTitle(page: LooseNode): string {
    return String(page.stack?.[0]?.stack?.[0]?.text ?? '');
}

function allText(node: unknown): string {
    return JSON.stringify(node);
}

describe('orderGrid — cases de même taille, numéro et contenu en gras', () => {
    it('une seule table, colonnes pleine largeur séparées par une gouttière fixe', () => {
        const grid = orderGrid(['ALF', 'BRV', 'CHL', 'DLT', 'ECH'], PDF_LIGHT) as unknown as LooseNode;
        expect(grid.table?.widths).toEqual(['*', GAP, '*', GAP, '*', GAP, '*']);
        expect(grid.table?.body).toHaveLength(2);
        for (const row of grid.table?.body ?? []) expect(row).toHaveLength(PER_ROW * 2 - 1);
    });

    it('chaque case porte sa propre bordure (la hauteur de rangée est celle de la table, identique pour les 4 cases)', () => {
        const grid = orderGrid(['ALF', 'BRV', 'CHL', 'DLT'], PDF_LIGHT) as unknown as LooseNode;
        const contentCells = (grid.table?.body?.[0] ?? []).filter((cell) => cell.text !== undefined && cell.text !== '');
        expect(contentCells).toHaveLength(4);
        for (const cell of contentCells) {
            expect(cell).toHaveProperty('border');
            expect(cell.borderColor).toBeDefined();
        }
    });

    it('numéro ET contenu en gras, dans l’ordre 1..N', () => {
        const grid = orderGrid(['ALF', 'BRV'], PDF_LIGHT) as unknown as LooseNode;
        const runs = (grid.table?.body?.[0]?.[0]?.text ?? []) as Array<{ text: string; bold?: boolean }>;
        expect(runs.map((r) => r.text)).toEqual(['1 ', 'ALF']);
        for (const run of runs) expect(run.bold).toBe(true);
    });

    it('le numéro reste GLOBAL quand une page reprend la grille à la rangée suivante (startIndex)', () => {
        const grid = orderGrid(['ECH', 'FXT', 'GLF', 'HTL'], PDF_LIGHT, { startIndex: 4 }) as unknown as LooseNode;
        const runs = (grid.table?.body?.[0]?.[0]?.text ?? []) as Array<{ text: string }>;
        expect(runs[0]?.text).toBe('5 ');
    });

    it('une dernière rangée incomplète ne dessine aucune case fantôme', () => {
        const grid = orderGrid(['ALF', 'BRV', 'CHL', 'DLT', 'ECH'], PDF_LIGHT) as unknown as LooseNode;
        const last = grid.table?.body?.[1] ?? [];
        expect(last[2]).toEqual({ text: '' });
        expect(last[0]?.text).not.toBe('');
    });
});

describe('section 7 — disposition empilée pleine largeur (jamais de grid2)', () => {
    it('7 libellés longs : une seule page, les trois cartes dans l’ordre, aucune colonne côte à côte', () => {
        const dd = buildOiDocDefinition(collect(orders(7)), { format: 'a4' });
        const pages = sectionPages(dd);
        expect(pages.length, 'la section tient sur une page à 7 éléments').toBe(1);
        const page = pages[0] as LooseNode;
        expect(pageTitle(page)).toMatch(new RegExp(`^\\d+\\. ${TITLE}$`));
        expect(allText(page)).not.toContain('"columns"');

        const text = allText(page);
        const rame = text.indexOf('"Ordre Rame VL"');
        const colonne = text.indexOf('"Colonne Progression"');
        const penet = text.indexOf('"Ordre de Pénétration"');
        const place = text.indexOf('"PLACE DU CHEF');
        expect(rame).toBeGreaterThanOrEqual(0);
        expect(colonne).toBeGreaterThan(rame);
        expect(penet).toBeGreaterThan(colonne);
        expect(place).toBeGreaterThan(penet);
    });

    it.each([0, 1, 7, 20, 40] as const)('%i élément(s) par liste : génération sans refus, aucun débordement de colonne, tout le contenu présent', (count) => {
        const formData = orders(count);
        const dd = buildOiDocDefinition(collect(formData), { format: 'a4' });
        const pages = sectionPages(dd);
        expect(pages.length).toBeGreaterThanOrEqual(1);
        for (const page of pages) expect(allText(page)).not.toContain('"columns"');
        const text = allText(pages);
        for (const key of ['rame_vl_order', 'colonne_progression_order', 'ordre_penetration_order'] as const) {
            for (const label of formData[key] ?? []) expect(text).toContain(label);
        }
        expect(text).not.toContain('(SUITE)');
    });

    it('40 libellés longs (3 lignes par case) : la grille continue sur des pages titrées, numérotation continue, rien de perdu', () => {
        const formData = orders(40);
        const dd = buildOiDocDefinition(collect(formData), { format: 'a4' });
        const pages = sectionPages(dd);
        expect(pages.length, 'plusieurs pages nécessaires').toBeGreaterThan(1);
        // Chaque page porte son titre : la première le titre de section, les
        // suivantes un titre autoportant « — <carte> » (jamais « (SUITE) »).
        expect(pageTitle(pages[0] as LooseNode)).toMatch(new RegExp(`^\\d+\\. ${TITLE}$`));
        for (const page of pages.slice(1)) {
            expect(pageTitle(page)).toMatch(new RegExp(`^\\d+\\. ${TITLE} — `));
            expect(page.pageBreak).toBe('before');
        }
        const text = allText(pages);
        expect(text).not.toContain('(SUITE)');
        for (const key of ['rame_vl_order', 'colonne_progression_order', 'ordre_penetration_order'] as const) {
            for (const label of formData[key] ?? []) expect(text).toContain(label);
        }
        // La numérotation ne repart jamais à 1 au milieu d'une carte.
        for (let i = 1; i <= 40; i++) expect(text).toContain(`\"${i} \"`);
    });
});
