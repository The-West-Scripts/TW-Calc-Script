import { Config } from '../config/config';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { Mock } from 'ts-mocks';
import { Storage } from '../storage/storage';
import { TheWestWindow } from '../../@types/the-west';
import { Updater } from './updater';

describe('Updater', () => {
    let get: jasmine.Spy;
    let confirmSpy: jasmine.Spy;

    function createUpdater(version: string): Updater {
        get = jasmine.createSpy('get');
        confirmSpy = spyOn(window, 'confirm').and.returnValue(false);
        return new Updater(
            { $: { get }, Character: {}, Game: {}, west: { gui: {} } } as unknown as TheWestWindow,
            { version, website: '' } as unknown as Config,
            new Mock<Logger>({ log: () => undefined, error: () => undefined }).Object,
            new Mock<Language>({ getTranslation: () => '' }).Object,
            new Mock<Storage>({ has: () => true, getNumber: () => 1 }).Object,
            new Mock<ErrorTracker>({ execute: (fn: () => any) => fn() }).Object,
        );
    }

    function respond(updater: Updater, version: string): void {
        updater.callback({ version, beta_version: '', news: '', reset_language_pack: '1' });
    }

    it('should ignore the commit sha of a dev build', () => {
        const updater = createUpdater('2.11.7+ae726');

        updater.init();
        respond(updater, '2.11.7');

        expect(get.calls.mostRecent().args[1].TWCalc).toBe('2.11.7');
        expect(confirmSpy).not.toHaveBeenCalled();
    });

    it('should offer an update to an outdated dev build', () => {
        respond(createUpdater('2.11.7+ae726'), '2.11.8');

        expect(confirmSpy).toHaveBeenCalledTimes(1);
    });
});
