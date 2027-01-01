import { inject, isAlreadyInjected, isGameReady } from './inject';

describe('inject', () => {
    let win: Partial<Window> & {
        document: Document;
        $?: unknown;
        Game?: { loaded?: boolean; version: number | 'beta' | null };
        Character?: { playerId: number };
        TW_Calc?: unknown;
    };
    let location: Location;
    let bootstrapper: jasmine.Spy;

    beforeEach(() => {
        jasmine.clock().install();
        bootstrapper = jasmine.createSpy('bootstrap').and.returnValue({});
        location = { href: 'https://en.the-west.net/game.php' } as Location;
        win = {
            document: document.implementation.createHTMLDocument(),
            $: () => undefined,
            Game: { loaded: true, version: 2.266 },
            Character: { playerId: 37 },
        };
        win.document.body.innerHTML = '<div id="ui_menubar"></div>';
    });

    afterEach(() => {
        jasmine.clock().uninstall();
    });

    it('requires jQuery even when the game configuration is loaded', () => {
        delete win.$;
        expect(isGameReady(win as Window)).toBe(false);
    });

    it('isAlreadyInjected reflects TW_Calc presence', () => {
        expect(isAlreadyInjected({} as Window)).toBe(false);
        expect(isAlreadyInjected({ TW_Calc: {} } as unknown as Window)).toBe(true);
    });

    it('waits for the game configuration before bootstrapping once', () => {
        delete win.Game;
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

    it('waits for a positive player ID even after the game configuration loads', () => {
        delete win.Character;
        inject(bootstrapper, win as Window, location);
        jasmine.clock().tick(250);
        win.Character = { playerId: 0 };
        jasmine.clock().tick(1000);
        expect(bootstrapper).not.toHaveBeenCalled();

        win.Character.playerId = 37;
        jasmine.clock().tick(1000);
        expect(bootstrapper).toHaveBeenCalledTimes(1);
    });

    it('waits for the game menu and bootstraps only once across duplicate injections', () => {
        win.document.body.replaceChildren();
        inject(bootstrapper, win as Window, location);
        inject(bootstrapper, win as Window, location);
        jasmine.clock().tick(1000);
        expect(bootstrapper).not.toHaveBeenCalled();

        win.document.body.innerHTML = '<div id="ui_menubar"></div>';
        jasmine.clock().tick(1000);
        expect(bootstrapper).toHaveBeenCalledTimes(1);
    });

    it('does not bootstrap again when the script is already injected', () => {
        win.TW_Calc = {}; // a previous injection already set this

        inject(bootstrapper, win as Window, location);
        jasmine.clock().tick(1000);

        expect(bootstrapper).not.toHaveBeenCalled();
    });
});
