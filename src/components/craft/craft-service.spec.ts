import { Bag, CraftingWindowXHRResponse, TheWestWindow } from '../../@types/the-west';
import { CraftService } from './craft-service';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { Logger } from '../logger/logger';
import { Mock } from 'ts-mocks';

describe('CraftService', () => {
    const recipeId = 20000000;
    const yieldId = 700000;

    let bag: Pick<Bag, 'updateChanges'>;
    let service: CraftService;
    let onChange: jasmine.Spy;
    let itemUsed: (itemId: number) => boolean | void;
    let loadRecipes: (response: CraftingWindowXHRResponse) => void;

    beforeEach(() => {
        bag = { updateChanges: jasmine.createSpy('updateChanges') };
        service = new CraftService(
            {
                $: {
                    get: (_url: string, _data: object, callback: typeof loadRecipes) => {
                        loadRecipes = callback;
                    },
                },
                Bag: bag,
                Character: { setProfessionSkill: Mock.ANY_FUNC },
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

    it('distinguishes a learned recipe without a cooldown from one still on cooldown', () => {
        // assemble
        const otherRecipeId = 20001000;
        const recipes = [
            { item_id: recipeId, last_craft: null },
            { item_id: otherRecipeId, last_craft: 120 },
        ];

        // act
        loadRecipes({ error: false, recipes_content: recipes, profession_skill: 10, profession_maxskill: 20 });

        // assert
        expect(service.isRecipeLearned(recipeId)).toBeTrue();
        expect(service.getLastCraft(recipeId)).toBeNull();
        expect(service.isRecipeLearned(otherRecipeId)).toBeTrue();
        expect(service.getLastCraft(otherRecipeId)).toBe(120);
    });

    it('does not treat a recipe that was only put in the bag as learned', () => {
        // assemble
        const changes = [{ item_id: recipeId, inv_id: 1, count: 1 }];

        // act
        bag.updateChanges(changes);

        // assert
        expect(onChange).toHaveBeenCalledOnceWith(changes);
        expect(service.isRecipeLearned(recipeId)).toBeFalse();
    });

    it('learns a recipe when its item is used and refreshes the subscribers', () => {
        // assemble
        // The service fixture captures the game's item_used listener.

        // act
        const removeListener = itemUsed(recipeId);

        // assert
        expect(removeListener).not.toBe(true);
        expect(service.isRecipeLearned(recipeId)).toBeTrue();
        expect(onChange).toHaveBeenCalledTimes(1);
    });

    it('ignores other used items', () => {
        // assemble
        // The service fixture treats yieldId as a product, not a recipe.

        // act
        itemUsed(yieldId);

        // assert
        expect(service.isRecipeLearned(yieldId)).toBeFalse();
        expect(onChange).not.toHaveBeenCalled();
    });
});
