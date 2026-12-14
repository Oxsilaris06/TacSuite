import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('maplibre-gl', () => ({ default: {}, Marker: class {}, LngLatBounds: class {} }));

function largeur(desktop: boolean): void {
    window.matchMedia = ((q: string) => ({ matches: desktop && q.includes('1280'), media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
}

async function monter(): Promise<void> {
    document.body.className = '';
    document.body.innerHTML = '<button id="tl_toggle"></button><aside id="tl_dock"><div id="tl_panel" style="display: none;"><button id="tl_close"></button></div></aside>';
    vi.resetModules();
    const { TchapLive } = await import('@pctac/tchap-live.js');
    TchapLive.wireUI();
}

const clic = (id: string): void => { document.getElementById(id)?.click(); };

beforeEach(() => { localStorage.clear(); });
afterEach(() => { document.body.innerHTML = ''; });

describe('bouton Équipe du dock', () => {
    it('sur grand écran, masque puis rouvre la colonne et retient le choix', async () => {
        largeur(true);
        await monter();
        clic('tl_toggle');
        expect(document.body.classList.contains('tl-off')).toBe(true);
        expect(localStorage.getItem('pcTacTeamPanelOff')).toBe('1');
        clic('tl_toggle');
        expect(document.body.classList.contains('tl-off')).toBe(false);
    });

    it('sur grand écran, la colonne masquée le reste au rechargement', async () => {
        largeur(true);
        localStorage.setItem('pcTacTeamPanelOff', '1');
        await monter();
        expect(document.body.classList.contains('tl-off')).toBe(true);
    });

    it('sur mobile, ouvre et ferme le tiroir', async () => {
        largeur(false);
        await monter();
        clic('tl_toggle');
        expect(document.getElementById('tl_panel')?.style.display).toBe('block');
        clic('tl_close');
        expect(document.getElementById('tl_panel')?.style.display).toBe('none');
    });

    it('en écran scindé, laisse la main au split', async () => {
        largeur(true);
        await monter();
        const handler = (e: Event): void => e.preventDefault();
        document.addEventListener('pctac:equipe-toggle', handler);
        clic('tl_toggle');
        document.removeEventListener('pctac:equipe-toggle', handler);
        expect(document.body.classList.contains('tl-off')).toBe(false);
    });

    it('sur mobile, focus dans le tiroir, Échap le ferme et rend le focus au bouton', async () => {
        largeur(false);
        await monter();
        clic('tl_toggle');
        expect(document.activeElement?.id).toBe('tl_close');
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(document.getElementById('tl_panel')?.style.display).toBe('none');
        expect(document.activeElement?.id).toBe('tl_toggle');
    });
});
