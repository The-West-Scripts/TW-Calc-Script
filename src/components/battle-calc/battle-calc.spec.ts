import $ from 'jquery';
import { BattleCalc } from './battle-calc';
import { BattleCalcWindow, BattleCoreCalc } from './battle-calc.types';
import { Config } from '../config/config';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { Logger } from '../logger/logger';
import { Mock } from 'ts-mocks';

describe('BattleCalc', () => {
    const website = 'https://tw-calc.net';
    const coreScriptUrl = website + '/js/battle-calculator-core.js';

    let battleCalc: BattleCalc;
    let loggerMock: Mock<Logger>;
    let getScript: jasmine.Spy;
    let setTimeoutSpy: jasmine.Spy;
    let win: BattleCalcWindow;

    beforeEach(() => {
        getScript = jasmine.createSpy('getScript');
        // Run retries synchronously so the test can observe the whole sequence.
        setTimeoutSpy = jasmine.createSpy('setTimeout').and.callFake((cb: () => void) => {
            cb();
            return 0;
        });
        loggerMock = new Mock<Logger>({ error: Mock.ANY_FUNC });

        win = new Mock<BattleCalcWindow>({
            $: new Mock<JQueryStatic>({ getScript }).Object,
            setTimeout: setTimeoutSpy,
        }).Object;

        battleCalc = new BattleCalc(
            win,
            new Mock<Config>({ website }).Object,
            loggerMock.Object,
            new Mock<ErrorTracker>({ track: Mock.ANY_FUNC }).Object,
        );
    });

    it('loads the battle calc core script on init', () => {
        // assemble
        getScript.and.returnValue($.Deferred().resolve());

        // act
        battleCalc.init();

        // assert
        expect(getScript).toHaveBeenCalledOnceWith(coreScriptUrl);
    });

    it('stops after three attempts and logs each failure', () => {
        // assemble
        getScript.and.callFake(() => $.Deferred().reject());

        // act
        battleCalc.init();

        // assert
        expect(getScript).toHaveBeenCalledTimes(3);
        expect(loggerMock.Object.error).toHaveBeenCalledTimes(3);
        // Only the gaps between attempts need a timer.
        expect(setTimeoutSpy).toHaveBeenCalledTimes(2);
    });

    it('does not start a second load while one is already in progress', () => {
        // assemble
        getScript.and.returnValue($.Deferred());

        // act
        battleCalc.load();
        battleCalc.load();

        // assert
        expect(getScript).toHaveBeenCalledTimes(1);
    });

    it('does not load when the core is already available', () => {
        // assemble
        win.BattleCalc = new Mock<BattleCoreCalc>().Object;

        // act
        battleCalc.load();

        // assert
        expect(getScript).not.toHaveBeenCalled();
    });

    it('getInstance throws when the core is not loaded', () => {
        // assemble
        // The battleCalc fixture starts without a core on the game window.

        // act
        const getInstance = () => battleCalc.getInstance();

        // assert
        expect(getInstance).toThrowError('Battle calc core is not loaded yet!');
    });

    it('getInstance returns the core once available', () => {
        // assemble
        const core = new Mock<BattleCoreCalc>().Object;
        win.BattleCalc = core;

        // act
        const instance = battleCalc.getInstance();

        // assert
        expect(battleCalc.isAvailable()).toBeTrue();
        expect(instance).toBe(core);
    });
});
