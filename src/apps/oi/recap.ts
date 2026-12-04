/**
 * recap.ts — Synthèse des éléments clés de l'étape Finalisation.
 *
 * Module PUR (aucun DOM) : le texte est échappé puis rendu en liste HTML par
 * `formulaires.ts`. Aucune troncature : une hypothèse longue doit s'afficher
 * en entier (retour à la ligne naturel du `<li>`), et toutes les hypothèses
 * sont listées — pas seulement la première.
 */
import { esc } from '@shared/ui-platform.js';

/** Données minimales de la synthèse (déjà extraites du Store par l'appelant). */
export interface OiRecapData {
    /** Valeur du champ date (AAAA-MM-JJ) ; vide accepté. */
    dateOp: string;
    heure: string;
    adversaries: readonly string[];
    india: readonly string[];
    ao: readonly string[];
    hypotheses: readonly string[];
}

/** Date ISO (AAAA-MM-JJ) en JJ/MM/AAAA ; laisse toute autre forme inchangée. */
function formatDate(value: string): string {
    return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value.split('-').reverse().join('/') : value;
}

/** Liste de noms séparés par « , », ou « non renseigné » si la liste est vide. */
function names(values: readonly string[]): string {
    return values.map((v) => v.trim()).filter(Boolean).map(esc).join(', ') || 'non renseigné';
}

export function buildRecapHtml(data: OiRecapData): string {
    const date = formatDate(data.dateOp.trim());
    let html = '<h4>Synthèse des Éléments Clés :</h4><ul>';
    html += `<li>Opération du ${esc(date) || 'non renseigné'} - H: ${esc(data.heure) || 'non renseigné'}</li>`;
    data.adversaries.forEach((name, i) => {
        html += `<li>Objectif ${i + 1} : ${esc(name.trim()) || 'Sans Nom'}</li>`;
    });
    html += `<li>Équipe INDIA : ${names(data.india)}</li>`;
    html += `<li>Équipe AO : ${names(data.ao)}</li>`;
    // Toutes les hypothèses, texte intégral : le `<li>` revient à la ligne tout seul.
    html += `<li>Hypothèses : ${names(data.hypotheses)}</li>`;
    html += '</ul>';
    return html;
}
