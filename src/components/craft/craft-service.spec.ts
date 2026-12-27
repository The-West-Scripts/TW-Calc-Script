import { BagChange, TheWestWindow } from '../../@types/the-west';
import { CraftService } from './craft-service';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { Logger } from '../logger/logger';
import { Mock } from 'ts-mocks';

describe('CraftService', () => {
    it('does not treat a recipe that was only put in the bag as learned', () => {
        const recipeId = 20000000;
        const Bag = { updateChanges: jasmine.createSpy('updateChanges') };
        const service = new CraftService(
            {
                $: { get: () => undefined },
                Bag,
                ItemManager: { get: () => ({ type: 'recipe' }) },
            } as unknown as TheWestWindow,
            new Mock<Logger>().Object,
            new Mock<ErrorTracker>().Object,
        );
        const onChange = jasmine.createSpy('onChange');
        service.init();
        service.onBagChange(onChange);

        Bag.updateChanges([{ item_id: recipeId, inv_id: 1, count: 1 } as unknown as BagChange], undefined);

        expect(onChange).toHaveBeenCalled();
        expect(service.isRecipeLearned(recipeId)).toBe(false);
    });
});
