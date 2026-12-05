export interface RoleIcon { glyph: string; star: boolean; tone?: 'inter' | 'dispo' }

const BY_FONCTION: Record<string, RoleIcon> = {
    'Chef inter': { glyph: 'electric_bolt', star: true, tone: 'inter' },
    'Chef dispo': { glyph: 'star', star: false, tone: 'dispo' },
    'Chef Oscar': { glyph: 'undereye', star: false },
    'Chef de bord': { glyph: 'search_hands_free', star: true },
    'Conducteur': { glyph: 'search_hands_free', star: false },
    'DE': { glyph: 'search', star: false },
    'Cyno': { glyph: 'pets', star: false },
    'Inter': { glyph: 'electric_bolt', star: false },
    'Effrac': { glyph: 'hardware', star: false },
    'AO': { glyph: 'visibility', star: false },
};

const BY_CELLULE: [string, string][] = [['India', 'electric_bolt'], ['AO', 'visibility'], ['Effrac', 'hardware']];

export function roleIcon(fonction: string, cellule: string): RoleIcon | null {
    const own = new Set((fonction || '').split(',').map(f => f.trim()));
    const best = Object.keys(BY_FONCTION).find(f => own.has(f));
    if (best) return BY_FONCTION[best] ?? null;
    const cell = BY_CELLULE.find(([p]) => (cellule || '').startsWith(p));
    return cell ? { glyph: cell[1], star: false } : null;
}

export function roleIconHtml(fonction: string, cellule: string): string {
    const icon = roleIcon(fonction, cellule);
    if (!icon) return '';
    const ms = 'material-symbols-outlined';
    const tone = icon.tone ? ` role-icon--${icon.tone}` : '';
    if (!icon.star) return `<span class="role-icon${tone}" aria-hidden="true"><span class="${ms}">${icon.glyph}</span></span>`;
    return `<span class="role-icon role-icon--chef${tone}" aria-hidden="true"><span class="${ms} role-star">star</span><span class="${ms} role-badge">${icon.glyph}</span></span>`;
}
