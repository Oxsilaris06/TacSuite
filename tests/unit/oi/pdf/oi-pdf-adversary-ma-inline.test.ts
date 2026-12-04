/**
 * oi-pdf-adversary-ma-inline.test.ts — Modes d'action (MA) de la fiche
 * adversaire (capture Nico du 04/12/2026) : la zone en bas à droite de la
 * fiche, aujourd'hui toujours vide, doit accueillir les MA COURTS ; des MA
 * longs gardent leur page dédiée. Le seuil est la hauteur RÉELLEMENT
 * disponible dans cette zone (mesurée), jamais un nombre de caractères.
 */
import { describe, expect, it } from 'vitest';
import { adversaryFicheMaPlacement, buildOiDocDefinition } from '@oi/pdf/document-builder.js';
import type { OiAdversary, OiFormData, OiPhotoMeta } from '@shared/types/contracts.js';

const JPEG = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//wAALCAAgABgBAREA/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAA/AKp//9k=';

const PHOTO: OiPhotoMeta = { id: 'p1', annotations: '[]', tools: '[]', other_tools: '', customTitle: '' };

function adversary(maList: string[]): OiAdversary {
    return {
        id: 'a1',
        nom_adversaire: 'DUPONT',
        date_naissance: '1995-06-12',
        lieu_naissance: 'TESTVILLE',
        profession_adversaire: 'Sans emploi',
        situation_familiale: 'Célibataire',
        stature_adversaire: '1,80 m',
        ethnie_adversaire: 'Européenne',
        signes_particuliers: 'Ras',
        substances_adversaire: 'Alcool',
        armes_connues: 'Couteau',
        antecedents_adversaire: "- Vol aggravé\n- Violence sur personne dépositaire de l'autorité publique",
        domicile_adversaire: '12 rue des Tests',
        volume_list: ['1 étage'],
        etat_esprit_list: ['Calme'],
        vehicules_list: ['VL gris'],
        attitude_adversaire: 'Fuite probable',
        me_list: ['Pied de biche'],
        ma_list: maList,
    };
}

const collect = (adv: OiAdversary): { formData: OiFormData; photosBase64: Record<string, string>; isDark: boolean } => ({
    formData: {
        adversaries: [adv],
        dynamic_photos: { photo_main_a1: [PHOTO] },
    },
    photosBase64: { p1: `data:image/jpeg;base64,${JPEG}` },
    isDark: false,
});

interface LooseNode {
    text?: unknown;
    stack?: LooseNode[];
    pageBreak?: string;
    [key: string]: unknown;
}

function nodes(dd: { content: unknown }): LooseNode[] {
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

/** Page de la fiche : son titre « N.M FICHE ADVERSAIRE : NOM » et son contenu IDENTITÉ. */
function fichePage(dd: { content: unknown }): LooseNode | undefined {
    return nodes(dd).find((n) => {
        const json = JSON.stringify(n);
        return json.includes('FICHE ADVERSAIRE : DUPONT') && json.includes('IDENTITÉ');
    });
}

const wordy = (n: number): string => 'Progresser par bonds courts en utilisant les couverts. '.repeat(n).trim();

describe('placement des MA courts dans la zone bas-droite de la fiche', () => {
    it('MA court : la zone mesurée accueille la carte, le seuil vient du besoin en points', () => {
        const placement = adversaryFicheMaPlacement(adversary(['Fuite à pied vers le nord']), { hasPhoto: true, format: 'a4' });
        expect(placement.zonePt).toBeGreaterThan(0);
        expect(placement.neededPt).toBeLessThanOrEqual(placement.zonePt);
        expect(placement.inline).toBe(true);
    });

    it('MA longs : le besoin dépasse la zone mesurée, la page dédiée reste', () => {
        const placement = adversaryFicheMaPlacement(adversary(Array.from({ length: 8 }, () => wordy(3))), { hasPhoto: true, format: 'a4' });
        expect(placement.zonePt).toBeGreaterThan(0);
        expect(placement.neededPt).toBeGreaterThan(placement.zonePt);
        expect(placement.inline).toBe(false);
    });

    it('le bord est exact : inline tant que le besoin mesuré tient, dédié dès qu’il dépasse', () => {
        let maxFit = 0;
        let zonePt = 0;
        for (let n = 1; n <= 2000; n += 5) {
            const p = adversaryFicheMaPlacement(adversary(['•'.repeat(0) + 'mot '.repeat(n)]), { hasPhoto: true, format: 'a4' });
            zonePt = p.zonePt;
            if (p.neededPt <= p.zonePt) maxFit = n;
            else break;
        }
        expect(maxFit).toBeGreaterThan(0);
        expect(zonePt).toBeGreaterThan(0);
        const just = adversaryFicheMaPlacement(adversary(['mot '.repeat(maxFit)]), { hasPhoto: true, format: 'a4' });
        const over = adversaryFicheMaPlacement(adversary(['mot '.repeat(maxFit + 5)]), { hasPhoto: true, format: 'a4' });
        expect(just.inline, 'au bord, ça tient').toBe(true);
        expect(over.inline, 'au-delà du bord, page dédiée').toBe(false);
    });

    it('fiche avec MA court : le contenu MA est DANS la page de la fiche, aucune page « MODES D’ACTION »', () => {
        const dd = buildOiDocDefinition(collect(adversary(['Fuite à pied vers le nord'])), { format: 'a4' });
        const json = JSON.stringify(dd);
        expect(json).not.toContain("MODES D'ACTION");
        const fiche = fichePage(dd);
        expect(fiche).toBeDefined();
        const ficheJson = JSON.stringify(fiche);
        expect(ficheJson).toContain('MA1');
        expect(ficheJson).toContain('Fuite à pied vers le nord');
    });

    it('fiche avec MA longs : page dédiée, les MA ne polluent pas la fiche', () => {
        const dd = buildOiDocDefinition(collect(adversary(Array.from({ length: 8 }, () => wordy(3)))), { format: 'a4' });
        const json = JSON.stringify(dd);
        expect(json).toContain("MODES D'ACTION — DUPONT");
        const fiche = fichePage(dd);
        expect(fiche).toBeDefined();
        expect(JSON.stringify(fiche)).not.toContain('MA1');
    });
});
