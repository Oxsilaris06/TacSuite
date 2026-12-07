import { describe, it, expect } from 'vitest';
import { imageDimensions, imageWithinLimits, MAX_IMAGE_PIXELS } from '../../../src/shared/image-dimensions.js';

const u8 = (...b: number[]): Uint8Array => new Uint8Array(b);
const be16 = (n: number): number[] => [(n >> 8) & 255, n & 255];
const be32 = (n: number): number[] => [(n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255];
const le16 = (n: number): number[] => [n & 255, (n >> 8) & 255];
const le32 = (n: number): number[] => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];

const png = (w: number, h: number) => u8(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...be32(13), 0x49, 0x48, 0x44, 0x52, ...be32(w), ...be32(h), 8, 6, 0, 0, 0);
const jpeg = (w: number, h: number) => u8(0xff, 0xd8, 0xff, 0xe1, ...be16(6), 1, 2, 3, 4, 0xff, 0xc0, ...be16(11), 8, ...be16(h), ...be16(w), 1, 1, 0x11, 0);
const gif = (w: number, h: number) => u8(0x47, 0x49, 0x46, 0x38, 0x39, 0x61, ...le16(w), ...le16(h), 0);
const webpX = (w: number, h: number) => u8(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x58, ...le32(10), 0, 0, 0, 0, (w - 1) & 255, ((w - 1) >> 8) & 255, ((w - 1) >> 16) & 255, (h - 1) & 255, ((h - 1) >> 8) & 255, ((h - 1) >> 16) & 255);
const bmp = (w: number, h: number) => u8(0x42, 0x4d, ...le32(0), 0, 0, 0, 0, ...le32(54), ...le32(40), ...le32(w), ...le32(h));

describe("dimensions lues dans l'en-tête, sans décoder", () => {
    it('PNG, JPEG (après un segment EXIF), GIF, WebP étendu, BMP', () => {
        expect(imageDimensions(png(4000, 3000))).toEqual({ width: 4000, height: 3000 });
        expect(imageDimensions(jpeg(2560, 1920))).toEqual({ width: 2560, height: 1920 });
        expect(imageDimensions(gif(320, 200))).toEqual({ width: 320, height: 200 });
        expect(imageDimensions(webpX(5000, 4000))).toEqual({ width: 5000, height: 4000 });
        expect(imageDimensions(bmp(800, -600))).toEqual({ width: 800, height: 600 });
    });

    it('format inconnu ou en-tête tronqué : aucune dimension', () => {
        expect(imageDimensions(u8(1, 2, 3, 4))).toBeNull();
        expect(imageDimensions(jpeg(100, 100).slice(0, 12))).toBeNull();
    });
});

describe('photo piégée refusée avant décodage', () => {
    it('photo normale acceptée', () => {
        expect(imageWithinLimits(jpeg(4000, 3000))).toBe(true);
    });
    it('bombe de pixels (quelques octets, 60 000 × 60 000) refusée', () => {
        expect(imageWithinLimits(png(60000, 60000))).toBe(false);
        expect(imageWithinLimits(jpeg(65000, 65000))).toBe(false);
    });
    it('au-delà du plafond de pixels refusée, même sous la limite de côté', () => {
        const side = Math.ceil(Math.sqrt(MAX_IMAGE_PIXELS)) + 1;
        expect(imageWithinLimits(png(side, side))).toBe(false);
    });
    it('dimensions nulles ou illisibles refusées', () => {
        expect(imageWithinLimits(png(0, 100))).toBe(false);
        expect(imageWithinLimits(u8(1, 2, 3))).toBe(false);
    });
});
