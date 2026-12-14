/**
 * tchap-split.ts — Ouvre Tchap Web dans une fenêtre calée sur la moitié
 * droite de l'écran, à côté de PC-Tac.
 *
 * Tchap interdit l'iframe (`X-Frame-Options: SAMEORIGIN`) : une fenêtre
 * séparée est la seule façon de l'avoir côte à côte. Si le navigateur refuse
 * la fenêtre, le lien s'ouvre normalement dans un onglet.
 */

export const TCHAP_URL = 'https://www.tchap.gouv.fr/#/welcome';

/** Ouvre la fenêtre Tchap ; rend `false` si le navigateur l'a refusée. */
export function openTchapBeside(win: Window = window): boolean {
    const scr = win.screen;
    const width = Math.max(420, Math.floor((scr.availWidth || 1280) / 2));
    const height = scr.availHeight || 800;
    const left = Math.max(0, (scr.availWidth || 1280) - width);
    const features = `popup=yes,left=${left},top=0,width=${width},height=${height}`;
    const opened = win.open(TCHAP_URL, 'pctac-tchap', features);
    if (!opened) return false;
    opened.opener = null;
    opened.focus();
    return true;
}

/** Branche le lien TCHAP de l'onglet Liens sur la fenêtre calée. */
export function wireTchapSplitLink(doc: Document = document): void {
    const link = doc.getElementById('tchapSplitLink');
    link?.addEventListener('click', (e) => {
        if (openTchapBeside(doc.defaultView ?? window)) e.preventDefault();
    });
}
