import { esc } from '@shared/ui-platform.js';

export function commonDir(dirs: readonly string[]): string {
    const counts = new Map<string, number>();
    for (const raw of dirs) {
        const d = raw.trim();
        if (d) counts.set(d, (counts.get(d) ?? 0) + 1);
    }
    let best = '';
    let bestCount = 0;
    let tie = false;
    for (const [d, n] of counts) {
        if (n > bestCount) { best = d; bestCount = n; tie = false; }
        else if (n === bestCount) tie = true;
    }
    return tie ? '' : best;
}

export function refreshVehicleSummary(row: HTMLElement): void {
    const members = [...row.querySelectorAll<HTMLElement>('.patracdvr-member-btn')];
    const common = commonDir(members.map(m => m.dataset.dir ?? ''));
    members.forEach(m => m.classList.toggle('dir-common', !!common && (m.dataset.dir ?? '').trim() === common));
    const box = row.querySelector<HTMLElement>('.vehicle-badges');
    if (!box) return;
    const pax = `<span class="vehicle-pill">${members.length} PAX</span>`;
    const radio = common ? `<span class="vehicle-pill vehicle-pill--radio"><span class="material-symbols-outlined" aria-hidden="true">cell_tower</span>${esc(common)}</span>` : '';
    box.innerHTML = pax + radio;
}

export function watchVehicleSummary(row: HTMLElement): void {
    const container = row.querySelector<HTMLElement>('.patracdvr-members-container');
    if (!container) return;
    refreshVehicleSummary(row);
    new MutationObserver(() => refreshVehicleSummary(row))
        .observe(container, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-dir'] });
}
