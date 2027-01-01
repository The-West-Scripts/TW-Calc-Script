import { Config } from '../config/config';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { Mock } from 'ts-mocks';
import { scheduleUpdateFallback, UpdateWindow } from './update-check';
import { Storage } from '../storage/storage';
import { Updater } from './updater';

describe('Updater', () => {
    let get: jasmine.Spy;
    let confirmSpy: jasmine.Spy;
    let open: jasmine.Spy;
    let win: UpdateWindow;
    let track: jasmine.Spy;
    let translate: jasmine.Spy;

    function createUpdater(version: string): Updater {
        // Keep network requests and confirmation dialogs inside this game's window.
        get = jasmine.createSpy('get');
        confirmSpy = jasmine.createSpy('confirm').and.returnValue(false);
        open = jasmine.createSpy('open');
        track = jasmine.createSpy('track');
        translate = jasmine.createSpy('translate').and.callFake(id => `translation ${id}`);
        win = {
            $: { get },
            Character: { playerId: 37, name: 'player' },
            Game: { gameURL: 'https://en.the-west.net', locale: 'en_DK' },
            confirm: confirmSpy,
            open,
            console: { error: jasmine.createSpy('error') },
        } as unknown as UpdateWindow;

        // Normal startup has a language service, while recovery uses bundled English.
        return new Updater(
            win,
            { ...new Config(), version },
            new Mock<Logger>({ log: () => undefined, error: () => undefined }).Object,
            new Mock<Language>({ getTranslation: translate }).Object,
            new Mock<Storage>({ has: () => true, getNumber: () => 1 }).Object,
            new Mock<ErrorTracker>({ track }).Object,
        );
    }

    function respond(version: string, beta = ''): void {
        // The update service invokes the global callback rather than jQuery's success handler.
        win.TWCalc_updaterCallback!({ version, beta_version: beta, news: '', reset_language_pack: '1' });
    }

    beforeEach(() => jasmine.clock().install());
    afterEach(() => jasmine.clock().uninstall());

    it('should ignore the commit sha of a dev build', () => {
        // assemble
        const updater = createUpdater('2.11.7+ae726');

        // act
        updater.init();
        respond('2.11.7');

        // assert
        expect(get.calls.mostRecent().args[1].TWCalc).toBe('2.11.7');
        expect(confirmSpy).not.toHaveBeenCalled();
    });

    it('installs the response handler before requesting an update and skips the fallback after normal startup', () => {
        // assemble
        const updater = createUpdater('2.11.7+ae726');
        get.and.callFake(() => respond('2.11.8'));

        // act
        scheduleUpdateFallback(win);
        updater.init();
        jasmine.clock().tick(15000);

        // assert
        expect(get).toHaveBeenCalledTimes(1);
        expect(confirmSpy).toHaveBeenCalledOnceWith(jasmine.stringMatching(/translation 77/));
        expect(open).not.toHaveBeenCalled();
    });

    it('offers a download without the initializer, menu, translations, or game dialogs', () => {
        // assemble
        const updater = createUpdater('2.11.7');
        win.Character.playerId = 0;

        // act
        scheduleUpdateFallback(win);
        scheduleUpdateFallback(win);
        jasmine.clock().tick(10000);

        // assert
        expect(get).not.toHaveBeenCalled();

        // assemble
        win.Character.playerId = 37;

        // act
        jasmine.clock().tick(10000);

        // assert
        expect(get).toHaveBeenCalledTimes(1);
        expect(get.calls.mostRecent().args[1].id).toBe(37);

        // assemble
        confirmSpy.and.returnValue(true);

        // act
        respond('99.0.0');

        // assert
        expect(confirmSpy).toHaveBeenCalledOnceWith(jasmine.stringMatching(/99\.0\.0/));
        expect(open).toHaveBeenCalledOnceWith(
            jasmine.stringMatching(/^https:\/\/tw-calc\.net\/script\/TW-Calc\.user\.js\?t=\d+$/),
        );

        // act
        updater.init();

        // assert
        expect(get).toHaveBeenCalledTimes(1);
    });

    it('does not offer a downgrade when the recovery check matches the beta version', () => {
        // assemble
        createUpdater('2.11.7');

        // act
        scheduleUpdateFallback(win);
        jasmine.clock().tick(10000);
        respond('2.0.0', get.calls.mostRecent().args[1].TWCalc);

        // assert
        expect(confirmSpy).not.toHaveBeenCalled();
        expect(open).not.toHaveBeenCalled();
    });

    it('lets the fallback retry if the normal request failed to start', () => {
        // assemble
        const updater = createUpdater('2.11.7');
        const error = new Error('request failed');
        get.and.throwError(error);

        // act
        scheduleUpdateFallback(win);
        updater.init();

        // assert
        expect(track).toHaveBeenCalledOnceWith(error, 'Updater.init');

        // assemble
        get.and.stub();

        // act
        jasmine.clock().tick(10000);
        respond('99.0.0');

        // assert
        expect(get).toHaveBeenCalledTimes(2);
        expect(confirmSpy).toHaveBeenCalledTimes(1);
    });

    it('still offers the update if the normal prompt fails while reading translations', () => {
        // assemble
        const updater = createUpdater('2.11.7');
        translate.and.throwError('broken language pack');

        // act
        updater.init();
        respond('2.11.8');

        // assert
        expect(win.console.error).toHaveBeenCalled();
        expect(confirmSpy).toHaveBeenCalledOnceWith(jasmine.stringMatching(/2\.11\.7.*\n.*2\.11\.8/));
        expect(open).not.toHaveBeenCalled();
    });
});
