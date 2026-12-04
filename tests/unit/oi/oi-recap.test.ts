/**
 * oi-recap.test.ts — Synthèse des éléments clés de la Finalisation.
 *
 * Défaut signalé : un champ long est coupé (« Hypothèses : RENAUD Laure sors
 * son chien av… »). Le rendu doit afficher TOUT le texte, sur plusieurs lignes,
 * et toutes les hypothèses — jamais `substring`.
 */
import { describe, expect, it } from 'vitest';

import { buildRecapHtml } from '@oi/recap.js';

const LONG_HYPOTHESIS =
    'RENAUD Laure sort son chien avec un collier rouge et un sac noir volumineux, elle traverse la rue principale avant de rejoindre son véhicule stationné plus loin.';
const SECOND_HYPOTHESIS = 'Un second véhicule gris stationne devant le portail vers 05:50.';

function recap(overrides: Partial<Parameters<typeof buildRecapHtml>[0]> = {}): string {
    return buildRecapHtml({
        dateOp: '2026-12-08',
        heure: '06:00',
        adversaries: ['DESAINT LEGER Sébastien'],
        india: ['FCE', 'CRX', 'GTD'],
        ao: ['ALF'],
        hypotheses: [LONG_HYPOTHESIS],
        ...overrides,
    });
}

describe('buildRecapHtml — aucun texte coupé', () => {
    it('affiche l’hypothèse longue EN ENTIER (aucune troncature à 30 caractères)', () => {
        const html = recap();
        expect(html).toContain(LONG_HYPOTHESIS);
        expect(html).not.toContain('RENAUD Laure sort son chien av<');
        expect(html).not.toContain('…');
    });

    it('affiche TOUTES les hypothèses, pas seulement la première', () => {
        const html = recap({ hypotheses: [LONG_HYPOTHESIS, SECOND_HYPOTHESIS] });
        expect(html).toContain(LONG_HYPOTHESIS);
        expect(html).toContain(SECOND_HYPOTHESIS);
    });

    it('échappe le HTML des hypothèses (pas d’injection dans la synthèse)', () => {
        const html = recap({ hypotheses: ['<img src=x onerror=alert(1)>'] });
        expect(html).not.toContain('<img');
        expect(html).toContain('&lt;img');
    });

    it('conserve les autres lignes de la synthèse', () => {
        const html = recap();
        expect(html).toContain('Opération du 08/12/2026 - H: 06:00');
        expect(html).toContain('Objectif 1 : DESAINT LEGER Sébastien');
        expect(html).toContain('Équipe INDIA : FCE, CRX, GTD');
        expect(html).toContain('Équipe AO : ALF');
    });
});
