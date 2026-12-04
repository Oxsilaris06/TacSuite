/**
 * oi-chronologie.test.ts — Bornes de la chronologie de l'OI.
 *
 * Défaut signalé : le bouton + ne propose que T0 à T5. Attendu : T0 jusqu'à
 * T99 inclus, et bouton d'ajout désactivé une fois T99 atteint.
 */
import { afterEach, describe, expect, it } from 'vitest';

import {
    MAX_TIME_EVENT_TYPE,
    canAddTimeEvent,
    syncTimeEventAddButton,
    timeEventTypeOptions,
} from '@oi/chronologie.js';

afterEach(() => {
    document.body.innerHTML = '';
});

describe('timeEventTypeOptions', () => {
    it('propose T0 à T99 inclus (100 choix)', () => {
        const options = timeEventTypeOptions('T0');
        expect(options).toHaveLength(MAX_TIME_EVENT_TYPE + 1);
        expect(options[0]).toBe('T0');
        expect(options[MAX_TIME_EVENT_TYPE]).toBe('T99');
    });

    it('garde la valeur chargée sélectionnable, même au-delà de T99 (session ancienne)', () => {
        const options = timeEventTypeOptions('T120');
        expect(options).toContain('T120');
    });
});

describe('canAddTimeEvent', () => {
    it('autorise tant que T99 n’est pas atteint', () => {
        expect(canAddTimeEvent(0)).toBe(true);
        expect(canAddTimeEvent(99)).toBe(true);
    });

    it('refuse au-delà de T99', () => {
        expect(canAddTimeEvent(100)).toBe(false);
    });
});

describe('syncTimeEventAddButton', () => {
    function setup(count: number): HTMLButtonElement {
        document.body.innerHTML = `
            <div id="time_events_container">${'<div class="time-item"></div>'.repeat(count)}</div>
            <button type="button" class="add-btn" data-action="add-time-event">Ajouter Événement</button>`;
        const button = document.querySelector<HTMLButtonElement>('[data-action="add-time-event"]');
        if (!button) throw new Error('bouton absent');
        return button;
    }

    it('désactive le bouton quand les 100 jalons T0..T99 sont atteints', () => {
        const button = setup(100);
        syncTimeEventAddButton();
        expect(button.disabled).toBe(true);
        expect(button.title).toContain('T99');
    });

    it('réactive le bouton sous 100 jalons', () => {
        const button = setup(99);
        syncTimeEventAddButton();
        expect(button.disabled).toBe(false);
    });
});
