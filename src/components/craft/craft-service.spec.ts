import { BagChange, TheWestWindow } from '../../@types/the-west';
import { CraftService } from './craft-service';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { Logger } from '../logger/logger';
import { Mock } from 'ts-mocks';

describe('CraftService', () => {
    const recipeId = 20000000;
    const yieldId = 700000;

    let Bag: { updateChanges: Function };
    let service: CraftService;
    let onChange: jasmine.Spy;
    let itemUsed: (itemId: number) => boolean | void;

    beforeEach(() => {
        Bag = { updateChanges: jasmine.createSpy('updateChanges') };
        service = new CraftService(
            {
                $: { get: () => undefined },
                Bag,
                ItemManager: { get: (id: number) => ({ type: id === recipeId ? 'recipe' : 'yield' }) },
                EventHandler: {
                    listen: (event: string, callback: typeof itemUsed) => {
                        expect(event).toBe('item_used');
                        itemUsed = callback;
                    },
                },
            } as unknown as TheWestWindow,
            new Mock<Logger>({ log: Mock.ANY_FUNC }).Object,
            new Mock<ErrorTracker>().Object,
        );
        onChange = jasmine.createSpy('onChange');
        service.init();
        service.onBagChange(onChange);
    });

    it('does not treat a recipe that was only put in the bag as learned', () => {
        Bag.updateChanges([{ item_id: recipeId, inv_id: 1, count: 1 } as unknown as BagChange], undefined);

        expect(onChange).toHaveBeenCalled();
        expect(service.isRecipeLearned(recipeId)).toBe(false);
    });

    it('learns a recipe when its item is used and refreshes the subscribers', () => {
        // the game removes a listener which returns true
        expect(itemUsed(recipeId)).not.toBe(true);

        expect(service.isRecipeLearned(recipeId)).toBe(true);
        expect(onChange).toHaveBeenCalledTimes(1);
    });

    it('ignores other used items', () => {
        itemUsed(yieldId);

        expect(service.isRecipeLearned(yieldId)).toBe(false);
        expect(onChange).not.toHaveBeenCalled();
    });
});
