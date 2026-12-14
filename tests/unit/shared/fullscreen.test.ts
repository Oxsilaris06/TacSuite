/**
 * fullscreen.test.ts — plein écran de la carte sur iPhone : Safari n'y expose
 * pas l'API Fullscreen (iPad seulement), le bouton ne faisait rien. Le repli
 * agrandit le conteneur à la taille de l'écran.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { FULLSCREEN_CHANGE_EVENT, exitFullscreen, fullscreenElement, toggleFullscreen } from '@shared/fullscreen.js';

function container(): HTMLElement {
    const el = document.createElement('div');
    document.body.appendChild(el);
    return el;
}

afterEach(() => {
    document.body.innerHTML = '';
    document.documentElement.className = '';
    delete (document as unknown as { fullscreenElement?: Element | null }).fullscreenElement;
    vi.restoreAllMocks();
});

/** Simule le plein écran natif effectif : l'API pose `fullscreenElement`. */
function enterNativeFullscreen(el: HTMLElement): void {
    Object.defineProperty(document, 'fullscreenElement', { value: el, configurable: true });
}

describe('toggleFullscreen sans API Fullscreen (iPhone)', () => {
    it('agrandit le conteneur, le signale, puis le rend', async () => {
        const el = container();
        Object.assign(el, { requestFullscreen: undefined, webkitRequestFullscreen: undefined });
        const onChange = vi.fn();
        document.addEventListener(FULLSCREEN_CHANGE_EVENT, onChange);

        await toggleFullscreen(el);
        expect(fullscreenElement()).toBe(el);
        expect(el.classList.contains('tac-pseudo-fullscreen')).toBe(true);
        expect(document.documentElement.classList.contains('tac-pseudo-fullscreen-open')).toBe(true);

        await toggleFullscreen(el);
        expect(fullscreenElement()).toBeNull();
        expect(el.classList.contains('tac-pseudo-fullscreen')).toBe(false);
        expect(document.documentElement.classList.contains('tac-pseudo-fullscreen-open')).toBe(false);
        expect(onChange).toHaveBeenCalledTimes(2);
        document.removeEventListener(FULLSCREEN_CHANGE_EVENT, onChange);
    });

    it('exitFullscreen sort aussi du repli (la visionneuse photo passerait dessous)', async () => {
        const el = container();
        Object.assign(el, { requestFullscreen: undefined, webkitRequestFullscreen: undefined });
        await toggleFullscreen(el);

        await exitFullscreen();

        expect(fullscreenElement()).toBeNull();
        expect(document.documentElement.classList.contains('tac-pseudo-fullscreen-open')).toBe(false);
    });

    it('API présente mais refusée : le repli prend le relais', async () => {
        const el = container();
        Object.assign(el, { requestFullscreen: vi.fn().mockRejectedValue(new TypeError('not supported')) });

        await toggleFullscreen(el);

        expect(fullscreenElement()).toBe(el);
    });

    it('API disponible : le plein écran natif est demandé, sans repli', async () => {
        const el = container();
        const req = vi.fn(() => {
            enterNativeFullscreen(el);
            return Promise.resolve();
        });
        Object.assign(el, { requestFullscreen: req });

        await toggleFullscreen(el);

        expect(req).toHaveBeenCalledOnce();
        expect(el.classList.contains('tac-pseudo-fullscreen')).toBe(false);
    });

    it('appel natif résolu mais sans effet : le repli prend le relais', async () => {
        const el = container();
        const req = vi.fn().mockResolvedValue(undefined);
        Object.assign(el, { requestFullscreen: req });

        await toggleFullscreen(el);

        expect(req).toHaveBeenCalledOnce();
        expect(fullscreenElement()).toBe(el);
        expect(el.classList.contains('tac-pseudo-fullscreen')).toBe(true);
    });

    it('webkitRequestFullscreen sans promesse et sans effet : le repli prend le relais', async () => {
        const el = container();
        const req = vi.fn();
        Object.assign(el, { requestFullscreen: undefined, webkitRequestFullscreen: req });

        await toggleFullscreen(el);

        expect(req).toHaveBeenCalledOnce();
        expect(fullscreenElement()).toBe(el);
        expect(el.classList.contains('tac-pseudo-fullscreen')).toBe(true);
    });

    it('webkitRequestFullscreen sans promesse mais effectif : pas de repli', async () => {
        const el = container();
        const req = vi.fn(() => { enterNativeFullscreen(el); });
        Object.assign(el, { requestFullscreen: undefined, webkitRequestFullscreen: req });

        await toggleFullscreen(el);

        expect(req).toHaveBeenCalledOnce();
        expect(el.classList.contains('tac-pseudo-fullscreen')).toBe(false);
    });
});

describe('plein écran limité', () => {
    it('remplit seulement le panneau donné, sans plein écran système', async () => {
        const { toggleFullscreen, fullscreenElement } = await import('@shared/fullscreen.js');
        const pane = document.createElement('div'), map = document.createElement('div');
        pane.appendChild(map); document.body.appendChild(pane);
        const req = vi.fn(); (map as unknown as { requestFullscreen: unknown }).requestFullscreen = req;
        await toggleFullscreen(map, { within: pane });
        expect(req).not.toHaveBeenCalled();
        expect(fullscreenElement()).toBe(map);
        expect(pane.classList.contains('tac-pane-fullscreen-host')).toBe(true);
        await toggleFullscreen(map, { within: pane });
        expect(fullscreenElement()).toBeNull();
        expect(pane.classList.contains('tac-pane-fullscreen-host')).toBe(false);
        pane.remove();
    });

    it('remplit la fenêtre sans plein écran système quand inPage est demandé', async () => {
        const { toggleFullscreen, fullscreenElement } = await import('@shared/fullscreen.js');
        const map = document.createElement('div'); document.body.appendChild(map);
        const req = vi.fn(); (map as unknown as { requestFullscreen: unknown }).requestFullscreen = req;
        await toggleFullscreen(map, { inPage: true });
        expect(req).not.toHaveBeenCalled();
        expect(fullscreenElement()).toBe(map);
        await toggleFullscreen(map);
        expect(fullscreenElement()).toBeNull();
        map.remove();
    });
});

describe('onglet scindé du navigateur', () => {
    it('détecte une page nettement plus étroite que sa fenêtre et ne demande pas le plein écran système', async () => {
        const { toggleFullscreen, fullscreenElement, inBrowserSplit } = await import('@shared/fullscreen.js');
        vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(900);
        vi.spyOn(window, 'outerWidth', 'get').mockReturnValue(1920);
        expect(inBrowserSplit()).toBe(true);
        const map = document.createElement('div'); document.body.appendChild(map);
        const req = vi.fn(); (map as unknown as { requestFullscreen: unknown }).requestFullscreen = req;
        await toggleFullscreen(map);
        expect(req).not.toHaveBeenCalled();
        expect(fullscreenElement()).toBe(map);
        await toggleFullscreen(map);
    });

    it('ne voit pas de scission quand la page occupe sa fenêtre', async () => {
        const { inBrowserSplit } = await import('@shared/fullscreen.js');
        vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(1900);
        vi.spyOn(window, 'outerWidth', 'get').mockReturnValue(1920);
        expect(inBrowserSplit()).toBe(false);
    });
});
