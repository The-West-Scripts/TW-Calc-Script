import { getMaxDuelLevelFunction } from './duel-calc-view';
import { tw2gui } from '../../@types/the-west';

describe('DuelCalcView', () => {
    it('does not let float errors shift the duel level range', () => {
        const max = jasmine.createSpy('max');
        const min = jasmine.createSpy('min');

        getMaxDuelLevelFunction(
            { getValue: () => '21' } as tw2gui.Textfield,
            { html: max } as unknown as JQuery,
            { html: min } as unknown as JQuery,
        )();

        expect(min).toHaveBeenCalledWith('15');
        expect(max).toHaveBeenCalledWith('29');
    });
});
