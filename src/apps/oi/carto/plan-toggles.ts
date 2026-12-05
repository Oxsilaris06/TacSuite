// Praxis-Rust — Copyright 2026. Usage interne, license a finaliser.
import * as maplibregl from 'maplibre-gl';

import { toast } from '@shared/feedback.js';
import { pathLength } from '@shared/geo-shapes.js';

import { formatDistance } from './measure.js';
import type { OICartoInternal, OiCartoShape } from './types.js';

export function circleDiameterLabel(s: OiCartoShape): string | null {
    if (s.type !== 'circle' || !s.center || !s.edge) return null;
    const d = 2 * pathLength([s.center, s.edge]);
    const txt = formatDistance(d);
    return txt ? `⌀ ${txt}` : null;
}

export function pinIsFixed(pin: { locked?: boolean | null | undefined }, globalLocked: boolean): boolean {
    return !!pin.locked || globalLocked;
}

const PLAN_LOCK_KEY = 'oiCartoPlanLocked';

export function loadPlanLocked(): boolean {
    try { return localStorage.getItem(PLAN_LOCK_KEY) === '1'; } catch { return false; }
}

export function savePlanLocked(locked: boolean): void {
    try { localStorage.setItem(PLAN_LOCK_KEY, locked ? '1' : '0'); } catch { /* stockage indisponible */ }
}

export const PlanToggleMethods = {
    _toggleGlobalLock(this: OICartoInternal): void {
        this._planLocked = !this._planLocked;
        savePlanLocked(this._planLocked);
        this._updateLockButton();
        if (this._planLocked) this._clearHandles();
        else this._renderHandles();
        this._renderPins();
        toast(this._planLocked ? 'Positions verrouillées : pins et dessins figés' : 'Positions déverrouillées : déplacement réactivé');
    },

    _updateLockButton(this: OICartoInternal): void {
        const btn = document.getElementById('oi_carto_draw_lock');
        if (!btn) return;
        const icon = btn.querySelector('.material-symbols-outlined');
        if (icon) icon.textContent = this._planLocked ? 'lock' : 'lock_open';
        btn.style.color = this._planLocked ? '#eab308' : 'var(--text-primary)';
        btn.title = this._planLocked ? 'Positions verrouillées (cliquer pour déverrouiller)' : 'Verrouiller la position des pins et dessins';
        btn.setAttribute('aria-pressed', String(this._planLocked));
    },

    _toggleGlobalDiameter(this: OICartoInternal): void {
        this._diameterGlobal = !this._diameterGlobal;
        const btn = document.getElementById('oi_carto_draw_diameter_toggle');
        if (btn) {
            btn.style.color = this._diameterGlobal ? '#22c55e' : 'var(--text-muted)';
            btn.title = this._diameterGlobal ? 'Diamètres affichés (cliquer pour masquer)' : 'Diamètres masqués (cliquer pour afficher)';
            btn.setAttribute('aria-pressed', String(this._diameterGlobal));
        }
        this._renderDiameters();
    },

    _renderDiameters(this: OICartoInternal): void {
        this._diameterMarkers.forEach(m => { try { m.remove(); } catch { /* déjà retiré */ } });
        this._diameterMarkers = [];
        if (!this.map || !this._diameterGlobal) return;
        for (const s of this._loadShapes()) {
            const label = circleDiameterLabel(s);
            if (!label || !s.center) continue;
            const div = document.createElement('div');
            div.className = 'oi-carto-diameter-label';
            div.textContent = label;
            div.style.borderColor = s.color || '#fff';
            this._diameterMarkers.push(new maplibregl.Marker({ element: div, anchor: 'top', offset: [0, 14] }).setLngLat(s.center).addTo(this.map));
        }
    },
};
