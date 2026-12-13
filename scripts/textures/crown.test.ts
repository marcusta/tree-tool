import { expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { labProgram } from './crown';

test('--app takes a build folder, TreeLab.exe or TreeLab.app, and starts the program inside an .app', () => {
    const dir = mkdtempSync(join(tmpdir(), 'crown-app-'));
    try {
        // nothing there, and a folder with no player in it
        expect(() => labProgram(join(dir, 'none'))).toThrow('no tree lab app');
        expect(() => labProgram(dir)).toThrow('no tree lab app');

        const win = join(dir, 'win');
        mkdirSync(win);
        writeFileSync(join(win, 'TreeLab.exe'), '');
        expect(labProgram(join(win, 'TreeLab.exe'))).toBe(join(win, 'TreeLab.exe'));
        expect(labProgram(win)).toBe(join(win, 'TreeLab.exe'));

        // a Mac player: the program's name is the one Info.plist gives
        const mac = join(dir, 'mac');
        const inside = join(mac, 'TreeLab.app', 'Contents');
        mkdirSync(join(inside, 'MacOS'), { recursive: true });
        writeFileSync(join(inside, 'Info.plist'), '<plist><dict><key>CFBundleExecutable</key>\n<string>Tree Lab</string></dict></plist>');
        expect(() => labProgram(join(mac, 'TreeLab.app'))).toThrow('holds no program');
        writeFileSync(join(inside, 'MacOS', 'Tree Lab'), '');
        expect(labProgram(join(mac, 'TreeLab.app'))).toBe(join(inside, 'MacOS', 'Tree Lab'));
        expect(labProgram(mac)).toBe(join(inside, 'MacOS', 'Tree Lab'));
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
