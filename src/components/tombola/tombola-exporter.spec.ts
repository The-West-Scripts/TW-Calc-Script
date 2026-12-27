import { Config } from '../config/config';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { Mock } from 'ts-mocks';
import { TheWestWindow, WheelofFortuneGambleXHRResponse, WofContext, WofData } from '../../@types/the-west';
import { TombolaExporter } from './tombola-exporter';
import { Storage as TWCalcStorage } from '../storage/storage';

type Response = Partial<WheelofFortuneGambleXHRResponse>;

const tombolaId = 60;

/** Minimal stand-in for the jqXHR that `$.get` returns, resolved or rejected with `failStatus`. */
function fakeJqXHR(failStatus?: string): unknown {
    const xhr = {
        done(cb: (resp: unknown) => void) {
            if (!failStatus) {
                cb({ saved: true });
            }
            return xhr;
        },
        fail(cb: (jqXHR: unknown, textStatus: string, error: unknown) => void) {
            if (failStatus) {
                cb(undefined, failStatus, new Error(failStatus));
            }
            return xhr;
        },
    };
    return xhr;
}

describe('TombolaExporter', () => {
    const website = 'https://tw-calc.net';

    let get: jasmine.Spy;
    let track: jasmine.Spy;
    let warn: jasmine.Spy;
    let wheelPrototype: { process: Function };

    /**
     * Wires the exporter up to a stand-in for the game's wheel of fortune. The stubbed
     * `process` hands `response` straight to its callback, which is the seam the exporter
     * patches itself into, so a call to `spin()` drives the real export path end to end.
     */
    function setup(event: string, response: Response, exportFailure?: string): void {
        const polls: Array<() => void> = [];

        get = jasmine.createSpy('get').and.callFake(() => fakeJqXHR(exportFailure));
        track = jasmine.createSpy('track');
        warn = jasmine.createSpy('warn');

        wheelPrototype = {
            process(_action: string, _data: WofData, callback: Function, context: WofContext) {
                callback.call(context, response);
            },
        };

        const win = {
            $: { get } as unknown as TheWestWindow['$'],
            Game: { sesData: { [event]: {} } },
            west: { wof: { WheelofFortune: { prototype: wheelPrototype } } },
            // collect the polls rather than running them inline: wofPatch clears the interval
            // from inside the callback, which is only initialised once setInterval has returned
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
                getObject: <T>() => ({} as T),
                setObject: Mock.ANY_FUNC,
            }).Object,
            new Mock<Logger>({ log: Mock.ANY_FUNC, warn, error: Mock.ANY_FUNC }).Object,
            new Mock<Config>({ website }).Object,
            new Mock<Language>().Object,
            new Mock<ErrorTracker>({ track, execute: <T>(fn: () => T) => fn() }).Object,
        );

        exporter.init();
        // first poll: applies the wheel of fortune patch. The dotd patch is skipped because this
        // window has no WofDotdCardgameWindow.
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
        // construction_id is 0 on every octoberfest spin, and 0 is also a real level here
        setup('Octoberfest', { construction_id: 0, itemId: 2354000, itemEnhance: 0, failed: false });

        spin('main', { enhance: 0, payid: 2 });

        expect(exportedSpin()).toEqual({ tombolaId, prize: 2354000, category: 0, level: 0 });
        expect(track).not.toHaveBeenCalled();
    });

    it('exports the level from the response for an octoberfest bribe', () => {
        // a bribe/upgrade carries no `enhance` in the request and reports it on the response
        setup('Octoberfest', { outcome: { itemId: 54931000, itemEnhance: 25 }, enhance: 25, failed: false });

        spin('bribe', { payid: 2 });

        expect(exportedSpin()).toEqual({ tombolaId, prize: 54931000, category: 1, level: 25 });
        expect(track).not.toHaveBeenCalled();
    });

    it('ignores construction_id, which is not a tombola level', () => {
        setup('Independence', { construction_id: 3, itemId: 54931000, itemEnhance: 150, failed: false });

        spin('main', { enhance: 0, payid: 2 });

        expect(exportedSpin()).toEqual({ tombolaId, prize: 54931000, category: 2, level: 0 });
    });

    it('prefers the request enhance over the one on the response', () => {
        // the stake the spin was played at is the request's, so the response only stands in when
        // the request carries none - as on a bribe
        setup('Easter', { enhance: 800, itemId: 54931000, itemEnhance: 25, failed: false });

        spin('main', { enhance: 25, payid: 2 });

        expect(exportedSpin()).toEqual({ tombolaId, prize: 54931000, category: 1, level: 25 });
    });

    it('keeps quiet about the parsererror an accepted export answers with', () => {
        // the service replies with a script of its own instead of calling the jsonp callback jQuery
        // generated, so every exported spin - this one included - is a parsererror to jQuery
        setup('Octoberfest', { outcome: { itemId: 54931000, itemEnhance: 25 }, enhance: 25 }, 'parsererror');

        spin('bribe', { payid: 2 });

        expect(exportedSpin()).toEqual({ tombolaId, prize: 54931000, category: 1, level: 25 });
        expect(track).not.toHaveBeenCalled();
        expect(warn).not.toHaveBeenCalled();
    });

    it('warns about an export the server turned down', () => {
        // a rejected export is an HTTP error, which the script transport reports as `error`
        setup('Octoberfest', { construction_id: 0, itemId: 2354000, itemEnhance: 0 }, 'error');

        spin('main', { enhance: 0, payid: 2 });

        expect(warn).toHaveBeenCalled();
        expect(warn.calls.mostRecent().args).toContain('error');
        expect(track).not.toHaveBeenCalled();
    });

    it('migrates travelling fair stats, which have no spins stored', () => {
        const setObject = jasmine.createSpy('setObject');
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

        exporter.init();

        expect(setObject.calls.mostRecent().args[1]).toEqual({
            1: { key: 1, spins: { total: 0, free: 0 }, levels: { 0: { 100: 2 } } },
        });
    });
});
