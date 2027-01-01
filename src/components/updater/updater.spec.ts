import $ from 'jquery';
import { Config } from '../config/config';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { Mock } from 'ts-mocks';
import { scheduleUpdateFallback, UpdateWindow } from './update-check';
import { Storage } from '../storage/storage';
import { StorageKey } from '../storage/storage.types';
import { Updater } from './updater';

describe('Updater', () => {
    let get: jasmine.Spy;
    let request: JQuery.Deferred<unknown>;
    let open: jasmine.Spy;
    let win: UpdateWindow;
    let track: jasmine.Spy;
    let translate: jasmine.Spy;
    let remove: jasmine.Spy;
    let setString: jasmine.Spy;

    function createUpdater(version: string): Updater {
        // The script callback and jQuery's transport can finish independently.
        get = jasmine.createSpy('get').and.callFake(() => {
            request = $.Deferred();
            return request;
        });

        // Keep update notices isolated from the test runner's document.
        open = jasmine.createSpy('open');
        remove = jasmine.createSpy('remove');
        setString = jasmine.createSpy('setString');
        track = jasmine.createSpy('track');
        translate = jasmine.createSpy('translate').and.callFake(id => `translation ${id}`);
        win = {
            $: { get },
            Character: { playerId: 37, name: 'player' },
            Game: { gameURL: 'https://en.the-west.net', locale: 'en_DK' },
            document: document.implementation.createHTMLDocument(),
            open,
            console: { error: jasmine.createSpy('error') },
        } as unknown as UpdateWindow;

        // Normal startup has a language service, while recovery uses bundled English.
        return new Updater(
            win,
            { ...new Config(), version },
            new Mock<Logger>({ log: () => undefined, error: () => undefined }).Object,
            new Mock<Language>({ getTranslation: translate }).Object,
            new Mock<Storage>({ has: () => true, getNumber: () => 1, remove, setString }).Object,
            new Mock<ErrorTracker>({ track }).Object,
        );
    }

    function respond(version: string, beta = '', reset = '1'): void {
        // The update service invokes the global callback rather than jQuery's success handler.
        win.TWCalc_updaterCallback!({ version, beta_version: beta, news: '', reset_language_pack: reset });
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
        expect(win.document.querySelector('a')).toBeNull();
        expect(open).not.toHaveBeenCalled();
    });

    it('installs the response handler before requesting an update and skips the fallback after normal startup', () => {
        // assemble
        const updater = createUpdater('2.11.7+ae726');
        get.and.callFake(() => {
            respond('2.11.8');
            return $.Deferred();
        });

        // act
        scheduleUpdateFallback(win);
        updater.init();
        jasmine.clock().tick(15000);

        // assert
        expect(get).toHaveBeenCalledTimes(1);
        expect(win.document.querySelector('a')?.textContent).toBe('translation 240');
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

        // act
        respond('99.0.0', '', '2');
        request.reject({ status: 200 }, 'parsererror');

        // assert
        const link = win.document.querySelector('a')!;
        const download = new URL(link.href);
        expect(download.origin + download.pathname).toBe('https://tw-calc.net/script/TW-Calc.user.js');
        expect(download.searchParams.get('t')).toMatch(/^\d+$/);
        expect(download.searchParams.get('utm_source')).toBe('userscript');
        expect(download.searchParams.get('utm_referrer')).toBe('updater');
        expect(link.target).toBe('_blank');
        expect(win.document.body.textContent).toContain('99.0.0');
        expect(open).not.toHaveBeenCalled();

        // act
        win.document.querySelector('button')?.click();

        // assert
        expect(win.document.querySelector('a')).toBeNull();

        // act
        updater.init();

        // assert
        expect(get).toHaveBeenCalledTimes(1);
        expect(remove).toHaveBeenCalledOnceWith(StorageKey.languagePackLastUpdate);
        expect(setString).toHaveBeenCalledOnceWith(StorageKey.languagePackReset, '2');
        expect(win.document.querySelector('a')).toBeNull();
    });

    it('uses the loaded language and expires the cache when startup joins a pending recovery check', () => {
        // assemble
        const updater = createUpdater('2.11.7');
        scheduleUpdateFallback(win);
        jasmine.clock().tick(5000);

        // act
        updater.init();
        respond('99.0.0', '', '2');
        request.reject({ status: 200 }, 'parsererror');

        // assert
        expect(get).toHaveBeenCalledTimes(1);
        expect(win.console.error).not.toHaveBeenCalled();
        expect(win.document.querySelectorAll('a').length).toBe(1);
        expect(win.document.querySelector('a')?.textContent).toBe('translation 240');
        expect(remove).toHaveBeenCalledOnceWith(StorageKey.languagePackLastUpdate);
        expect(setString).toHaveBeenCalledOnceWith(StorageKey.languagePackReset, '2');
    });

    it('retries a failed recovery check and offers a download even when startup never runs', () => {
        // assemble
        createUpdater('2.11.7');
        scheduleUpdateFallback(win);
        jasmine.clock().tick(5000);

        // act
        request.reject({ status: 503 }, 'error');

        // assert
        expect(get).toHaveBeenCalledTimes(2);

        // act
        respond('99.0.0');
        request.reject({ status: 200 }, 'parsererror');
        jasmine.clock().tick(15000);

        // assert
        expect(get).toHaveBeenCalledTimes(2);
        expect(win.document.querySelectorAll('a').length).toBe(1);
        expect(win.document.body.textContent).toContain('99.0.0');
    });

    it('lets late startup join a pending recovery retry without another request', () => {
        // assemble
        const updater = createUpdater('2.11.7');
        scheduleUpdateFallback(win);
        jasmine.clock().tick(5000);
        request.reject({ status: 503 }, 'error');

        // act
        updater.init();
        updater.init();

        // assert
        expect(get).toHaveBeenCalledTimes(2);

        // act
        respond('99.0.0', '', '2');

        // assert
        expect(win.document.querySelector('a')?.textContent).toBe('translation 240');
        expect(setString).toHaveBeenCalledOnceWith(StorageKey.languagePackReset, '2');
    });

    it('keeps the joined handler when a slow recovery check eventually fails', () => {
        // assemble
        const updater = createUpdater('2.11.7');
        scheduleUpdateFallback(win);
        jasmine.clock().tick(5000);

        // act
        updater.init();
        jasmine.clock().tick(60000);

        // assert
        expect(get).toHaveBeenCalledTimes(1);

        // act
        request.reject({ status: 503 }, 'error');
        respond('99.0.0', '', '2');

        // assert
        expect(get).toHaveBeenCalledTimes(2);
        expect(win.document.querySelectorAll('a').length).toBe(1);
        expect(win.document.querySelector('a')?.textContent).toBe('translation 240');
        expect(remove).toHaveBeenCalledOnceWith(StorageKey.languagePackLastUpdate);
    });

    it('stops after one failed retry even across repeated startup and recovery', () => {
        // assemble
        const updater = createUpdater('2.11.7');
        scheduleUpdateFallback(win);
        updater.init();

        // act
        request.reject({ status: 503 }, 'error');
        request.reject({ status: 503 }, 'error');
        updater.init();
        jasmine.clock().tick(15000);

        // assert
        expect(get).toHaveBeenCalledTimes(2);
        expect(win.document.querySelector('a')).toBeNull();
        expect(remove).not.toHaveBeenCalled();
    });

    it('keeps a translated download link available if the game button cannot open a tab', () => {
        // assemble
        const updater = createUpdater('2.11.7');
        const buttons = new Map<string, () => void>();
        class Dialog {
            addButton(label: string, click: () => void) {
                buttons.set(label, click);
                return this;
            }
            show() {}
        }
        Object.assign(win, { west: { gui: { Dialog } } });
        open.and.returnValue(null);

        // act
        updater.init();
        respond('2.11.8');

        // assert
        expect(win.document.querySelector('a')).toBeNull();
        expect(open).not.toHaveBeenCalled();

        // act
        buttons.get('translation 240')?.();

        // assert
        expect(open).toHaveBeenCalledTimes(1);
        expect(win.document.querySelector('a')?.textContent).toBe('translation 240');
    });

    it('does not offer a downgrade when the recovery check matches the beta version', () => {
        // assemble
        createUpdater('2.11.7');

        // act
        scheduleUpdateFallback(win);
        jasmine.clock().tick(10000);
        respond('2.0.0', get.calls.mostRecent().args[1].TWCalc);

        // assert
        expect(win.document.querySelector('a')).toBeNull();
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
        get.and.returnValue($.Deferred());

        // act
        jasmine.clock().tick(10000);
        respond('99.0.0');

        // assert
        expect(get).toHaveBeenCalledTimes(2);
        expect(win.document.querySelectorAll('a').length).toBe(1);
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
        expect(win.document.body.textContent).toContain('2.11.7');
        expect(win.document.body.textContent).toContain('2.11.8');
        expect(win.document.querySelectorAll('a').length).toBe(1);
        expect(open).not.toHaveBeenCalled();
    });
});
