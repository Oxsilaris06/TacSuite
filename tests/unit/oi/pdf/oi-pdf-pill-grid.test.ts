/**
 * oi-pdf-pill-grid.test.ts — Grille des pilules du PDF (« Colonne
 * Progression », « Ordre de la rame VL », « Ordre de Pénétration »).
 *
 * Défaut signalé : cases coupées au bord droit, rangées décalées, grand vide
 * entre les cases (capture Nico du 04/12/2026). La grille doit répartir des
 * cases de largeur ÉGALE sur toute la carte, et chaque case doit remplir sa
 * colonne pour que le texte (numéro + trigramme/nom) ne déborde jamais.
 */
import { describe, expect, it } from 'vitest';

import { pillRow } from '@oi/pdf/blocks.js';
import { PDF_LIGHT } from '@oi/pdf/theme.js';

interface PillCellText {
    text?: string | Array<{ text: string }>;
}
interface PillContent {
    table: {
        widths: Array<'*' | 'auto'>;
        body: Array<Array<{ text?: string; table?: { widths: Array<'*' | 'auto'>; body: Array<Array<PillCellText>> } }>>;
    };
}

function asPill(content: unknown): PillContent {
    return content as PillContent;
}

function cellText(cell: PillContent['table']['body'][number][number]): string {
    const inner = cell.table?.body[0]?.[0]?.text;
    if (typeof inner === 'string') return inner;
    return (inner ?? []).map((part) => part.text).join('');
}

const ITEMS = ['ALF', 'BRV', 'CHL', 'DLT', 'ECH', 'FXT', 'GLF'];

describe('pillRow — cases égales, lisibles, ordre 1..N', () => {
    it('répartit 4 colonnes de largeur égale sur toute la carte', () => {
        const grid = asPill(pillRow(ITEMS, PDF_LIGHT, { numbered: true }));
        expect(grid.table.widths).toEqual(['*', '*', '*', '*']);
        expect(grid.table.body).toHaveLength(2);
        for (const row of grid.table.body) expect(row).toHaveLength(4);
    });

    it('chaque case remplit sa colonne (plus de grand vide ni de case coupée)', () => {
        const grid = asPill(pillRow(ITEMS, PDF_LIGHT, { numbered: true }));
        for (const row of grid.table.body) {
            for (const cell of row) {
                if (!cell.table) continue; // dernière rangée incomplète : case vide
                expect(cell.table.widths).toEqual(['*']);
            }
        }
    });

    it('affiche le numéro et le trigramme en entier, dans l’ordre 1..7', () => {
        const grid = asPill(pillRow(ITEMS, PDF_LIGHT, { numbered: true }));
        const texts = grid.table.body.flat().filter((cell) => cell.table).map(cellText);
        expect(texts).toEqual(['1 ALF', '2 BRV', '3 CHL', '4 DLT', '5 ECH', '6 FXT', '7 GLF']);
    });

    it('n’ajoute pas de case fantôme dans la dernière rangée incomplète', () => {
        const grid = asPill(pillRow(ITEMS, PDF_LIGHT, { numbered: true }));
        const last = grid.table.body[1] ?? [];
        expect(last[3]?.table).toBeUndefined();
        expect(last[2]?.table).toBeDefined();
    });
});
