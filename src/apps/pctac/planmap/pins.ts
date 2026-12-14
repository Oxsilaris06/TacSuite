/**
 * pins.ts — Pings : CRUD, persistance, réconciliation des markers, cadenas,
 * décorations (P2.CONV, paquet `pm-pins`).
 * ===========================================================================
 *
 * Port TypeScript VERBATIM des 15 méthodes PINGS de `modules/pctac/planMap.js`
 * (GStart-main, lecture seule) — `_onMapClick` (:1156), `_addPin` (:1190),
 * `_removePin` (:1197), `_loadPins` (:1203), `_savePins` (:1209),
 * `_resolvePin` (:1216), `_pinSignature` (:1231), `_applyLockBadgeStyle` (:1253),
 * `_makeLockBadge` (:1275), `_buildPinVisual` (:1291), `_bindPinListeners` (:1376),
 * `_renderPins` (:1494), `_renderPinDecorations` (:1570), `_togglePinLock` (:3727),
 * `getPinsSummary` (:5025). Cf. `docs/SPEC-PLANMAP-SPLIT.md` §4.6, §1.2-1.3
 * (forme `this`-typée), §3.1 (types), §6.2, §6.5, §6.6 (interdits).
 *
 * ⚠ PAQUET À 3 INVARIANTS (SPEC-PLANMAP-SPLIT §5.1-§5.3), tous documentés au
 * point d'application ci-dessous :
 *   1. `_buildPinVisual` — JAMAIS de `position`/`inset` inline sur `pinWrap`
 *      (l'élément d'un Marker MapLibre) : dérive au zoom + décalage du label.
 *   2a. `_makeLockBadge` — les 3 `stopPropagation` (pointerdown/mousedown/
 *      touchstart) + `{ passive: true }` sur touchstart sont OBLIGATOIRES.
 *   2b. Verrou par-ping ≠ verrou global : `draggable`/`setDraggable` combinent
 *      `!this._locked && !pin.locked` ; `_pinSignature` inclut les DEUX ;
 *      `_togglePinLock(pinId, reopenWheel = true)` — défaut `true` requis.
 *
 * Adaptations de TYPAGE (aucune restructuration de logique, cf. §6.6) :
 *   - `PinEntry.pinMarker`/`labelMarker` sont typés `Marker | null` (réconciliation
 *     par ID) alors qu'ils sont TOUJOURS non-null au moment où `_bindPinListeners`
 *     les utilise (posés juste avant, `_renderPins` :1522-1530) — gardes locales
 *     ajoutées, jamais déclenchées en pratique.
 *   - Les propriétés `this.map` / `this._pinMarkers` / `this._pinCircleFeatures` /
 *     `this._pinDiameterLabels` / `this._pinDecoMarkers` sont capturées dans des
 *     `const` locales après leur garde de non-nullité : le narrowing TS sur une
 *     propriété de `this` ne survit pas aux appels de méthode qui suivent (même
 *     principe que `planmap/draw-layers.ts`, cf. son en-tête).
 *   - `getSource<GeoJSONSource>(...)` (générique explicite, comme
 *     `planmap/draw-tools.ts`) pour appeler `.setData(...)`.
 *
 * Source : `GStart-main/modules/pctac/planMap.js`
 * (lecture seule).
 */

import { mgrsOf } from '@shared/tactical-grid.js';
import * as maplibregl from 'maplibre-gl';
import type { GeoJSONSource, LngLat, MapMouseEvent } from 'maplibre-gl';

import { Storage } from '@pctac/storage.js';
import { visibleCarto } from '@pctac/oi-carto-import.js';
import { ADVERSARIES_KEY, FRIENDS_KEY, HOSTAGES_KEY } from '@pctac/config.js';
import { confirmDialog, toast, undoableToast } from '@shared/feedback.js';
import { attachPinGestures } from '@shared/pin-gestures.js';

import { ENTITY_COLORS, PINS_KEY } from './constants.js';
import { safePinColor, safePinGlyph } from './pin-safe.js';
import { currentModeId } from '@pctac/modes.js';
import { recordTombstone } from '@pctac/tombstones.js';
import type {
    LngLatTuple,
    PinCircleFeature,
    PinEntry,
    PlanMapInternal,
    PlanMapPinSummary,
    PlanPin,
    ResolvedPin,
} from './types.js';

/**
 * Journal auto des actions carte : trace la pose/suppression
 * d'un pin d'ENTITÉ dans la main courante. Fire-and-forget : la journalisation
 * ne doit JAMAIS casser le flux carte (try/catch silencieux + garde de contrat).
 */
function logMapAction(remarques: string): void {
    try {
        const lm = window.LogManager;
        if (typeof lm?.addEntry !== 'function') return;
        const d = new Date();
        const heure = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
        lm.addEntry({ mode: 'free', pax: 'Carte', heure, remarques, auto: true });
    } catch { /* silencieux — cf. ci-dessus */ }
}


export const PinsMethods = {
    // planMap.js:1156-1188
    _onMapClick(this: PlanMapInternal, e: MapMouseEvent): void {
        // Tracé du carroyage en cours : ce clic lui appartient (map-overlays).
        if (this.overlays?.isCapturing()) return;
        // Outil mesure : chaque clic/tap pose un sommet (machine d'états dédiée),
        // sauf un dessin touché sans ligne en cours, qui se lit (retours terrain
        // 2026-10-02 : l'aimant et cette lecture se décident dans `_measureClick`,
        // d'où le point écran). On le traite AVANT la garde drawTool ci-dessous.
        if (this.drawTool === 'measure') {
            if (this._measureState) this._measureClick([e.lngLat.lng, e.lngLat.lat], e.point);
            return;
        }
        // Pendant le drawing, les clics sont gérés par mousedown/up
        if (this.drawTool) return;
        if (this.pendingEntityPin) {
            const { kind, id } = this.pendingEntityPin;
            this._addPin({
                id: `${kind}_${id}_${Date.now()}`,
                entityRef: { kind, id },
                lng: e.lngLat.lng,
                lat: e.lngLat.lat,
            });
            this.pendingEntityPin = null;
            this._hideHint();
            // Ce clic a posé le ping : les autres écoutes `click` (zone d'arrière-plan tapée,
            // draw-layers.ts) ne doivent pas y réagir — retours terrain 2026-10-02.
            if (e.preventDefault) e.preventDefault();
            return;
        }
        if (this.pendingFreePin) {
            const { label, color, kind, icon } = this.pendingFreePin;
            this._addPin({
                id: 'free_' + Date.now(),
                label, color, kind, icon,
                lng: e.lngLat.lng,
                lat: e.lngLat.lat,
            });
            this.pendingFreePin = null;
            this._hideHint();
            if (e.preventDefault) e.preventDefault(); // idem : clic consommé par la pose du ping
        }
    },

    // planMap.js:1190-1195
    _addPin(this: PlanMapInternal, pin: PlanPin): void {
        const pins = this._loadPins();
        pins.push(pin);
        const saved = this._savePins(pins);
        this._renderPins();
        // C5 : pose d'un pin d'entité → main courante, seulement si l'écriture
        // a réussi (sinon le point n'existe pas et le journal mentirait).
        if (saved && pin.entityRef) logMapAction(`Ping posé : ${this._resolvePin(pin).label}`);
    },

    // planMap.js:1197-1201
    _removePin(this: PlanMapInternal, id: string): void {
        const all = this._loadPins();
        const gone = all.find(p => p.id === id);
        const pins = all.filter(p => p.id !== id);
        const saved = this._savePins(pins);
        this._renderPins();
        // C5 : suppression d'un pin d'entité → main courante (jamais bloquant).
        if (saved && gone?.entityRef) logMapAction(`Ping retiré : ${this._resolvePin(gone).label}`);
    },

    /**
     * Suppression d'un point du plan par l'utilisateur (décision 31) :
     * confirmation PUIS retrait immédiat PUIS toast d'annulation pendant 10 s
     * (« Annuler » remet le point à l'identique). Appelée par la roue
     * contextuelle du ping ; `_removePin` reste le retrait pur.
     */
    async _requestRemovePin(this: PlanMapInternal, id: string): Promise<void> {
        const target = this._loadPins().find(p => p.id === id);
        if (!target) return;
        const ok = await confirmDialog({
            message: 'Supprimer ce point du plan ?',
            confirmLabel: 'Supprimer',
            danger: true,
        });
        if (!ok) return;
        const snapshot: PlanPin = { ...target };
        const modeId = currentModeId(); // situation figée à la suppression
        this._removePin(id);
        undoableToast('Point supprimé', {
            // V5 (revue neuve du 25/09) — à l'échéance, le point supprimé ne
            // reviendra pas par une fusion d'archive (pierre tombale).
            onCommit: () => {
                if (this._loadPins().some((p) => p.id === snapshot.id)) return;
                recordTombstone(PINS_KEY, snapshot.id, modeId);
            },
            onUndo: () => {
                const list = this._loadPins();
                if (list.some(p => p.id === snapshot.id)) return; // déjà remis (double annulation)
                list.push(snapshot);
                const saved = this._savePins(list);
                this._renderPins();
                // R27 : le retrait a déjà été journalisé au moment de la
                // suppression ; comme « Annuler » le rétablit, on journalise le
                // rétablissement — sinon la main courante (et le PDF) affirmerait
                // un « Ping retiré » qui n'a pas eu lieu.
                if (saved && snapshot.entityRef) logMapAction(`Ping rétabli : ${this._resolvePin(snapshot).label}`);
            },
        });
    },

    // planMap.js:1203-1207
    // R3-c : délègue à `this.persistence` (adapter posé par createPlanMapState(),
    // state.ts) — enrobe Persist.get sur PINS_KEY, comportement bit-identique
    // (JSON corrompu → .bak, valide un tableau, fallback [] dans tous les cas).
    _loadPins(this: PlanMapInternal): PlanPin[] {
        return this.persistence.loadPins();
    },

    // planMap.js:1209-1214
    // R3-c : idem, délègue à `this.persistence.savePins` — garde QuotaExceededError
    // (événement 'pctac:quota' non bloquant, ne jette jamais). Pas d'alert ici : la
    // persistance des pings ne doit pas bloquer le déplacement tactile sur le terrain.
    _savePins(this: PlanMapInternal, pins: readonly PlanPin[]): boolean {
        return this.persistence.savePins(pins);
    },

    // planMap.js:1216-1226
    _resolvePin(pin: PlanPin): ResolvedPin {
        // Calcule label + couleur effectifs (entité ou libre)
        if (pin.entityRef) {
            const { kind, id } = pin.entityRef;
            const map = { adv: ADVERSARIES_KEY, host: HOSTAGES_KEY, friend: FRIENDS_KEY };
            const item = Storage.loadCollection(map[kind]).find(i => i.id === id);
            // `item.nom`/`prenom`/`unite` : champs de `PctacCollectionItem`, typé en
            // dictionnaire ouvert `[key: string]: unknown` (contracts.ts) — toujours
            // des chaînes en pratique (saisies des formulaires adversaire/otage/ami).
            // Garde de type neutre en observable, même principe que `coordAt`
            // (SPEC-PLANMAP-SPLIT.md §6.3).
            const nom = item && typeof item.nom === 'string' ? item.nom : '';
            const prenom = item && typeof item.prenom === 'string' ? item.prenom : '';
            const unite = item && typeof item.unite === 'string' ? item.unite : '';
            const label = item ? (`${nom} ${prenom}`.trim() || unite || '(sans nom)') : '[supprimé]';
            return { label, color: ENTITY_COLORS[kind], kind };
        }
        // `pin.label`/`pin.color` sont optionnels dans `PlanPin` (données historiques
        // + `noUncheckedIndexedAccess`/`exactOptionalPropertyTypes`) mais toujours
        // renseignés pour un ping libre (posé par `_quickPlacePing`) — repli `''` neutre en observable (même principe que
        // `coordAt`, SPEC-PLANMAP-SPLIT.md §6.3).
        // Texte saisi (« Modifier texte du ping », `_editPinText`) = libellé effectif :
        // la carte l'affiche à la place de `pin.label` (`_buildPinVisual`), et l'export
        // PDF doit lire le même libellé (CONTRAT C2, « PLAN TACTIQUE - LISTE DES POINTS »).
        const text = typeof pin.text === 'string' ? pin.text.trim() : '';
        return { label: text || (pin.label ?? ''), color: pin.color ?? '', kind: pin.kind || 'libre' };
    },

    // Signature légère d'un ping : tout ce qui change le rendu visuel ou le binding.
    // Si elle est identique entre deux rendus, on ne touche pas au DOM (zéro jank).
    // La position (lng/lat) est incluse pour repositionner via setLngLat sans recréer.
    // planMap.js:1231-1243
    _pinSignature(this: PlanMapInternal, pin: PlanPin): string {
        const { label, color, kind } = this._resolvePin(pin);
        const text = (pin.text && pin.text.trim()) ? pin.text : label;
        return [
            pin.lng, pin.lat,
            color, kind,
            pin.icon || '',
            pin.kind || '',
            text,
            pin.locked ? 1 : 0,
            this._locked ? 1 : 0,
            // photo↔ping : sans ce champ, la réconciliation ne
            // redessine jamais le pin après ajout/retrait de photo (branche no-op).
            pin.photoId || '',
        ].join('|');
    },

    // (Re)construit le contenu visuel d'un ping (pinWrap + labelEl) à partir de
    // entry.pin (toujours à jour). Renvoie le labelOffset pour le marker label.
    /**
     * Applique le style visuel d'un cadenas (verrouillé = jaune plein, sinon gris translucide).
     * @param {HTMLElement} badge
     * @param {boolean} locked
     * @param {'corner'|'marker'} variant  'corner' = coin d'un ping ; 'marker' = marqueur centré d'une forme
     */
    // planMap.js:1253-1268
    _applyLockBadgeStyle(badge: HTMLElement, locked: boolean, variant: 'corner' | 'marker'): void {
        badge.textContent = locked ? 'lock' : 'lock_open';
        badge.title = locked
            ? 'Verrouillé — cliquer pour déverrouiller'
            : 'Cliquer pour verrouiller (fige la position)';
        badge.setAttribute('aria-label', badge.title);
        badge.classList.toggle('locked', locked);
        const common = `line-height:1; cursor:pointer; pointer-events:auto; user-select:none;`
            + ` color:${locked ? '#eab308' : '#e5e7eb'};`
            + ` background:rgba(15,18,24,${locked ? '0.95' : '0.7'});`
            + ` box-shadow:0 1px 3px rgba(0,0,0,0.6); border-radius:50%;`
            + ` opacity:${locked ? '1' : '0.82'}; z-index:3;`;
        badge.style.cssText = (variant === 'corner')
            ? common + ` position:absolute; top:-7px; right:-7px; font-size:13px; padding:2px;`
            : common + ` font-size:16px; padding:4px; display:flex; align-items:center; justify-content:center;`;
    },

    /**
     * Fabrique un cadenas cliquable (élément span Material Symbols). Le clic bascule
     * le verrou via `onToggle` ; les pointerdown/mousedown/touchstart sont stoppés pour
     * ne PAS déclencher le drag natif du marker ni la sélection de la forme sous-jacente.
     */
    // planMap.js:1275-1289 — INVARIANT 2a (SPEC-PLANMAP-SPLIT §5.2) : les 3
    // `stopPropagation` (pointerdown/mousedown/touchstart) + le `{ passive: true }`
    // sur touchstart sont OBLIGATOIRES, sans eux le drag natif du marker et la
    // sélection de la forme sous-jacente se déclenchent.
    _makeLockBadge(this: PlanMapInternal, locked: boolean, onToggle: () => void, variant: 'corner' | 'marker'): HTMLSpanElement {
        const badge = document.createElement('span');
        badge.className = 'plan-lock-badge material-symbols-outlined';
        this._applyLockBadgeStyle(badge, locked, variant);
        const stop = (e: Event): void => { e.stopPropagation(); };
        badge.addEventListener('pointerdown', stop);
        badge.addEventListener('mousedown', stop);
        badge.addEventListener('touchstart', stop, { passive: true });
        badge.addEventListener('click', this._safe((e: MouseEvent) => {
            e.stopPropagation();
            // planMap.js:1286 — `if (e.preventDefault) e.preventDefault();` dans
            // l'original : garde défensive contre un événement non standard.
            // Typé `MouseEvent`, `.preventDefault` est une méthode TOUJOURS
            // définie (TS2774 : « this condition will always return true ») ;
            // l'appel direct est neutre en observable.
            e.preventDefault();
            onToggle();
        }, 'lockBadge:click'));
        return badge;
    },

    // planMap.js:1291-1371 — INVARIANT 1 (SPEC-PLANMAP-SPLIT §5.1), LE PLUS
    // IMPORTANT DU PROJET : le `cssText` de `pinWrap` ci-dessous NE DOIT CONTENIR
    // NI `position:` NI `inset:` (cf. commentaire d'origine reporté tel quel juste
    // en dessous). Le badge cadenas (`position:absolute`, cf. `_applyLockBadgeStyle`)
    // dépend de ce contrat.
    _buildPinVisual(this: PlanMapInternal, entry: PinEntry): [number, number] {
        const pin = entry.pin;
        const { label, color, kind } = this._resolvePin(pin);
        // planMap.js:1293 — `kind` déstructuré mais jamais lu dans l'original
        // (code mort local) ; conservé pour fidélité, neutralisé pour
        // `noUnusedLocals` (même traitement que `restrictWidth` dans
        // pdf-export.ts / `otanColor` dans wheels.ts, cf. SPEC-PCTAC-CONVERSION.md §9).
        void kind;
        const isVehicle = (pin.kind === 'Vehicule');
        const glyph = safePinGlyph(pin.icon, isVehicle);
        const pinColor = safePinColor(color);
        const pinWrap = entry.pinWrap;
        let labelOffset: [number, number];

        const locked = !!pin.locked;
        const cursor = (locked || this._locked) ? 'pointer' : 'grab';
        if (glyph) {
            // NB : pas de `position` inline ici — l'élément du marqueur est déjà
            // `position:absolute` via la classe .maplibregl-marker. L'écraser (relative)
            // casse le positionnement carte (dérive au zoom + décalage du label).
            // Le badge cadenas (position:absolute) s'ancre donc déjà sur ce wrap.
            pinWrap.style.cssText = `min-width: 44px; min-height: 44px; width: 44px; height: 44px; cursor: ${cursor}; display: flex; align-items: center; justify-content: center; touch-action: none;`;
            // R18 : glyph et couleur peuvent venir d'une archive forgée — posés
            // par textContent/style, JAMAIS par innerHTML.
            const span = document.createElement('span');
            span.className = 'material-symbols-outlined';
            span.textContent = glyph;
            span.style.fontSize = '36px';
            span.style.color = pinColor;
            span.style.textShadow = '0 0 2px #fff, 0 0 2px #fff, 0 0 2px #fff, 0 0 2px #fff, 0 2px 4px rgba(0,0,0,0.6)';
            span.style.lineHeight = '1';
            span.style.fontVariationSettings = "'FILL' 1";
            pinWrap.replaceChildren(span);
            labelOffset = [0, 22]; // sous l'icône
        } else {
            pinWrap.style.cssText = `min-width: 44px; min-height: 44px; width: 44px; height: 44px; cursor: ${cursor}; display: flex; align-items: center; justify-content: center; touch-action: none;`;
            const svgNs = 'http://www.w3.org/2000/svg';
            const svg = document.createElementNS(svgNs, 'svg');
            svg.setAttribute('width', '26');
            svg.setAttribute('height', '36');
            svg.setAttribute('viewBox', '0 0 22 30');
            svg.style.display = 'block';
            svg.style.filter = 'drop-shadow(0 2px 3px rgba(0,0,0,0.5))';
            const path = document.createElementNS(svgNs, 'path');
            path.setAttribute('d', 'M11,0 C5,0 0,5 0,11 C0,18 11,30 11,30 C11,30 22,18 22,11 C22,5 17,0 11,0 Z');
            path.setAttribute('fill', pinColor);
            path.setAttribute('stroke', '#fff');
            path.setAttribute('stroke-width', '2');
            const dot = document.createElementNS(svgNs, 'circle');
            dot.setAttribute('cx', '11');
            dot.setAttribute('cy', '11');
            dot.setAttribute('r', '4');
            dot.setAttribute('fill', '#fff');
            svg.appendChild(path);
            svg.appendChild(dot);
            pinWrap.replaceChildren(svg);
            labelOffset = [0, 5];
        }

        // Cadenas cliquable TOUJOURS visible : verrouille/déverrouille CE ping.
        // Verrouillé = position figée (le drag natif est désactivé côté marker).
        const pinId = pin.id;
        pinWrap.appendChild(
            this._makeLockBadge(locked, () => this._togglePinLock(pinId, false), 'corner'),
        );

        // Badge photo (photo↔ping) : coin bas-gauche LIBRE (le cadenas
        // occupe top/right). `position:absolute` sur le badge lui-même — INVARIANT 1 :
        // jamais de `position:`/`inset:` dans le cssText de pinWrap.
        if (pin.photoId) {
            const pb = document.createElement('span');
            pb.className = 'plan-photo-badge material-symbols-outlined';
            pb.textContent = 'photo_camera';
            pb.title = 'Voir la photo';
            pb.setAttribute('aria-label', pb.title);
            pb.style.cssText = 'position:absolute; bottom:-7px; left:-7px; font-size:13px; padding:2px;'
                + ' line-height:1; cursor:pointer; pointer-events:auto; user-select:none;'
                + ' color:#38bdf8; background:rgba(15,18,24,0.95);'
                + ' box-shadow:0 1px 3px rgba(0,0,0,0.6); border-radius:50%; z-index:3;';
            // INVARIANT 2a : les 3 stopPropagation obligatoires, sinon le tap
            // déclenche le drag natif du marker.
            const stop = (e: Event): void => { e.stopPropagation(); };
            pb.addEventListener('pointerdown', stop);
            pb.addEventListener('mousedown', stop);
            pb.addEventListener('touchstart', stop, { passive: true });
            pb.addEventListener('click', this._safe((e: MouseEvent) => {
                e.stopPropagation();
                e.preventDefault();
                this._openPinPhotoViewer(pinId);
            }, 'photoBadge:click'));
            pinWrap.appendChild(pb);
        }

        // L'ancre dépend du type → si elle change, on doit la réappliquer.
        const anchor = glyph ? 'center' : 'bottom';
        if (entry.pinMarker && entry._anchor !== anchor) {
            try { entry.pinMarker.setOffset([0, 0]); } catch { /* API MapLibre selon état du style */ }
            // maplibre n'expose pas setAnchor ; l'ancre est figée à la création.
            // Pour rester robuste sans recréer le marker (et perdre les listeners),
            // on compense via l'offset du label seulement ; le pin reste à son ancre
            // d'origine. _anchor est mémorisé pour info.
            entry._anchor = anchor;
        } else if (entry.pinMarker) {
            entry._anchor = anchor;
        }

        // Label : texte custom prioritaire sur le label kind.
        const displayLabel = pin.text && pin.text.trim() ? pin.text : label;
        entry.labelEl.textContent = displayLabel;
        entry.labelEl.style.cssText = `
            padding: 3px 8px;
            background: rgba(0,0,0,0.78);
            color: #fff;
            font-family: var(--font-ui);
            font-size: 13px;
            line-height: 1.2;
            border-left: 4px solid ${pinColor};
            border-radius: 3px;
            white-space: nowrap;
            box-shadow: 0 1px 3px rgba(0,0,0,0.6);
            pointer-events: none;
            text-shadow: 0 1px 2px rgba(0,0,0,0.8);
            letter-spacing: 0.3px;
        `;
        return labelOffset;
    },

    // Attache UNE SEULE FOIS les listeners (tap/double-tap/drag) sur l'entry.
    // Tous lisent entry.pin (mis à jour à chaque réconciliation) → pas de closure
    // stale, pas de listeners orphelins, pas de jank tactile.
    // planMap.js:1376-1488
    _bindPinListeners(this: PlanMapInternal, entry: PinEntry): void {
        const pinWrap = entry.pinWrap;
        const pinMarker = entry.pinMarker;
        const labelMarker = entry.labelMarker;
        if (!pinMarker || !labelMarker) return;

        let originalLngLat: LngLat | null = null;

        // Cercle de diamètre live pendant le drag (lit entry.pin courant).
        const updateLiveCircle = (ll: LngLat): void => {
            const pin = entry.pin;
            if (!(pin.diameterM && pin.diameterM > 0)) return;
            const src = this.map && this.map.getSource<GeoJSONSource>('plan-pin-circles-src');
            if (!src || !this._pinCircleFeatures) return;
            const feats = this._pinCircleFeatures;
            const center: LngLatTuple = [ll.lng, ll.lat];
            const radiusM = pin.diameterM / 2;
            const edge = this._geoEdgeNorth(center, radiusM);
            const coords = this._circlePolygon(center, edge);
            const idx = feats.findIndex(f =>
                f.properties && f.properties._pinId === pin.id,
            );
            if (idx === -1) return;
            const cur = feats[idx];
            if (!cur) return;
            feats[idx] = {
                ...cur,
                geometry: { type: 'Polygon', coordinates: [coords] },
            };
            src.setData({ type: 'FeatureCollection', features: feats });
        };
        entry._updateLiveCircle = updateLiveCircle;

        // Repositionne le pin/label/cercle sur `originalLngLat` (capturé à
        // l'amorce du geste) avant d'ouvrir la roue — anti-jitter, planMap.js:1394-1401.
        const resetToOriginal = (): void => {
            if (!originalLngLat) return;
            pinMarker.setLngLat(originalLngLat);
            labelMarker.setLngLat(originalLngLat);
            const dm = this._pinDiameterLabels && this._pinDiameterLabels[entry.pin.id];
            if (dm) dm.setLngLat(originalLngLat);
            updateLiveCircle(originalLngLat);
        };

        // Machine tap/double-clic desktop + double-tap mobile → `@shared/pin-gestures.js`
        // (extraction VERBATIM de l'ex-`_bindPinListeners`, cf. son en-tête
        // pour l'historique des reverts 804d5c0→c9c2cb0 qui ont figé cette forme).
        const gestures = attachPinGestures(pinWrap, {
            suppressDblZoom: () => {
                if (typeof this._suppressDblZoom === 'function') this._suppressDblZoom();
            },
            onGestureStart: () => {
                pinWrap.style.zIndex = '1000';
                entry.labelEl.style.zIndex = '1000';
                originalLngLat = pinMarker.getLngLat();
            },
            onGestureEnd: () => {
                pinWrap.style.zIndex = '';
                entry.labelEl.style.zIndex = '';
            },
            onSingleTap: (info) => {
                // Desktop : repositionne à chaque tap valide (mémorisé pour un
                // futur double-clic). Mobile : PAS de reset ici (planMap.js:1462-1483,
                // seul le tap qui APPARIE un double-tap repositionne).
                if (!info.isTouch) resetToOriginal();
            },
            onDoubleTap: () => {
                resetToOriginal();
                this._openPingOptionsWheel(entry.pin.id);
            },
        }, {
            isExcluded: (target) => !!(target instanceof Element && target.closest('.plan-lock-badge, .plan-photo-badge')),
            safe: (fn, label) => this._safe(fn, label),
            extraTouchTargets: [entry.labelEl],
        });
        // Pas de détachement explicite (`gestures.detach()`) ici : comme
        // l'original, les listeners sont garbage-collectés avec `pinWrap`/
        // `labelEl` quand `pinMarker.remove()` les retire du DOM (:515 ci-dessous).

        // ─── MAPLIBRE DRAG EVENTS (NATIF POUR MOBILE & DESKTOP) ───
        pinMarker.on('dragstart', this._safe(() => {
            gestures.notifyDragStart();
            this._pinDragging = true;
            pinWrap.style.cursor = 'grabbing';
            pinWrap.style.opacity = '0.85';
            entry.labelEl.style.opacity = '0.5';
        }, 'pin:dragstart'));

        pinMarker.on('drag', this._safe(() => {
            const ll = pinMarker.getLngLat();
            labelMarker.setLngLat(ll);
            updateLiveCircle(ll);
            const dm = this._pinDiameterLabels && this._pinDiameterLabels[entry.pin.id];
            if (dm) dm.setLngLat(ll);
        }, 'pin:drag'));

        pinMarker.on('dragend', this._safe(() => {
            gestures.notifyDragEnd();
            pinWrap.style.cursor = 'grab';
            pinWrap.style.opacity = '1';
            entry.labelEl.style.opacity = '1';
            const ll = pinMarker.getLngLat();
            labelMarker.setLngLat(ll);
            const pinId = entry.pin.id;
            // Relit le stockage PUIS applique le déplacement PUIS écrit : ce que
            // l'autre onglet a ajouté pendant le glisser est conservé (décision 29).
            const allPins = this._loadPins();
            const target = allPins.find(p => p.id === pinId);
            if (target) {
                target.lng = ll.lng;
                target.lat = ll.lat;
                this._savePins(allPins);
                // Maintient entry.pin cohérent avec la nouvelle position.
                entry.pin = target;
            }
            this._pinDragging = false;
            this._flushPendingRemoteReload();
            this._renderPinDecorations();
        }, 'pin:dragend'));
    },

    // Réconciliation par ID : on ne détruit/recrée QUE le strict nécessaire.
    //  - nouveau ping        → création + binding des listeners (une seule fois)
    //  - signature changée   → maj EN PLACE (position + contenu DOM)
    //  - id disparu          → suppression du marker
    // planMap.js:1494-1565
    _renderPins(this: PlanMapInternal): void {
        if (!this.map) return;
        const map = this.map;
        if (!this._pinMarkers) this._pinMarkers = new Map(); // id -> entry
        // Capture locale : cf. en-tête de fichier (narrowing de `this._pinMarkers`
        // invalidé par les appels de méthode qui suivent).
        const pinMarkers = this._pinMarkers;

        const pins = visibleCarto(this._loadPins());
        const seen = new Set<string>();

        for (const pin of pins) {
            seen.add(pin.id);
            const sig = this._pinSignature(pin);
            let entry = pinMarkers.get(pin.id);

            if (!entry) {
                // --- CRÉATION ---
                const pinWrap = document.createElement('div');
                // Marqueur identifiable : permet à _shapePointerDown d'ignorer un geste
                // qui démarre sur un ping (évite de déplacer la forme sous-jacente).
                pinWrap.classList.add('plan-pin');
                const labelEl = document.createElement('div');
                labelEl.classList.add('plan-pin-label');
                entry = { pin, pinWrap, labelEl, pinMarker: null, labelMarker: null, sig: null, _anchor: null };

                const isVehicle = (pin.kind === 'Vehicule');
                const anchor = safePinGlyph(pin.icon, isVehicle) ? 'center' : 'bottom';

                const labelOffset = this._buildPinVisual(entry);
                entry._anchor = anchor;

                // INVARIANT 2b (SPEC-PLANMAP-SPLIT §5.3) : verrou par-ping ≠ verrou
                // global — les deux conditions sont combinées à la création…
                entry.pinMarker = new maplibregl.Marker({ element: pinWrap, anchor, draggable: !this._locked && !pin.locked })
                    .setLngLat([pin.lng, pin.lat])
                    .addTo(map);
                entry.labelMarker = new maplibregl.Marker({ element: labelEl, anchor: 'top', offset: labelOffset })
                    .setLngLat([pin.lng, pin.lat])
                    .addTo(map);

                // Listeners attachés UNE SEULE FOIS.
                this._bindPinListeners(entry);

                entry.sig = sig;
                pinMarkers.set(pin.id, entry);
            } else if (entry.sig !== sig) {
                // --- MAJ EN PLACE ---
                entry.pin = pin;
                // Position (toujours sûr de la resync, peu coûteux).
                entry.pinMarker?.setLngLat([pin.lng, pin.lat]);
                entry.labelMarker?.setLngLat([pin.lng, pin.lat]);
                // Contenu visuel + offset du label.
                const labelOffset = this._buildPinVisual(entry);
                try { entry.labelMarker?.setOffset(labelOffset); } catch { /* API MapLibre selon état du style */ }
                // État draggable (verrou global OU individuel) sans recréer le marker.
                // …et à la mise à jour (INVARIANT 2b, §5.3).
                try {
                    entry.pinMarker?.setDraggable(!this._locked && !pin.locked);
                } catch { /* API MapLibre selon état du style */ }
                entry.sig = sig;
            } else {
                // Signature identique : on garde entry.pin pointé sur l'objet courant
                // (les coords peuvent être référentiellement neuves après reload).
                entry.pin = pin;
            }
        }

        // --- SUPPRESSION des ids disparus uniquement ---
        for (const [id, entry] of pinMarkers) {
            if (seen.has(id)) continue;
            // planMap.js:1558-1559 — `entry.pinMarker && entry.pinMarker.remove();` dans
            // l'original ; réécrit en `if` pour satisfaire `no-unused-expressions`
            // (ESLint), même sémantique (appel conditionnel, sous try/catch).
            try { if (entry.pinMarker) entry.pinMarker.remove(); } catch { /* déjà retiré du DOM — sans effet */ }
            try { if (entry.labelMarker) entry.labelMarker.remove(); } catch { /* déjà retiré du DOM — sans effet */ }
            pinMarkers.delete(id);
        }

        // Re-render des cercles de diamètre & texte des pings.
        this._renderPinDecorations();
    },

    // ============================================================
    // ============  PINGS : décorations (diamètre + texte) =======
    // ============================================================
    // planMap.js:1570-1659
    _renderPinDecorations(this: PlanMapInternal): void {
        if (this._pinDecoMarkers) this._pinDecoMarkers.forEach(m => { try { m.remove(); } catch { /* déjà retiré du DOM — sans effet */ } });
        this._pinDecoMarkers = [];
        // Capture locale : cf. en-tête de fichier.
        const pinDecoMarkers = this._pinDecoMarkers;
        if (this._pinDiameterSrc) {
            try {
                const src = this.map && this.map.getSource<GeoJSONSource>('plan-pin-circles-src');
                if (src) src.setData({ type: 'FeatureCollection', features: [] });
            } catch { /* API MapLibre selon état du style */ }
        }
        if (!this.map) return;
        const map = this.map;

        // Cercles géodésiques pour les pings avec diameterM
        // On garde une copie locale `_pinCircleFeatures` pour pouvoir mettre à jour
        // une feature individuelle live pendant le drag (par _pinId dans properties).
        // `pin.showDiameter === false` permet de masquer le cercle sans perdre la valeur.
        const circleFeatures: PinCircleFeature[] = [];
        for (const pin of this._loadPins()) {
            if (pin.diameterM && pin.diameterM > 0 && pin.showDiameter !== false) {
                const center: LngLatTuple = [pin.lng, pin.lat];
                const radiusM = pin.diameterM / 2;
                // Arête géodésique due nord (rayon terrestre R unifié) plutôt que
                // l'approximation 111320 m/° : cercle exact = diameterM à toute latitude.
                const edge = this._geoEdgeNorth(center, radiusM);
                const coords = this._circlePolygon(center, edge);
                circleFeatures.push({
                    type: 'Feature',
                    geometry: { type: 'Polygon', coordinates: [coords] },
                    properties: { color: pin.color || '#3b82f6', _pinId: pin.id },
                });
            }
        }
        this._pinCircleFeatures = circleFeatures;
        // Labels textuels du diamètre pour chaque ping concerné
        this._pinDiameterLabels = {};
        // Capture locale : cf. en-tête de fichier.
        const diameterLabels = this._pinDiameterLabels;
        if (this._diameterGlobal) {
            for (const pin of this._loadPins()) {
                if (!(pin.diameterM && pin.diameterM > 0 && pin.showDiameter !== false)) continue;
                const div = document.createElement('div');
                div.className = 'plan-diameter-label';
                div.textContent = `⌀ ${this._formatDistance(pin.diameterM)}`;
                div.style.cssText = `
                    background: rgba(20,24,32,0.85);
                    color: #fff;
                    padding: 3px 9px;
                    border-radius: 10px;
                    border: 1px solid ${pin.color || '#3b82f6'};
                    font-family: var(--font-data, ui-monospace, monospace);
                    font-size: 12px;
                    font-weight: 600;
                    white-space: nowrap;
                    pointer-events: none;
                    box-shadow: 0 2px 6px rgba(0,0,0,0.5);
                `;
                const m = new maplibregl.Marker({ element: div, anchor: 'top', offset: [0, 56] })
                    .setLngLat([pin.lng, pin.lat]).addTo(map);
                pinDecoMarkers.push(m);
                diameterLabels[pin.id] = m;
            }
        }
        // Source/layer pour les cercles de ping
        // planMap.js:1627 — `this.map.getSource && …` dans l'original : garde
        // défensive de présence de méthode. `map` est ici un `MapLibreMap` typé
        // (capturé après `if (!this.map) return;`), `.getSource` y est une
        // méthode TOUJOURS définie (TS2774 : « this condition will always
        // return true ») ; l'omission de cette clause est neutre en observable.
        // Audit PDF 2026-09-25 (M7) : avant le chargement du style, `addSource`
        // jette « Style is not done loading » et les cercles manquaient à la
        // capture ; ils sont posés par le gestionnaire `load` (map-core.ts).
        if (!this._pinDiameterSrc && circleFeatures.length && map.style?._loaded) {
            try {
                map.addSource('plan-pin-circles-src', {
                    type: 'geojson', data: { type: 'FeatureCollection', features: circleFeatures },
                });
                map.addLayer({
                    id: 'plan-pin-circles-fill',
                    type: 'fill',
                    source: 'plan-pin-circles-src',
                    paint: {
                        'fill-color': ['coalesce', ['get', 'color'], '#3b82f6'],
                        'fill-opacity': 0.10,
                    },
                });
                map.addLayer({
                    id: 'plan-pin-circles-line',
                    type: 'line',
                    source: 'plan-pin-circles-src',
                    paint: {
                        'line-color': ['coalesce', ['get', 'color'], '#3b82f6'],
                        'line-width': 2,
                        'line-dasharray': [3, 3],
                        'line-opacity': 0.8,
                    },
                });
                this._pinDiameterSrc = true;
            } catch (e) {
                console.error('[PlanMap] couche cercles ping échec:', e);
            }
        } else if (this._pinDiameterSrc) {
            try {
                const src = map.getSource<GeoJSONSource>('plan-pin-circles-src');
                if (src) src.setData({ type: 'FeatureCollection', features: circleFeatures });
            } catch { /* API MapLibre selon état du style */ }
        }
    },

    /** Verrouille / déverrouille la position d'UN ping (indépendamment du verrou global). */
    // planMap.js:3727-3738 — INVARIANT 2b (SPEC-PLANMAP-SPLIT §5.3) : le défaut
    // `reopenWheel = true` est REQUIS (la roue rouvre après un toggle depuis elle-même) ;
    // le cadenas direct (`_buildPinVisual`) appelle avec `false` explicite.
    _togglePinLock(this: PlanMapInternal, pinId: string, reopenWheel = true): void {
        const list = this._loadPins();
        const pin = list.find(p => p.id === pinId);
        if (!pin) return;
        pin.locked = !pin.locked;
        this._savePins(list);
        this._renderPins();
        this._showHint(pin.locked ? 'Ping verrouillé' : 'Ping déverrouillé');
        setTimeout(() => this._hideHint(), 1400);
        // Depuis la roue : la rouvre pour refléter l'état. Depuis le cadenas direct : non.
        if (reopenWheel) this._openPingOptionsWheel(pinId);
    },

    /**
     * Résumé des pings courants pour l'export PDF (CONTRAT C2).
     * @returns {Array<{label:string, lat:number, lng:number, diameterM:(number|null)}>}
     *          [] si aucun ping. Réutilise _loadPins (même source que _renderPins)
     *          et _resolvePin pour le libellé effectif (entité ou libre).
     */
    // planMap.js:5025-5046 — CONTRAT PUBLIC C2 : ne doit JAMAIS jeter.
    getPinsSummary(this: PlanMapInternal): PlanMapPinSummary[] {
        try {
            const pins = this._loadPins();
            if (!Array.isArray(pins)) return [];
            return pins.map(pin => {
                let label: string;
                try { label = this._resolvePin(pin).label; }
                catch { label = pin.label || pin.text || ''; }
                const dia = (typeof pin.diameterM === 'number' && pin.diameterM > 0)
                    ? pin.diameterM : null;
                return {
                    label: label || '',
                    lat: pin.lat,
                    lng: pin.lng,
                    diameterM: dia,
                    mgrs: mgrsOf(pin.lng, pin.lat),
                    cell: this.overlays?.cellAt(pin.lng, pin.lat) ?? null,
                };
            });
        } catch (e) {
            console.error('[PlanMap] getPinsSummary échec:', e);
            return [];
        }
    },
};

/* ─── Point proposé par une photo (décision 34, C9) ────────────────────────
 * Une photo portant une position GPS émet `pctac:add-point`
 * `{ lat, lon, label }` (lot B). On crée un point du plan (icône photo,
 * libellé reçu) que la carte soit déjà ouverte ou non : `_addPin` écrit dans
 * le stockage du plan, et `_renderPins` ne fait rien tant qu'il n'y a pas de
 * carte. Coordonnées invalides : ignorées. */
export const PHOTO_POINT_ICON = 'photo_camera';

/** Crée le point du plan depuis un détail d'évènement ; `false` si ignoré. */
export function addPhotoPoint(detail: { lat?: unknown; lon?: unknown; label?: unknown } | undefined): boolean {
    const lat = Number(detail?.lat);
    const lon = Number(detail?.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return false;
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return false;
    const raw = detail?.label;
    const label = typeof raw === 'string' && raw.trim() ? raw.trim().slice(0, 80) : 'Photo';
    const pm = (window as unknown as { PlanMap?: PlanMapInternal }).PlanMap;
    if (!pm || typeof pm._addPin !== 'function') return false;
    pm._addPin({
        id: `photo_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
        lng: lon,
        lat,
        label,
        kind: 'libre',
        icon: PHOTO_POINT_ICON,
        color: '#0ea5e9',
    });
    try { toast('Point ajouté au plan', { kind: 'success' }); } catch { /* jamais bloquant */ }
    return true;
}

if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('pctac:add-point', (ev) => {
        try {
            addPhotoPoint((ev as CustomEvent<{ lat?: unknown; lon?: unknown; label?: unknown }>).detail);
        } catch { /* un évènement malformé ne doit jamais casser l'application */ }
    });
}
