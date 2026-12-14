/**
 * tchap-photos.ts — Pont Tchap → galerie Photos du PC-Tac.
 *
 * Chaque image postée dans le salon géoloc (non chiffré) est téléchargée avec
 * le jeton de la session Tchap et rangée dans `pcTacPhotos`. L'identifiant de
 * la photo dérive de l'`event_id` Matrix : un même message n'entre qu'une fois.
 */

import type { PctacCollectionItem } from '@shared/types/contracts.js';

export interface TchapImageRef { id: string; title: string; server: string; media: string }

export interface TchapPhotoDeps {
    hs: string;
    token: string;
    fetchFn: typeof fetch;
    compress: (blob: Blob) => Promise<string>;
    imagePut: (id: string, data: string) => Promise<void>;
    load: () => PctacCollectionItem[];
    save: (list: PctacCollectionItem[]) => boolean;
    render: () => Promise<void>;
}

const MXC = /^mxc:\/\/([A-Za-z0-9.:-]{1,255})\/([A-Za-z0-9_-]{1,255})$/;

/** Image Tchap exploitable, ou `null` pour tout autre événement. */
export function tchapImage(ev: { type: string; event_id?: string | undefined; content?: Record<string, unknown> | undefined }): TchapImageRef | null {
    const c = ev.content;
    if (ev.type !== 'm.room.message' || c?.msgtype !== 'm.image' || typeof ev.event_id !== 'string') return null;
    const m = typeof c.url === 'string' ? MXC.exec(c.url) : null;
    if (!m?.[1] || !m[2]) return null;
    const id = 'tchap_' + ev.event_id.replace(/^\$/, '').replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 80);
    const title = typeof c.body === 'string' && c.body.trim() ? c.body.trim().slice(0, 120) : 'Photo Tchap';
    return { id, title, server: m[1], media: m[2] };
}

/** Importe l'image ; `true` si une photo a été ajoutée. */
export async function importTchapPhoto(ev: Parameters<typeof tchapImage>[0], d: TchapPhotoDeps): Promise<boolean> {
    const ref = tchapImage(ev);
    if (!ref || d.load().some((p) => p.id === ref.id)) return false;
    const url = `${d.hs.replace(/\/$/, '')}/_matrix/client/v1/media/download/${ref.server}/${ref.media}`;
    const res = await d.fetchFn(url, { headers: { Authorization: 'Bearer ' + d.token } });
    if (!res.ok) return false;
    const blob = await res.blob();
    if (!blob.type.startsWith('image/')) return false;
    await d.imagePut(ref.id, await d.compress(blob));
    const list = d.load();
    if (list.some((p) => p.id === ref.id)) return false;
    list.push({ id: ref.id, title: ref.title, category: 'other', status: 'active', hasImage: true });
    if (!d.save(list)) return false;
    await d.render();
    return true;
}

export interface MessagesPage { chunk: unknown[]; end?: string | undefined }

const MAX_PAGES = 200;

/**
 * Remonte l'historique du salon page par page (du plus récent au plus ancien)
 * et passe chaque image à `importOne` ; rend le nombre de photos ajoutées.
 */
export async function extractRoomPhotos(
    fetchPage: (from: string | undefined) => Promise<MessagesPage>,
    importOne: (ev: Parameters<typeof tchapImage>[0]) => Promise<boolean>,
): Promise<number> {
    let from: string | undefined, added = 0;
    for (let i = 0; i < MAX_PAGES; i++) {
        const page = await fetchPage(from);
        for (const raw of page.chunk) {
            const ev = raw as Parameters<typeof tchapImage>[0];
            if (ev && typeof ev === 'object' && tchapImage(ev) && await importOne(ev)) added++;
        }
        if (!page.chunk.length || !page.end || page.end === from) break;
        from = page.end;
    }
    return added;
}
