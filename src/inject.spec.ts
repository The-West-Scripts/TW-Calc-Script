import { inject, isAlreadyInjected, isGameReady } from './inject';

describe('inject', () => {
    let win: Partial<Window> & {
        $?: unknown;
        Game?: { loaded?: boolean; version: number | 'beta' | null };
        TW_Calc?: unknown;
    };
    let location: Location;
    let bootstrapper: jasmine.Spy;

    beforeEach(() => {
        jasmine.clock().install();
        bootstrapper = jasmine.createSpy('bootstrap').and.returnValue({});
        location = { href: 'https://en.the-west.net/game.php' } as Location;
        win = {};
    });

    afterEach(() => {
        jasmine.clock().uninstall();
    });

    it('requires jQuery even when the game configuration is loaded', () => {
        win.Game = { loaded: true, version: 2.266 };
        expect(isGameReady(win as Window)).toBe(false);
    });

    it('isAlreadyInjected reflects TW_Calc presence', () => {
        expect(isAlreadyInjected({} as Window)).toBe(false);
        expect(isAlreadyInjected({ TW_Calc: {} } as unknown as Window)).toBe(true);
    });

    it('waits for the game configuration before bootstrapping once', () => {
        win.$ = () => undefined;
        inject(bootstrapper, win as Window, location);
        jasmine.clock().tick(250);
        win.Game = { version: null };
        jasmine.clock().tick(1000);
        expect(bootstrapper).not.toHaveBeenCalled();

        win.Game = { loaded: true, version: 'beta' };
        jasmine.clock().tick(1000);
        expect(bootstrapper).toHaveBeenCalledTimes(1);
        expect(win.TW_Calc).toBeDefined();
    });

    it('does not bootstrap again when the script is already injected', () => {
        win.$ = () => undefined;
        win.Game = { loaded: true, version: 2.266 };
        win.TW_Calc = {}; // a previous injection already set this

        inject(bootstrapper, win as Window, location);
        jasmine.clock().tick(1000);

        expect(bootstrapper).not.toHaveBeenCalled();
    });
});
