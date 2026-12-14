import { describe, it, expect, vi } from 'vitest';
import type { PctacCollectionItem } from '@shared/types/contracts.js';
import { tchapImage, importTchapPhoto, extractRoomPhotos, type TchapPhotoDeps } from '@pctac/tchap-photos.js';

const ev = { type: 'm.room.message', event_id: '$abc:tchap.gouv.fr', content: { msgtype: 'm.image', body: 'porte.jpg', url: 'mxc://agent.tchap.gouv.fr/Med1a' } };

function deps(list: PctacCollectionItem[] = []): TchapPhotoDeps & { list: typeof list; put: ReturnType<typeof vi.fn> } {
    const put = vi.fn(async () => {});
    return {
        list, put,
        hs: 'https://matrix.agent.tchap.gouv.fr/', token: 'jeton',
        fetchFn: vi.fn(async () => new Response(new Blob(['x']), { headers: { 'Content-Type': 'image/jpeg' } })) as unknown as typeof fetch,
        compress: async () => 'data:image/jpeg;base64,eA==',
        imagePut: put,
        load: () => list,
        save: (l) => { list.splice(0, list.length, ...l); return true; },
        render: async () => {},
    };
}

describe('pont Tchap vers Photos', () => {
    it('reconnait une image Tchap et ignore le reste', () => {
        expect(tchapImage(ev)).toEqual({ id: 'tchap_abc_tchap_gouv_fr', title: 'porte.jpg', server: 'agent.tchap.gouv.fr', media: 'Med1a' });
        expect(tchapImage({ ...ev, content: { msgtype: 'm.text', body: 'x' } })).toBeNull();
        expect(tchapImage({ ...ev, content: { ...ev.content, url: 'https://evil/x' } })).toBeNull();
    });

    it('telecharge avec le jeton, range la photo et ne la double pas', async () => {
        const d = deps();
        expect(await importTchapPhoto(ev, d)).toBe(true);
        expect(d.fetchFn).toHaveBeenCalledWith('https://matrix.agent.tchap.gouv.fr/_matrix/client/v1/media/download/agent.tchap.gouv.fr/Med1a', expect.objectContaining({ headers: { Authorization: 'Bearer jeton' } }));
        expect(d.put).toHaveBeenCalledWith('tchap_abc_tchap_gouv_fr', 'data:image/jpeg;base64,eA==');
        expect(d.list).toEqual([{ id: 'tchap_abc_tchap_gouv_fr', title: 'porte.jpg', category: 'other', status: 'active', hasImage: true }]);
        expect(await importTchapPhoto(ev, d)).toBe(false);
        expect(d.list).toHaveLength(1);
    });

    it('ne range rien si le telechargement echoue', async () => {
        const d = deps();
        d.fetchFn = vi.fn(async () => new Response('', { status: 403 })) as unknown as typeof fetch;
        expect(await importTchapPhoto(ev, d)).toBe(false);
        expect(d.list).toHaveLength(0);
    });
});

describe('légende et extraction Tchap', () => {
    it('prend la légende quand Tchap la fournit à côté du nom de fichier', () => {
        expect(tchapImage({ ...ev, content: { ...ev.content, filename: 'IMG_1.jpg', body: 'Porte arrière, serrure 3 points' } })?.title).toBe('Porte arrière, serrure 3 points');
        expect(tchapImage({ ...ev, content: { ...ev.content, filename: 'IMG_1.jpg', body: 'IMG_1.jpg' } })?.title).toBe('IMG_1.jpg');
    });

    it('remonte tout l\'historique page par page et importe chaque image', async () => {
        const pages: Record<string, { chunk: unknown[]; end?: string }> = {
            '': { chunk: [ev, { type: 'm.room.message', content: { msgtype: 'm.text' } }], end: 'p2' },
            p2: { chunk: [{ ...ev, event_id: '$def' }], end: 'p3' },
            p3: { chunk: [] },
        };
        const seen: string[] = [];
        const n = await extractRoomPhotos(async (from) => pages[from ?? ''] ?? { chunk: [] }, async (e) => { seen.push(String(e.event_id)); return true; });
        expect(n).toBe(2);
        expect(seen).toEqual(['$abc:tchap.gouv.fr', '$def']);
    });
});
