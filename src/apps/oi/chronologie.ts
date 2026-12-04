/**
 * chronologie.ts — Bornes des jalons de l'OI.
 *
 * T0 à T99 au plus. Le bouton « Ajouter Événement » est désactivé dès que les
 * 100 jalons existent ; il se réactive à la suppression d'un jalon
 * (`MutationObserver` sur le conteneur, installé au chargement).
 */
export const MAX_TIME_EVENT_TYPE = 99;

/** Choix du menu « type » : T0..T99, plus la valeur chargée si elle est hors bornes. */
export function timeEventTypeOptions(selected: string): string[] {
    const options = Array.from({ length: MAX_TIME_EVENT_TYPE + 1 }, (_, i) => `T${i}`);
    if (selected && !options.includes(selected)) options.push(selected);
    return options;
}

/** `count` = jalons déjà présents : on peut encore ajouter tant qu'il en manque un. */
export function canAddTimeEvent(count: number): boolean {
    return count <= MAX_TIME_EVENT_TYPE;
}

/** Reflète l'état du bouton d'ajout sur le nombre réel de jalons présents. */
export function syncTimeEventAddButton(): void {
    const container = document.getElementById('time_events_container');
    const button = document.querySelector<HTMLButtonElement>('[data-action="add-time-event"]');
    if (!container || !button) return;
    const full = !canAddTimeEvent(container.querySelectorAll('.time-item').length);
    button.disabled = full;
    button.title = full ? 'Maximum T99 atteint : supprimez un jalon pour en ajouter un autre.' : '';
}

/** Installe la surveillance (idempotente) qui réactive le bouton après une suppression. */
export function initChronologyAddWatch(): void {
    const container = document.getElementById('time_events_container');
    if (!container || container.dataset.addWatch === 'true') return;
    container.dataset.addWatch = 'true';
    new MutationObserver(() => syncTimeEventAddButton()).observe(container, { childList: true });
    syncTimeEventAddButton();
}
