/**
 * Import .oi.zip : une photo piégée (bombe de pixels, quelques octets qui
 * déclarent 60 000 × 60 000) est refusée avant tout décodage et jamais stockée.
 */
import JSZip from 'jszip';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { toastSpy, reencodeSpy } = vi.hoisted(() => ({ toastSpy: vi.fn(), reencodeSpy: vi.fn(async (b: Blob): Promise<Blob> => b) }));
vi.mock('@shared/feedback.js', async (orig) => ({
    ...(await orig<typeof import('@shared/feedback.js')>()),
    toast: toastSpy,
    confirmDialog: vi.fn(async () => true),
}));
vi.mock('@oi/outils.js', async (orig) => ({
    ...(await orig<typeof import('@oi/outils.js')>()),
    reencodeSansExif: reencodeSpy,
}));

async function fakeImageDb(initial: Record<string, string>): Promise<Map<string, Blob>> {
    const { dbManager } = await import('@oi/init.js');
    const store = new Map<string, Blob>(Object.entries(initial).map(([k, v]) => [k, new Blob([v])]));
    Object.assign(dbManager, { db: {} });
    vi.spyOn(dbManager, 'clearAllImages').mockImplementation(async () => { store.clear(); });
    vi.spyOn(dbManager, 'putItem').mockImplementation(async (k: string, b: Blob) => { store.set(k, b); });
    vi.spyOn(dbManager, 'getItem').mockImplementation(async (k: string) => store.get(k));
    vi.spyOn(dbManager, 'getAllKeys').mockImplementation(async () => [...store.keys()]);
    vi.spyOn(dbManager, 'deleteItem').mockImplementation(async (k: string) => { store.delete(k); });
    return store;
}

function png(w: number, h: number): Uint8Array {
    const b = new Uint8Array(33);
    b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
    new DataView(b.buffer).setUint32(16, w);
    new DataView(b.buffer).setUint32(20, h);
    return b;
}

async function archiveAvecBombe(): Promise<File> {
    const zip = new JSZip();
    zip.file('manifest.json', JSON.stringify({ appName: 'OI', version: 1 }));
    zip.file('data.json', JSON.stringify({
        tactical_oi_data: JSON.stringify({ dynamic_photos: { photo_situation: [{ id: 'img_bombe' }, { id: 'img_saine' }] } }),
    }));
    zip.folder('images')!.file('img_bombe.bin', png(60000, 60000));
    zip.folder('images')!.file('img_saine.bin', png(4000, 3000));
    return new File([await zip.generateAsync({ type: 'arraybuffer' })], 'x.oi.zip');
}

beforeEach(async () => {
    document.body.innerHTML = `<dialog id="importSelectModal"><div id="importSelectList"></div>
        <input id="importSelectAll" type="checkbox"><button id="importSelectConfirmBtn"></button></dialog>`;
    localStorage.clear();
    toastSpy.mockClear();
    await import('@oi/formulaires.js');
    vi.spyOn(window, 'setTimeout').mockImplementation((() => 0) as unknown as typeof setTimeout);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(async () => {
    const { dbManager } = await import('@oi/init.js');
    Object.assign(dbManager, { db: null });
    vi.restoreAllMocks();
    document.body.innerHTML = '';
});

describe('import .oi.zip — photo piégée', () => {
    it('bombe de pixels jamais décodée ni stockée ; la photo saine passe', async () => {
        const store = await fakeImageDb({});
        reencodeSpy.mockClear();

        const done = window.importArchive(await archiveAvecBombe());
        await vi.waitFor(() => expect(document.querySelectorAll('.import-cat-cb').length).toBeGreaterThan(0));
        document.getElementById('importSelectConfirmBtn')!.click();
        await done;

        expect(store.has('img_bombe')).toBe(false);
        expect(store.has('img_saine')).toBe(true);
        expect(reencodeSpy).toHaveBeenCalledTimes(1);
    });
});
