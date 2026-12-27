import { DuelBar } from './duel-bar';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { Mock } from 'ts-mocks';
import { Settings } from '../settings/settings';
import { TheWestWindow } from '../../@types/the-west';
import { WestCalc } from '../west-calc/west-calc';

describe('DuelBar', () => {
    // the request is never answered, as if it had failed
    it('reloads players after a move along a single axis, even when the last request failed', () => {
        const post = jasmine.createSpy('post');
        const position = { x: 10, y: 20 };
        const duelBar = new DuelBar(
            { $: { post }, Character: { position }, Player: { h: 'h' } } as unknown as TheWestWindow,
            new Mock<Settings>().Object,
            new Mock<Language>().Object,
            {} as WestCalc,
            new Mock<Logger>({ log: Mock.ANY_FUNC }).Object,
            new Mock<ErrorTracker>({ catchErrors: fn => fn }).Object,
        );

        duelBar['update']();
        duelBar['update']();
        expect(post).toHaveBeenCalledTimes(1);

        position.x = 11;
        duelBar['update']();
        expect(post).toHaveBeenCalledTimes(2);
    });
});
