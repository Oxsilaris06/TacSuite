/**
 * oi-pdf-execution-blocks.test.ts — Bloc « EXÉCUTION » (captures Nico du
 * 04/12/2026) :
 *  - la chronologie, déjà un tableau de temps, ne porte plus le cadre/carte
 *    englobant redondant « Chronologie Prévisionnelle » (un seul niveau) ;
 *  - les hypothèses d'ensemble sont une LISTE À PUCES dans la même carte à
 *    liseré que « Conduite à tenir générale » (CAT Générales), plus une
 *    pastille par hypothèse.
 */
import { describe, expect, it } from 'vitest';
import type { Content } from 'pdfmake/interfaces';

import { buildOiDocDefinition } from '@oi/pdf/document-builder.js';
import { PDF_LIGHT } from '@oi/pdf/theme.js';
import type { OiFormData, OiPdfCollectedData } from '@shared/types/contracts.js';

interface LooseNode {
    text?: unknown;
    table?: { widths?: unknown[]; body?: LooseNode[][] };
    stack?: LooseNode[];
    fillColor?: string;
    bold?: boolean;
    [key: string]: unknown;
}

const collect = (formData: OiFormData): OiPdfCollectedData => ({ formData, photosBase64: {}, isDark: false });

function nodes(dd: { content: Content }): LooseNode[] {
    const out: LooseNode[] = [];
    const visit = (node: unknown): void => {
        if (node === null || typeof node !== 'object') return;
        if (Array.isArray(node)) {
            node.forEach(visit);
            return;
        }
        out.push(node as LooseNode);
        Object.values(node).forEach(visit);
    };
    visit(dd.content);
    return out;
}

/** Carte à liseré (`accentCard`, blocks.ts) dont le premier titre est `title`. */
function accentCard(dd: { content: Content }, title: string): LooseNode | undefined {
    return nodes(dd).find(
        (n) =>
            Array.isArray(n.table?.widths) &&
            n.table.widths[0] === 6 &&
            n.table.widths[1] === '*' &&
            n.table?.body?.[0]?.[1]?.stack?.[0]?.text === title,
    );
}

const base = (over: Partial<OiFormData> = {}): OiFormData => ({
    missions_psig: 'INTERPELLER.',
    action_body_text: 'Action de test.',
    date_execution: '2026-12-04',
    heure_execution: '05:30',
    time_events: [
        { type: 'H', hour: '05:30', description: 'Top départ' },
        { type: 'H+1', hour: '06:30', description: 'Mise en place' },
    ],
    hypotheses: ['Fuite par le jardin', 'Prise d’otage au premier étage'],
    cat_generales: '- Rester groupés\n- Progresser par bonds',
    ...over,
});

describe('EXÉCUTION — chronologie à un seul niveau', () => {
    it('le tableau « Heure / Événement » est rendu sans la carte « Chronologie Prévisionnelle »', () => {
        const dd = buildOiDocDefinition(collect(base()), { format: 'a4' });
        const json = JSON.stringify(dd);
        expect(json, 'aucun cadre redondant').not.toContain('Chronologie Prévisionnelle');
        expect(json, 'le tableau de temps reste').toContain('"text":"Heure"');
        expect(json).toContain('"text":"Événement"');
        // Le tableau est une grille de 2 colonnes, plus une carte à liseré.
        expect(accentCard(dd, 'Chronologie Prévisionnelle')).toBeUndefined();
    });

    it('section Chronologie retirée : le tableau et ses événements disparaissent (titre absent par construction)', () => {
        const fd = base({ oi_sections: { complete: { removed: ['chronologie'], titles: {} } } });
        const json = JSON.stringify(buildOiDocDefinition(collect(fd), { format: 'a4' }));
        expect(json).not.toContain('Top départ');
        expect(json).not.toContain('"text":"Heure"');
    });
});

describe("EXÉCUTION — hypothèses d'ensemble en liste à puces, même carte que CAT Générales", () => {
    it("une seule carte à liseré « Hypothèses d'ensemble », une puce par hypothèse, aucun « H1 : »", () => {
        const dd = buildOiDocDefinition(collect(base()), { format: 'a4' });
        const json = JSON.stringify(dd);
        const card = accentCard(dd, "Hypothèses d'ensemble");
        expect(card, 'carte à liseré présente').toBeDefined();
        expect(card?.table?.body?.[0]?.[1]?.fillColor).toBe(PDF_LIGHT.cardAlt);
        expect((json.match(/"text":"• "/g) ?? []).length, 'une puce par hypothèse').toBe(2);
        expect(json).toContain('Fuite par le jardin');
        expect(json).toContain('Prise d’otage au premier étage');
        expect(json).not.toContain('"H1 : "');
        expect(json).not.toContain('"H2 : "');
    });

    it('le liseré et le fond sont identiques à ceux de « CAT Générales » (Conduite à tenir générale)', () => {
        const dd = buildOiDocDefinition(collect(base()), { format: 'a4' });
        const hyp = accentCard(dd, "Hypothèses d'ensemble");
        const cat = accentCard(dd, 'CAT Générales');
        expect(hyp?.table?.widths).toEqual([6, '*']);
        expect(cat?.table?.widths).toEqual([6, '*']);
        expect(hyp?.table?.body?.[0]?.[1]?.fillColor).toBe(cat?.table?.body?.[0]?.[1]?.fillColor);
    });

    it('les puces restent des ancres d’édition (un champ hypothèse par ligne)', () => {
        const dd = buildOiDocDefinition(collect(base()), { format: 'a4' });
        const anchored = (dd as unknown as { pdfEditAnchors?: Array<{ selector: string; value: string }> }).pdfEditAnchors ?? [];
        expect(anchored.some((a) => a.selector.includes('.hypothese-input') && a.value === 'Fuite par le jardin')).toBe(true);
    });
});
