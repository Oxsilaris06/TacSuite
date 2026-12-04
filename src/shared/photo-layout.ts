/**
 * photo-layout.ts — Galerie adaptative des PDF (OI et PC-Tac, décision 44).
 *
 * Fonction PURE, sans moteur PDF : elle rend, page par page, la place de
 * chaque image dans la zone utile (points, origine en HAUT à gauche). Chaque
 * moteur (pdfmake pour l'OI, pdf-lib pour PC-Tac) convertit ensuite vers son
 * propre repère.
 *
 * Règles (audit PDF du 2026-09-25) :
 *  - un plan ou une photo paysage : seul sur sa page ;
 *  - portraits : 2 par page, côte à côte ;
 *  - captures d'écran de téléphone : 4 par page sur une page paysage, 3 sur
 *    une page portrait ;
 *  - panoramas : empilés tant qu'ils tiennent en hauteur ;
 *  - l'ordre de saisie est gardé : une page ne regroupe que des images
 *    CONSÉCUTIVES de même forme ;
 *  - jamais agrandie au-delà de `maxUpscalePpi` (150 par défaut) ; une image
 *    que ce plafond laisse à moins de la moitié de sa place est signalée
 *    `lowRes` (« basse définition » à l'impression) ;
 *  - le rapport largeur/hauteur est toujours conservé.
 */

export type PhotoShape = 'paysage' | 'portrait' | 'ecran' | 'panorama' | 'plan';

export interface GalleryPhoto {
    id: string;
    widthPx: number;
    heightPx: number;
    /** Capture de carte ou plan : toujours seul sur sa page. */
    isPlan?: boolean | undefined;
}

export interface GalleryBox {
    /** Largeur de la zone utile, en points. */
    width: number;
    /** Hauteur de la zone utile, en points. */
    height: number;
}

export interface GallerySlot {
    id: string;
    /** Coin haut gauche de l'image, en points, dans la zone utile. */
    x: number;
    y: number;
    width: number;
    height: number;
    /** Haut de la ligne de légende, juste sous l'image. */
    captionY: number;
    /** L'image est restée nettement plus petite que sa place (définition insuffisante). */
    lowRes: boolean;
    /**
     * `width`/`height` sont le CADRE à remplir, pas la taille native de
     * l'image : le moteur doit recadrer au ratio (`cover`) pour le remplir.
     * Absent = l'image est contenue entière dans `width`×`height` (`fit`).
     */
    cover?: boolean | undefined;
}

export interface GalleryOptions {
    /** Espace entre deux images, en points. @default 12 */
    gap?: number;
    /** Hauteur réservée sous chaque image pour sa légende, en points. @default 14 */
    captionHeight?: number;
    /** Définition minimale à l'impression : l'image n'est jamais agrandie en deçà. @default 150 */
    maxUpscalePpi?: number;
}

const PANORAMA_MIN_RATIO = 2;
const PAYSAGE_MIN_RATIO = 1.15;
const PORTRAIT_MIN_RATIO = 0.62;
/** Une image dont le plafond de définition laisse moins de cette part de sa place est « basse définition ». */
const LOW_RES_FILL = 0.5;
const CAPTION_GAP = 2;

/** Rapport largeur/hauteur, 4:3 si les dimensions sont illisibles. */
function aspect(p: GalleryPhoto): number {
    const r = p.widthPx / p.heightPx;
    return Number.isFinite(r) && r > 0 ? r : 4 / 3;
}

export function photoShape(p: GalleryPhoto): PhotoShape {
    if (p.isPlan) return 'plan';
    const r = aspect(p);
    if (r > PANORAMA_MIN_RATIO) return 'panorama';
    if (r >= PAYSAGE_MIN_RATIO) return 'paysage';
    if (r >= PORTRAIT_MIN_RATIO) return 'portrait';
    return 'ecran';
}

/** Nombre d'images côte à côte sur une page, pour les formes placées en rangée. */
function perPage(shape: PhotoShape, box: GalleryBox): number {
    if (shape === 'portrait') return 2;
    if (shape === 'ecran') return box.width > box.height ? 4 : 3;
    return 1;
}

/** Largeur finale : la place disponible, plafonnée par la définition minimale. */
function sized(p: GalleryPhoto, fitWidth: number, ppi: number): { width: number; lowRes: boolean } {
    const maxWidth = Number.isFinite(p.widthPx) && p.widthPx > 0 ? (p.widthPx / ppi) * 72 : Number.POSITIVE_INFINITY;
    const width = Math.min(fitWidth, maxWidth);
    return { width, lowRes: width < LOW_RES_FILL * fitWidth };
}

export function layoutGallery(photos: readonly GalleryPhoto[], box: GalleryBox, options: GalleryOptions = {}): GallerySlot[][] {
    const gap = options.gap ?? 12;
    const caption = options.captionHeight ?? 14;
    const ppi = options.maxUpscalePpi ?? 150;
    const pages: GallerySlot[][] = [];
    let i = 0;

    while (i < photos.length) {
        const shape = photoShape(photos[i]!);

        if (shape === 'panorama') {
            // Empilement vertical, chaque bande sur toute la largeur utile.
            const page: GallerySlot[] = [];
            let y = 0;
            while (i < photos.length && photoShape(photos[i]!) === 'panorama') {
                const p = photos[i]!;
                const r = aspect(p);
                const { width, lowRes } = sized(p, Math.min(box.width, (box.height - caption) * r), ppi);
                const height = width / r;
                if (page.length > 0 && y + height + caption > box.height) break;
                page.push({ id: p.id, x: (box.width - width) / 2, y, width, height, captionY: y + height + CAPTION_GAP, lowRes });
                y += height + caption + gap;
                i++;
            }
            pages.push(page);
            continue;
        }

        // Rangée de 1 à 4 images de même forme ; la taille des cellules suit
        // la capacité de la page, pour que la dernière page (incomplète) garde
        // la même taille d'image que les autres.
        const n = perPage(shape, box);
        const group: GalleryPhoto[] = [];
        while (i < photos.length && group.length < n && photoShape(photos[i]!) === shape) {
            group.push(photos[i]!);
            i++;
        }
        const cellWidth = (box.width - (n - 1) * gap) / n;
        const cellHeight = box.height - caption;
        const rowWidth = group.length * cellWidth + (group.length - 1) * gap;
        const x0 = (box.width - rowWidth) / 2;
        pages.push(group.map((p, k) => {
            const r = aspect(p);
            const { width, lowRes } = sized(p, Math.min(cellWidth, cellHeight * r), ppi);
            const height = width / r;
            const cellX = x0 + k * (cellWidth + gap);
            return { id: p.id, x: cellX + (cellWidth - width) / 2, y: 0, width, height, captionY: height + CAPTION_GAP, lowRes };
        }));
    }
    return pages;
}

/**
 * Une page à une ou deux images de place fixe (photos « Baptême terrain » de
 * l'OI, Nico 2026-09-26 ; taille maximale du 04/12/2026).
 *
 * Une image prend toute la zone ; deux se la partagent. Pour deux photos, le
 * cadre de chaque photo est rempli en largeur ET en hauteur (`cover`) dès que
 * la définition des DEUX images le permet au plafond de 150 ppi : les bords
 * sont recadrés, le ratio est conservé, les deux cadres ont la même hauteur et
 * les légendes restent sur une ligne. La découpe côte à côte / l'une sous
 * l'autre est celle qui recadre le moins (le plus de photo visible). Si une
 * photo n'a pas assez de pixels pour remplir son cadre, repli sur le
 * dimensionnement « contain » historique (aucun agrandissement au-delà de
 * 150 ppi, même hauteur commune). Au-delà de deux images, seules les deux
 * premières sont placées (l'appelant fait une page par paire).
 */
export function layoutSplitPage(photos: readonly GalleryPhoto[], box: GalleryBox, options: GalleryOptions = {}): GallerySlot[] {
    const gap = options.gap ?? 12;
    const caption = options.captionHeight ?? 14;
    const ppi = options.maxUpscalePpi ?? 150;
    const shown = photos.slice(0, 2);
    const capPtPerPx = 72 / ppi;

    /** Largeur de cellule, hauteur utile de la rangée et nombre de rangées. */
    const geometry = (cols: number): { cellWidth: number; cellHeight: number; rows: number } | null => {
        const rows = shown.length / cols;
        const cellWidth = (box.width - (cols - 1) * gap) / cols;
        const cellHeight = Math.max(0, (box.height - (rows - 1) * gap) / rows - caption);
        return cellHeight > 0 ? { cellWidth, cellHeight, rows } : null;
    };

    /**
     * Dimensionnement « contain » historique : l'image entière tient dans sa
     * cellule, même hauteur pour deux photos côte à côte, ordre de saisie et
     * plafond de définition conservés. C'est le repli dès qu'un cadre ne peut
     * pas être rempli sans dépasser 150 ppi.
     */
    const place = (cols: number): GallerySlot[] => {
        const g = geometry(cols);
        if (g === null) {
            return [];
        }
        const { cellWidth, cellHeight, rows } = g;
        // DEUX photos côte à côte : MÊME hauteur dessinée et alignement EN
        // HAUT. L'ancien calcul dimensionnait chaque image isolément puis la
        // centrait verticalement dans sa rangée : une capture carto moins
        // définie que le PNG importé apparaissait plus petite et 20 pt plus
        // bas, avec un vide en haut de page.
        //
        // Hauteur COMMUNE maximale sous trois contraintes : la place de la
        // rangée, la largeur de la cellule (aucun débordement) et le plafond
        // de définition de CHAQUE image (150 ppi : la moins définie borne la
        // paire). La largeur de chaque image suit son ratio — contain, jamais
        // de déformation.
        if (cols === 2 && shown.length === 2) {
            const aspects = shown.map(aspect);
            const capHeights = shown.map((p, i) => {
                const maxWidthPt = Number.isFinite(p.widthPx) && p.widthPx > 0 ? (p.widthPx / ppi) * 72 : Number.POSITIVE_INFINITY;
                return maxWidthPt / (aspects[i] as number);
            });
            const commonHeight = Math.max(0, Math.min(cellHeight, cellWidth / Math.max(...aspects), ...capHeights));
            return shown.map((p, k) => {
                const r = aspects[k] as number;
                const width = commonHeight * r;
                // « Basse définition » = SA résolution ne lui permet pas de
                // remplir au moins la moitié de la place qu'elle occuperait
                // seule — pas la conséquence du plafond de sa voisine.
                const ownFitWidthPt = Math.min(cellWidth, cellHeight * r);
                const maxWidthPt = Number.isFinite(p.widthPx) && p.widthPx > 0 ? (p.widthPx / ppi) * 72 : Number.POSITIVE_INFINITY;
                return {
                    id: p.id,
                    x: (k % cols) * (cellWidth + gap) + (cellWidth - width) / 2,
                    y: 0,
                    width,
                    height: commonHeight,
                    captionY: commonHeight + CAPTION_GAP,
                    lowRes: maxWidthPt < LOW_RES_FILL * ownFitWidthPt,
                };
            });
        }
        const sizes = shown.map((p) => {
            const r = aspect(p);
            const { width, lowRes } = sized(p, Math.min(cellWidth, cellHeight * r), ppi);
            return { width, height: width / r, lowRes };
        });
        // Hauteur de chaque rangée (image la plus haute + légende), puis
        // décalage qui centre le tout dans la zone.
        const rowHeights = Array.from({ length: rows }, (_, row) =>
            Math.max(...sizes.slice(row * cols, (row + 1) * cols).map((z) => z.height)) + caption);
        let top = (box.height - rowHeights.reduce((sum, h) => sum + h, 0) - (rows - 1) * gap) / 2;
        const rowTops = rowHeights.map((h) => { const t = top; top += h + gap; return t; });
        return shown.map((p, k) => {
            const { width, height, lowRes } = sizes[k]!;
            const row = Math.floor(k / cols);
            const x = (k % cols) * (cellWidth + gap) + (cellWidth - width) / 2;
            const y = rowTops[row]! + (rowHeights[row]! - caption - height) / 2;
            return { id: p.id, x, y, width, height, captionY: y + height + CAPTION_GAP, lowRes };
        });
    };

    /**
     * Dimensionnement « cover » : chaque photo remplit SON cadre (largeur ET
     * hauteur) au ratio, quitte à recadrer les bords. Le plafond 150 ppi reste
     * roi : si les pixels d'une des deux photos ne couvrent pas le cadre, ce
     * plan n'est pas proposé et `place` (contain) reprend la main. `height` est
     * la hauteur du cadre ; la largeur affichée est celle du cadre, pdfmake
     * recadre l'image (`figure(..., cover)`). `crop` = facteur de recadrage
     * (grossissement cover / grossissement contain) : plus il est petit, plus
     * la photo reste entière, et c'est le critère de choix entre côte à côte
     * et empilé.
     */
    const coverPlan = (cols: number): { slots: GallerySlot[]; crop: number } | null => {
        const g = geometry(cols);
        if (g === null) {
            return null;
        }
        const { cellWidth, cellHeight } = g;
        const maxHeights = shown.map((p) => (Number.isFinite(p.heightPx) && p.heightPx > 0 ? p.heightPx * capPtPerPx : Number.POSITIVE_INFINITY));
        const height = Math.min(cellHeight, ...maxHeights);
        if (!(height > 0)) {
            return null;
        }
        let crop = 0;
        for (const p of shown) {
            const w = Number.isFinite(p.widthPx) && p.widthPx > 0 ? p.widthPx : 0;
            const h = Number.isFinite(p.heightPx) && p.heightPx > 0 ? p.heightPx : 0;
            // Dimensions illisibles : on ne peut pas garantir le plafond.
            if (w <= 0 || h <= 0) {
                return null;
            }
            // Le cadre ne doit demander aucun pixel au-delà de 150 ppi.
            if (cellWidth > w * capPtPerPx + 1e-9 || height > h * capPtPerPx + 1e-9) {
                return null;
            }
            const coverScale = Math.max(cellWidth / w, height / h);
            const containScale = Math.min(cellWidth / w, height / h);
            crop = Math.max(crop, coverScale / containScale);
        }
        return {
            slots: shown.map((p, k) => {
                const row = Math.floor(k / cols);
                const x = (k % cols) * (cellWidth + gap);
                const y = row * (height + caption + gap);
                return {
                    id: p.id,
                    x,
                    y,
                    width: cellWidth,
                    height,
                    captionY: y + height + CAPTION_GAP,
                    lowRes: false,
                    cover: true,
                };
            }),
            crop,
        };
    };

    const surface = (page: GallerySlot[]): number => page.reduce((sum, s) => sum + s.width * s.height, 0);
    if (shown.length === 2) {
        const sideBySide = coverPlan(2);
        const stacked = coverPlan(1);
        if (sideBySide && stacked) {
            return stacked.crop < sideBySide.crop ? stacked.slots : sideBySide.slots;
        }
        if (sideBySide) {
            return sideBySide.slots;
        }
        if (stacked) {
            return stacked.slots;
        }
        const sideContain = place(2);
        const stackContain = place(1);
        return surface(stackContain) > surface(sideContain) ? stackContain : sideContain;
    }
    return place(1);
}
