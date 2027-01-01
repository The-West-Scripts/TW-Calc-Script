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
        // Isolate the game DOM and control when each readiness poll runs.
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
        // assemble
        delete win.$;

        // act
        const ready = isGameReady(win as Window);

        // assert
        expect(ready).toBe(false);
    });

    it('isAlreadyInjected reflects TW_Calc presence', () => {
        // assemble
        const game = win as Window;

        // act
        const beforeInjection = isAlreadyInjected(game);
        inject(bootstrapper, game, location);
        jasmine.clock().tick(250);
        const afterInjection = isAlreadyInjected(game);

        // assert
        expect(beforeInjection).toBe(false);
        expect(afterInjection).toBe(true);
    });

    it('waits for the game configuration before bootstrapping once', () => {
        // assemble
        delete win.Game;

        // act
        inject(bootstrapper, win as Window, location);
        jasmine.clock().tick(250);

        // assert
        expect(bootstrapper).not.toHaveBeenCalled();

        // assemble
        win.Game = { version: null };

        // act
        jasmine.clock().tick(1000);

        // assert
        expect(bootstrapper).not.toHaveBeenCalled();

        // assemble
        win.Game = { loaded: true, version: 'beta' };

        // act
        jasmine.clock().tick(1000);

        // assert
        expect(bootstrapper).toHaveBeenCalledTimes(1);
        expect(win.TW_Calc).toBeDefined();
    });

    it('waits for a positive player ID even after the game configuration loads', () => {
        // assemble
        delete win.Character;

        // act
        inject(bootstrapper, win as Window, location);
        jasmine.clock().tick(250);

        // assert
        expect(bootstrapper).not.toHaveBeenCalled();

        // assemble
        win.Character = { playerId: 0 };

        // act
        jasmine.clock().tick(1000);

        // assert
        expect(bootstrapper).not.toHaveBeenCalled();

        // assemble
        win.Character.playerId = 37;

        // act
        jasmine.clock().tick(1000);

        // assert
        expect(bootstrapper).toHaveBeenCalledTimes(1);
    });

    it('waits for the game menu and bootstraps only once across duplicate injections', () => {
        // assemble
        win.document.body.replaceChildren();

        // act
        inject(bootstrapper, win as Window, location);
        inject(bootstrapper, win as Window, location);
        jasmine.clock().tick(1000);

        // assert
        expect(bootstrapper).not.toHaveBeenCalled();

        // assemble
        win.document.body.innerHTML = '<div id="ui_menubar"></div>';

        // act
        jasmine.clock().tick(1000);

        // assert
        expect(bootstrapper).toHaveBeenCalledTimes(1);
    });

    it('does not bootstrap again when the script is already injected', () => {
        // assemble
        win.TW_Calc = {};

        // act
        inject(bootstrapper, win as Window, location);
        jasmine.clock().tick(1000);

        // assert
        expect(bootstrapper).not.toHaveBeenCalled();
    });
});
