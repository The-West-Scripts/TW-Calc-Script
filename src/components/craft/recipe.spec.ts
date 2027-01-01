import { Recipe } from './recipe';

describe('Recipe', () => {
    function getAmount(previous: { enabled: boolean; amount: number } | undefined, isCraftable: boolean, max: number) {
        const Plusminusfield = jasmine
            .createSpy('Plusminusfield')
            .and.returnValue({ setEnabled: () => undefined, divMain: { on: () => undefined } });
        // Isolate the quantity control from the rest of the game's recipe widgets.
        const recipe = Object.assign(Object.create(Recipe.prototype), {
            window: { west: { gui: { Plusminusfield } } },
            plusMinusField: previous && { enabled: previous.enabled, getValue: () => previous.amount },
        });
        recipe.getPlusMinusField(isCraftable, max);
        return Plusminusfield.calls.mostRecent().args[1];
    }

    it('keeps the amount set by the user when the inventory changes', () => {
        // assemble
        const previous = { enabled: true, amount: 5 };

        // act
        const amount = getAmount(previous, true, 8);

        // assert
        expect(amount).toBe(5);
    });

    it('keeps the amount within what can be crafted', () => {
        // assemble
        const previous = { enabled: true, amount: 5 };
        const empty = { enabled: true, amount: 0 };

        // act
        const aboveMaximum = getAmount(previous, true, 3);
        const belowMinimum = getAmount(empty, true, 3);
        const unavailable = getAmount(previous, false, 0);

        // assert
        expect(aboveMaximum).toBe(3);
        expect(belowMinimum).toBe(1);
        expect(unavailable).toBe(0);
    });

    it('starts at 1 when the recipe was not craftable before', () => {
        // assemble
        const disabled = { enabled: false, amount: 5 };

        // act
        const initial = getAmount(undefined, true, 8);
        const reenabled = getAmount(disabled, true, 8);

        // assert
        expect(initial).toBe(1);
        expect(reenabled).toBe(1);
    });
});
