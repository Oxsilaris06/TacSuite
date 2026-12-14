import { describe, it, expect } from 'vitest';
import { droppedImages, titleFromFile } from '@pctac/photo-drop.js';

describe('glisser-déposer de photos', () => {
    it('garde les images et ignore le reste', () => {
        const files = [new File(['a'], 'a.jpg', { type: 'image/jpeg' }), new File(['b'], 'b.pdf', { type: 'application/pdf' })];
        expect(droppedImages(files).map((f) => f.name)).toEqual(['a.jpg']);
    });
    it('tire un titre du nom de fichier', () => {
        expect(titleFromFile('porte_arriere.jpeg')).toBe('porte arriere');
    });
});
