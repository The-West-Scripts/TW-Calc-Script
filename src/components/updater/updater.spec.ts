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
        win.TWCalc_updaterCallback!({ version, beta_version: beta, news: '', reset_language_pack: '1' });
    }

    beforeEach(() => jasmine.clock().install());
    afterEach(() => jasmine.clock().uninstall());

    it('should ignore the commit sha of a dev build', () => {
        const updater = createUpdater('2.11.7+ae726');

        updater.init();
        respond('2.11.7');

        expect(get.calls.mostRecent().args[1].TWCalc).toBe('2.11.7');
        expect(confirmSpy).not.toHaveBeenCalled();
    });

    it('installs the response handler before requesting an update and skips the fallback after normal startup', () => {
        const updater = createUpdater('2.11.7+ae726');
        scheduleUpdateFallback(win);
        get.and.callFake(() => respond('2.11.8'));
        updater.init();
        jasmine.clock().tick(15000);

        expect(get).toHaveBeenCalledTimes(1);
        expect(confirmSpy).toHaveBeenCalledOnceWith(jasmine.stringMatching(/translation 77/));
        expect(open).not.toHaveBeenCalled();
    });

    it('offers a download without the initializer, menu, translations, or game dialogs', () => {
        const updater = createUpdater('2.11.7');
        win.Character.playerId = 0;
        scheduleUpdateFallback(win);
        scheduleUpdateFallback(win);
        jasmine.clock().tick(10000);
        expect(get).not.toHaveBeenCalled();

        win.Character.playerId = 37;
        jasmine.clock().tick(10000);
        expect(get).toHaveBeenCalledTimes(1);
        expect(get.calls.mostRecent().args[1].id).toBe(37);
        confirmSpy.and.returnValue(true);
        respond('99.0.0');
        expect(confirmSpy).toHaveBeenCalledOnceWith(jasmine.stringMatching(/99\.0\.0/));
        expect(open).toHaveBeenCalledOnceWith(
            jasmine.stringMatching(/^https:\/\/tw-calc\.net\/script\/TW-Calc\.user\.js\?t=\d+$/),
        );

        updater.init();
        expect(get).toHaveBeenCalledTimes(1);
    });

    it('does not offer a downgrade when the recovery check matches the beta version', () => {
        createUpdater('2.11.7');
        scheduleUpdateFallback(win);
        jasmine.clock().tick(10000);
        respond('2.0.0', get.calls.mostRecent().args[1].TWCalc);
        expect(confirmSpy).not.toHaveBeenCalled();
        expect(open).not.toHaveBeenCalled();
    });

    it('lets the fallback retry if the normal request failed to start', () => {
        const updater = createUpdater('2.11.7');
        scheduleUpdateFallback(win);
        const error = new Error('request failed');
        get.and.throwError(error);
        updater.init();
        expect(track).toHaveBeenCalledOnceWith(error, 'Updater.init');

        get.and.stub();
        jasmine.clock().tick(10000);
        expect(get).toHaveBeenCalledTimes(2);
        respond('99.0.0');
        expect(confirmSpy).toHaveBeenCalledTimes(1);
    });

    it('still offers the update if the normal prompt fails while reading translations', () => {
        const updater = createUpdater('2.11.7');
        translate.and.throwError('broken language pack');
        updater.init();
        respond('2.11.8');

        expect(win.console.error).toHaveBeenCalled();
        expect(confirmSpy).toHaveBeenCalledOnceWith(jasmine.stringMatching(/2\.11\.7.*\n.*2\.11\.8/));
        expect(open).not.toHaveBeenCalled();
    });
});
