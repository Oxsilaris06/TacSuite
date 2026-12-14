/**
 * tl-nom.ts — Nom affiché d'un opérateur Tchap : prénom et nom, ou trigramme.
 */
export type TlNomMode = 'nom' | 'trigramme';

const capitalise = (w: string): string => w.split('-').map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join('-');

function mots(sender: string, displayname: string | null | undefined): string[] {
  let s = (displayname || sender.replace(/^@/, '').split(':')[0] || '').trim();
  s = s.replace(/\s*\[[^\]]*\]\s*$/, '').split('@')[0] ?? '';
  s = s.replace(/-[a-z0-9]+(\.[a-z0-9]+)+$/i, '');
  return s.split(/[\s._]+/).filter(Boolean);
}

export function nomAffiche(sender: string, displayname: string | null | undefined, mode: TlNomMode): string {
  const m = mots(sender, displayname);
  if (m.length === 0) return sender;
  if (mode === 'nom') return m.map(capitalise).join(' ');
  const sansAccent = (w: string): string => w.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/gi, '');
  const [premier = '', dernier = ''] = [m[0], m[m.length - 1]];
  const tri = m.length === 1 ? sansAccent(premier).slice(0, 3) : sansAccent(premier).charAt(0) + sansAccent(dernier).slice(0, 2);
  return tri.toUpperCase() || sender;
}
