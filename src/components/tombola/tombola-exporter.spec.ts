import $ from 'jquery';
import { Config } from '../config/config';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { Mock } from 'ts-mocks';
import { StorageKey } from '../storage/storage.types';
import { TheWestWindow, WheelofFortuneGambleXHRResponse, WofContext, WofData } from '../../@types/the-west';
import { TombolaExporter } from './tombola-exporter';
import { Storage as TWCalcStorage } from '../storage/storage';

type Response = Partial<WheelofFortuneGambleXHRResponse>;

const tombolaId = 60;

describe('TombolaExporter', () => {
    const website = 'https://tw-calc.net';

    let get: jasmine.Spy;
    let track: jasmine.Spy;
    let warn: jasmine.Spy;
    let getObject: jasmine.Spy;
    let setObject: jasmine.Spy;
    let wheelPrototype: { process: Function };

    function setup(event: string, response: Response, exportFailure?: string): void {
        const polls: Array<() => void> = [];

        // Exercise jQuery's actual success and failure callbacks without a network request.
        const request = $.Deferred();
        if (exportFailure) {
            request.reject(undefined, exportFailure, new Error(exportFailure));
        } else {
            request.resolve({ saved: true });
        }
        get = jasmine.createSpy('get').and.returnValue(request);
        track = jasmine.createSpy('track');
        warn = jasmine.createSpy('warn');
        getObject = jasmine.createSpy('getObject').and.returnValue({});
        setObject = jasmine.createSpy('setObject');

        // Let the real wheel patch intercept the game's response before the callback runs.
        wheelPrototype = {
            process(_action: string, _data: WofData, callback: Function, context: WofContext) {
                callback.call(context, response);
            },
        };

        const win = {
            $: { get } as unknown as TheWestWindow['$'],
            Game: { sesData: { [event]: {} } },
            west: { wof: { WheelofFortune: { prototype: wheelPrototype } } },
            // The patch needs the interval ID before its first poll can clear the timer.
            setInterval: ((fn: () => void) => {
                polls.push(fn);
                return 0;
            }) as unknown as Window['setInterval'],
            clearInterval: () => undefined,
        } as unknown as TheWestWindow;

        const exporter = new TombolaExporter(
            win,
            {} as WindowLocalStorage['localStorage'],
            new Mock<TWCalcStorage>({
                has: () => true,
                getObject,
                setObject,
            }).Object,
            new Mock<Logger>({ log: Mock.ANY_FUNC, warn, error: Mock.ANY_FUNC }).Object,
            new Mock<Config>({ website }).Object,
            new Mock<Language>().Object,
            new Mock<ErrorTracker>({ track, execute: <T>(fn: () => T) => fn() }).Object,
        );

        exporter.init();

        // Give each patch one chance to find its game window.
        polls.forEach(poll => poll());
    }

    function spin(action: string, data: Partial<WofData>): void {
        wheelPrototype.process.call(
            { id: tombolaId },
            action,
            data as WofData,
            () => undefined,
            {} as WofContext,
            undefined,
            () => undefined,
        );
    }

    function exportedSpin(): Record<string, unknown> {
        expect(get).toHaveBeenCalled();
        const [url, payload] = get.calls.mostRecent().args;
        expect(url).toBe(website + '/service/tombola-export');
        return payload;
    }

    it('exports level 0 for an un-enhanced octoberfest spin', () => {
        // assemble
        setup('Octoberfest', { construction_id: 0, itemId: 2354000, itemEnhance: 0, enhance: 25, failed: false });

        // act
        spin('main', { enhance: 0, payid: 2 });

        // assert
        expect(exportedSpin()).toEqual({ tombolaId, prize: 2354000, category: 0, level: 0 });
        expect(track).not.toHaveBeenCalled();
    });

    it('increments an imported string prize count as a number', () => {
        // assemble
        const prize = 2354000;
        setup('Octoberfest', { itemId: prize, itemEnhance: 25 });
        getObject.and.returnValue({
            [tombolaId]: { key: tombolaId, spins: { total: 2, free: 0 }, levels: { 1: { [prize]: '2' } } },
        });

        // act
        spin('main', { enhance: 25, payid: 2 });

        // assert
        expect(setObject).toHaveBeenCalledOnceWith(StorageKey.tombola, {
            [tombolaId]: jasmine.objectContaining({ levels: { 1: { [prize]: 3 } } }),
        });
    });

    it('keeps a prize locally without exporting a spin whose stake is unknown', () => {
        // assemble
        setup('Octoberfest', { construction_id: 0, itemId: 2354000, itemEnhance: 25 });

        // act
        spin('main', { payid: 2 });

        // assert
        expect(get).not.toHaveBeenCalled();
        expect(track).toHaveBeenCalledTimes(1);
        expect(setObject).toHaveBeenCalledOnceWith(StorageKey.tombola, {
            [tombolaId]: { key: tombolaId, spins: { total: 1, free: 1 }, levels: { 1: { 2354000: 1 } } },
        });
    });

    it('exports the level from the response for an octoberfest bribe', () => {
        // assemble
        setup('Octoberfest', { outcome: { itemId: 54931000, itemEnhance: 25 }, enhance: 25, failed: false });

        // act
        spin('bribe', { payid: 2 });

        // assert
        expect(exportedSpin()).toEqual({ tombolaId, prize: 54931000, category: 1, level: 25 });
        expect(track).not.toHaveBeenCalled();
    });

    it('ignores construction_id, which is not a tombola level', () => {
        // assemble
        setup('Independence', { construction_id: 3, itemId: 54931000, itemEnhance: 150, failed: false });

        // act
        spin('main', { enhance: 0, payid: 2 });

        // assert
        expect(exportedSpin()).toEqual({ tombolaId, prize: 54931000, category: 2, level: 0 });
    });

    it('prefers the request enhance over the one on the response', () => {
        // assemble
        setup('Easter', { enhance: 800, itemId: 54931000, itemEnhance: 25, failed: false });

        // act
        spin('main', { enhance: 25, payid: 2 });

        // assert
        expect(exportedSpin()).toEqual({ tombolaId, prize: 54931000, category: 1, level: 25 });
    });

    it('keeps quiet about the parsererror an accepted export answers with', () => {
        // assemble
        setup('Octoberfest', { outcome: { itemId: 54931000, itemEnhance: 25 }, enhance: 25 }, 'parsererror');

        // act
        spin('bribe', { payid: 2 });

        // assert
        expect(exportedSpin()).toEqual({ tombolaId, prize: 54931000, category: 1, level: 25 });
        expect(track).not.toHaveBeenCalled();
        expect(warn).not.toHaveBeenCalled();
    });

    it('warns about an export the server turned down', () => {
        // assemble
        setup('Octoberfest', { construction_id: 0, itemId: 2354000, itemEnhance: 0 }, 'error');

        // act
        spin('main', { enhance: 0, payid: 2 });

        // assert
        expect(warn).toHaveBeenCalled();
        expect(warn.calls.mostRecent().args).toContain('error');
        expect(track).not.toHaveBeenCalled();
    });

    it('migrates travelling fair stats, which have no spins stored', () => {
        // assemble
        setObject = jasmine.createSpy('setObject');
        const exporter = new TombolaExporter(
            { setInterval: () => 0, west: {} } as unknown as TheWestWindow,
            Object.create(
                { getItem: () => '[{"100":2}]' },
                {
                    TWCalc_Tombola_1: { value: '', enumerable: true },
                },
            ) as WindowLocalStorage['localStorage'],
            new Mock<TWCalcStorage>({ has: () => false, setObject }).Object,
            new Mock<Logger>({ log: Mock.ANY_FUNC }).Object,
            new Mock<Config>({ website }).Object,
            new Mock<Language>().Object,
            new Mock<ErrorTracker>().Object,
        );

        // act
        exporter.init();

        // assert
        expect(setObject.calls.mostRecent().args[1]).toEqual({
            1: { key: 1, spins: { total: 0, free: 0 }, levels: { 0: { 100: 2 } } },
        });
    });
});
