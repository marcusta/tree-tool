// Leaf pictures: a species that names leafPictures has every map of them in atlas/, and the Scots pine names the
// calibrated needles (atlas/pine-grown). The web editor, the tree lab app and scripts/engine.ts read nothing else.
import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { leafPictureFiles, SPECIES } from './species';

const atlas = path.join(import.meta.dir, 'atlas');

describe('leaf pictures', () => {
    test('the Scots pine draws its needles from atlas/pine-grown', () => {
        expect(SPECIES.pine!.leafPictures).toBe('pine-grown/pine');
    });

    test('every species with leafPictures has its albedo, normal and roughness maps in atlas/', () => {
        const named = Object.keys(SPECIES).filter(id => leafPictureFiles(id));
        expect(named).toContain('pine');
        for (const id of named) {
            const f = leafPictureFiles(id)!;
            for (const file of [f.leaf, f.leafNormal, f.leafRough]) expect(`${id}: ${existsSync(path.join(atlas, file))}`).toBe(`${id}: true`);
        }
    });

    test('a species without leafPictures has none', () => {
        expect(leafPictureFiles('birch')).toBeNull();
    });
});
