import { describe, expect, it, vi } from 'vitest';

import { TCHAP_URL, openTchapBeside, wireTchapSplitLink } from '@pctac/tchap-split.js';

function fakeWindow(opened: unknown): Window {
    return { screen: { availWidth: 1920, availHeight: 1040 }, open: vi.fn(() => opened) } as unknown as Window;
}

describe('Tchap à côté de PC-Tac', () => {
    it('ouvre Tchap sur la moitié droite de l\'écran', () => {
        const focus = vi.fn();
        const win = fakeWindow({ focus });
        expect(openTchapBeside(win)).toBe(true);
        expect(win.open).toHaveBeenCalledWith(TCHAP_URL, 'pctac-tchap', 'popup=yes,left=960,top=0,width=960,height=1040');
        expect(focus).toHaveBeenCalled();
    });

    it('fenêtre refusée : rend false, le lien garde son ouverture normale', () => {
        expect(openTchapBeside(fakeWindow(null))).toBe(false);
    });

    it('le lien TCHAP n\'ouvre pas un second onglet quand la fenêtre s\'est ouverte', () => {
        document.body.innerHTML = `<a id="tchapSplitLink" href="${TCHAP_URL}" target="_blank">TCHAP</a>`;
        const open = vi.spyOn(window, 'open').mockReturnValue({ focus: vi.fn() } as unknown as Window);
        wireTchapSplitLink();
        const ev = new MouseEvent('click', { bubbles: true, cancelable: true });
        document.getElementById('tchapSplitLink')?.dispatchEvent(ev);
        expect(open).toHaveBeenCalled();
        expect(ev.defaultPrevented).toBe(true);
        open.mockRestore();
    });
});
