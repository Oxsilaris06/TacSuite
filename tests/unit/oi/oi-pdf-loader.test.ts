// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';

async function monter(apercuOuvert: boolean) {
    document.body.innerHTML = `
        <dialog id="presentationModal"${apercuOuvert ? ' open' : ''}></dialog>
        <dialog id="pdfLoadingModal" style="display:none">
            <button id="pdfLoadingCancelBtn" type="button" hidden>Annuler</button>
        </dialog>`;
    const modal = document.getElementById('presentationModal') as HTMLDialogElement;
    const chargeur = document.getElementById('pdfLoadingModal') as HTMLDialogElement;
    chargeur.showModal = vi.fn(() => chargeur.setAttribute('open', ''));
    chargeur.close = vi.fn(() => chargeur.removeAttribute('open'));
    modal.close = vi.fn(() => modal.removeAttribute('open'));
    vi.resetModules();
    const { initPdfLoaderOrb } = await import('../../../src/apps/oi/loader.js');
    initPdfLoaderOrb();
    const loader = document.getElementById('pdfLoadingModal') as HTMLElement;
    loader.style.display = 'flex';
    await new Promise((r) => setTimeout(r, 0));
    return { modal, chargeur, bouton: document.getElementById('pdfLoadingCancelBtn') as HTMLButtonElement };
}

describe('chargeur PDF au-dessus de l\'aperçu', () => {
    beforeEach(() => { document.body.innerHTML = ''; });

    it('aperçu ouvert : Annuler est proposé et ferme l\'aperçu', async () => {
        const { modal, bouton } = await monter(true);
        expect(bouton.hidden).toBe(false);
        bouton.click();
        expect(modal.close).toHaveBeenCalled();
    });

    it('aperçu ouvert : le chargeur passe en modale au-dessus, Échap vaut Annuler', async () => {
        const { modal, chargeur } = await monter(true);
        expect(chargeur.showModal).toHaveBeenCalled();
        const echap = new Event('cancel', { cancelable: true });
        chargeur.dispatchEvent(echap);
        expect(echap.defaultPrevented).toBe(true);
        expect(modal.close).toHaveBeenCalled();
    });

    it('téléchargement sans aperçu : aucun bouton Annuler', async () => {
        const { bouton, chargeur } = await monter(false);
        expect(bouton.hidden).toBe(true);
        expect(chargeur.showModal).not.toHaveBeenCalled();
    });
});
