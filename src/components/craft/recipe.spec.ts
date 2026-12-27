import { Recipe } from './recipe';

describe('Recipe', () => {
    function getAmount(previous: { enabled: boolean; amount: number } | undefined, isCraftable: boolean, max: number) {
        const Plusminusfield = jasmine
            .createSpy('Plusminusfield')
            .and.returnValue({ setEnabled: () => undefined, divMain: { on: () => undefined } });
        // skip the constructor, it only builds the DOM
        const recipe = Object.assign(Object.create(Recipe.prototype), {
            window: { west: { gui: { Plusminusfield } } },
            plusMinusField: previous && { enabled: previous.enabled, getValue: () => previous.amount },
        });
        recipe.getPlusMinusField(isCraftable, max);
        return Plusminusfield.calls.mostRecent().args[1];
    }

    it('keeps the amount set by the user when the inventory changes', () => {
        expect(getAmount({ enabled: true, amount: 5 }, true, 8)).toBe(5);
    });

    it('keeps the amount within what can be crafted', () => {
        expect(getAmount({ enabled: true, amount: 5 }, true, 3)).toBe(3);
        expect(getAmount({ enabled: true, amount: 0 }, true, 3)).toBe(1);
        expect(getAmount({ enabled: true, amount: 5 }, false, 0)).toBe(0);
    });

    it('starts at 1 when the recipe was not craftable before', () => {
        expect(getAmount(undefined, true, 8)).toBe(1);
        expect(getAmount({ enabled: false, amount: 5 }, true, 8)).toBe(1);
    });
});
