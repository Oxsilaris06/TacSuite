/**
 * photo-drop.ts — Glisser-déposer d'une image venue d'ailleurs (bureau,
 * autre site) sur l'onglet Photos : le fichier remplit le champ « + » du
 * formulaire d'ajout, le titre est proposé depuis le nom de fichier.
 */

export function droppedImages(files: ArrayLike<File>): File[] {
    return Array.from(files).filter((f) => f.type.startsWith('image/'));
}

export function titleFromFile(name: string): string {
    return name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 120);
}

function hasFiles(e: DragEvent): boolean {
    return Array.from(e.dataTransfer?.types ?? []).includes('Files');
}

export function wirePhotoDrop(): void {
    const view = document.getElementById('view-photos');
    const input = document.getElementById('photo_file');
    const title = document.getElementById('photo_title');
    if (!view || !(input instanceof HTMLInputElement) || !(title instanceof HTMLInputElement)) return;
    view.addEventListener('dragover', (e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        view.classList.add('pctac-drop-target');
    });
    view.addEventListener('dragleave', (e) => {
        if (e.target === view) view.classList.remove('pctac-drop-target');
    });
    view.addEventListener('drop', (e) => {
        view.classList.remove('pctac-drop-target');
        if (!hasFiles(e)) return;
        e.preventDefault();
        const [img] = droppedImages(e.dataTransfer?.files ?? []);
        if (!img) return;
        const dt = new DataTransfer();
        dt.items.add(img);
        input.files = dt.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
        if (!title.value.trim()) title.value = titleFromFile(img.name);
        title.focus();
    });
}
