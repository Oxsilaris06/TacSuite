/**
 * sw-routes.ts — Correspondances de routes et protocole du service worker.
 *
 * Ces fonctions sont PURES et exportées pour être testables sans exécuter le
 * service worker. `public/sw.ts` les importe ; le module ne dépend d'aucun
 * module Workbox, donc son import dans le bundle du worker reste trivial.
 */

/** Fournisseurs de tuiles hors `data.geopf.fr` : le domaine entier est en tuiles. */
export const OTHER_TILE_HOSTS =
    /^https:\/\/(server\.arcgisonline\.com|elevation-tiles-prod\.s3\.amazonaws\.com|tiles\.openfreemap\.org)\//;

/**
 * Vrai si `url` désigne une TUILE cartographique à mettre en cache.
 *
 * `data.geopf.fr` est restreint à ses chemins de tuiles (`/wmts`, `/tms`) : la
 * même plateforme sert aussi la recherche d'adresse (`/geocodage/search`,
 * successeur de l'API Adresse, décision 35). Une recherche d'adresse est une
 * donnée VOLATILE : la mettre en cache 30 jours rendrait des résultats périmés
 * et ferait servir « Paris » pour une requête suivante.
 *
 * Le routage se fait par HÔTE et par CHEMIN, jamais par emprise : une tuile
 * d'outre-mer (Guadeloupe, La Réunion…) est cachée comme une tuile de métropole
 * (retours terrain 2026-10-02, vérifié par `tests/unit/sw-tile-route.test.ts`).
 */
export function isTileRequest(url: URL): boolean {
    if (url.hostname === 'data.geopf.fr') {
        return /^\/(?:wmts|tms)(?:\/|$)/.test(url.pathname);
    }
    return OTHER_TILE_HOSTS.test(url.href);
}

/* -------------------------------------------------------------------------
 * Protocole de transition du service worker (A-2)
 *
 * Les appareils déjà installés ont l'ancien SW (qui appelait `skipWaiting()` à
 * l'installation) et l'ancien code de page (qui ne propose PAS « Recharger »).
 * Avec le nouveau SW qui attend sagement, un tel appareil resterait bloqué sur
 * l'ancienne version jusqu'à la fermeture de TOUS ses onglets.
 *
 * Remède : une MARQUE de protocole, posée en cache à l'ACTIVATION du nouveau
 * worker. À l'installation, si un worker est DÉJÀ actif ET que la marque est
 * absente (donc l'actif est un ancien SW), on `skipWaiting()` une dernière fois.
 * Ensuite la marque existe : les mises à jour suivantes attendent le clic
 * « Recharger » (décision 28).
 * ------------------------------------------------------------------------- */

/** Cache dédié à la marque de protocole (une seule entrée). */
export const SW_PROTOCOL_CACHE = 'tacsuite-sw-protocol';

/** URL de la marque, dans {@link SW_PROTOCOL_CACHE}. */
export const SW_PROTOCOL_MARK_URL = '/__tacsuite_sw_protocol';
/**
 * Marque posée à l'activation par un worker qui sert les polices depuis le
 * précache (Nico 2026-09-26). Sans elle, une police trouvée au précache peut
 * venir d'un worker encore EN ATTENTE (décision 28) : l'ancien worker actif
 * ne la servirait pas, et le badge « Prêt hors ligne » mentirait.
 */
export const SW_FONTS_MARK_URL = '/__tacsuite_fonts_precached';

/**
 * Faut-il forcer l'activation à l'installation ?
 *
 * Vrai seulement quand un worker ACTIF existe (mise à jour, pas première
 * installation) ET que la marque de protocole est absente (l'actif est une
 * ancienne version sans protocole). Fonction pure, testée sans navigateur.
 */
export function shouldSkipWaitingOnInstall(hasActiveWorker: boolean, hasProtocolMark: boolean): boolean {
    return hasActiveWorker && !hasProtocolMark;
}

/**
 * A13 (revue du 25/09) — navigation : faut-il servir la réponse réseau ?
 * Une erreur SERVEUR (5xx : relais tombé derrière le Funnel, 502) n'est pas
 * une page ; la copie précachée prend le relais, comme hors ligne. Un 404 ou
 * un 304 restent des réponses légitimes.
 */
export function serveFromNetwork(status: number): boolean {
    return status < 500;
}

/**
 * Audit du 26/09 — délai laissé au réseau pour une navigation. Au-delà, la
 * copie précachée est servie : sur un réseau qui répond à peine (une barre en
 * zone rurale), la page restait blanche jusqu'au délai du navigateur.
 */
export const NAV_NETWORK_TIMEOUT_MS = 3000;

/** `p`, ou un rejet « délai dépassé » au bout de `ms`. */
export function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
    return new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`délai réseau dépassé (${ms} ms)`)), ms);
        p.then(
            (v) => { clearTimeout(timer); resolve(v); },
            (e: unknown) => { clearTimeout(timer); reject(e instanceof Error ? e : new Error(String(e))); },
        );
    });
}

/** Relances réseau d'une tuile : l'IGN laisse 3 à 7 % d'une rafale sans réponse. */
export const TILE_NETWORK_RETRIES = 3;
/** Délai d'un essai, compté à partir de son départ réel (pas de l'attente en file). */
export const TILE_FETCH_TIMEOUT_MS = 8000;
/**
 * Tuiles en vol par serveur. Firefox parle HTTP/1.1 à data.geopf.fr (6 connexions) :
 * sans plafond, les tuiles attendent en file et le délai les abat avant leur départ.
 */
export const TILE_MAX_IN_FLIGHT = 5;

const inFlight = new Map<string, number>();
const waiting = new Map<string, Array<() => void>>();

async function acquireSlot(host: string): Promise<void> {
    const n = inFlight.get(host) ?? 0;
    if (n < TILE_MAX_IN_FLIGHT) { inFlight.set(host, n + 1); return; }
    await new Promise<void>((resolve) => {
        const queue = waiting.get(host) ?? [];
        queue.push(resolve);
        waiting.set(host, queue);
    });
}

function releaseSlot(host: string): void {
    const next = waiting.get(host)?.shift();
    if (next) { next(); return; }
    inFlight.set(host, Math.max(0, (inFlight.get(host) ?? 1) - 1));
}

const hostOf = (url: string): string => new URL(url).host;

async function detachedTileRequest(request: Request): Promise<Request> {
    await acquireSlot(hostOf(request.url));
    const ctrl = new AbortController();
    setTimeout(() => ctrl.abort(), TILE_FETCH_TIMEOUT_MS);
    return new Request(request.url, { mode: 'cors', credentials: 'omit', signal: ctrl.signal });
}

async function slottedFetch(request: Request): Promise<Response> {
    const detached = await detachedTileRequest(request);
    try { return await fetch(detached); } finally { releaseSlot(hostOf(request.url)); }
}

/**
 * Greffon Workbox des tuiles. La requête de la page porte le signal
 * d'annulation de MapLibre (tuiles abandonnées au zoom) : Firefox fait alors
 * échouer le fetch du service worker et la tuile n'est ni servie ni cachée.
 * On refait la requête sans ce signal, au plus TILE_MAX_IN_FLIGHT à la fois par
 * serveur, et on retente le réseau jusqu'à TILE_NETWORK_RETRIES fois si la
 * stratégie échoue. Chaque essai est borné à TILE_FETCH_TIMEOUT_MS.
 */
export const tileFetchPlugin = {
    requestWillFetch: async ({ request }: { request: Request }): Promise<Request> => detachedTileRequest(request),
    fetchDidSucceed: async ({ request, response }: { request: Request; response: Response }): Promise<Response> => {
        releaseSlot(hostOf(request.url));
        return response;
    },
    fetchDidFail: async ({ request }: { request: Request }): Promise<void> => { releaseSlot(hostOf(request.url)); },
    handlerDidError: async ({ request }: { request: Request }): Promise<Response | undefined> => {
        for (let attempt = 0; attempt < TILE_NETWORK_RETRIES; attempt++) {
            try { return await slottedFetch(request); } catch { /* essai suivant */ }
        }
        return undefined;
    },
};
