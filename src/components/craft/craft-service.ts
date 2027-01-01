import { BagChange, CraftingWindowXHRResponse, TheWestWindow, XHRErrorResponse } from '../../@types/the-west';
import { CatchErrors } from '../error-tracker/catch-errors';
import { Component } from '../component.types';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { inject, singleton } from 'tsyringe';
import { Logger } from '../logger/logger';
import { Profession } from './craft.types';

export const craftTranslations: Record<number, number> = {
    1: 179,
    2: 180,
    3: 181,
    4: 182,
};

@singleton()
export class CraftService implements Component {
    // A learned recipe has an entry even when it has no active cooldown.
    private readonly lastCraftByRecipe: Record<number, number | null> = {};
    private onBagChangeCallbacks: Array<(changes: Array<BagChange>) => void> = [];
    private maxProfessionSkillValue = 0;

    constructor(
        @inject('window') private window: TheWestWindow,
        private readonly logger: Logger,
        public readonly errorTracker: ErrorTracker,
    ) {}

    get maxProfessionSkill(): number {
        return this.maxProfessionSkillValue;
    }

    @CatchErrors('CraftService.update')
    update(callback?: () => void): void {
        const { $, Character } = this.window;

        // Only the game's crafting window reports learned recipes and their cooldowns together.
        $.get(
            'game.php',
            {
                window: 'crafting',
            },
            (response: CraftingWindowXHRResponse | XHRErrorResponse) => {
                if (response.error) {
                    return this.logger.error(response.error);
                }

                // Refresh each known recipe without discarding recipes learned since the request began.
                for (const recipe of response.recipes_content ?? []) {
                    this.lastCraftByRecipe[recipe.item_id] = recipe.last_craft;
                }

                // The view needs the updated skill limits before recalculating difficulty.
                Character.setProfessionSkill(response.profession_skill);
                this.maxProfessionSkillValue = response.profession_maxskill;
                callback?.();
            },
        );
    }

    isRecipeLearned(recipeId: number): boolean {
        return this.lastCraftByRecipe.hasOwnProperty(recipeId);
    }

    getLastCraft(recipeId: number): number | null {
        return this.lastCraftByRecipe[recipeId] ?? null;
    }

    init(): void {
        const { ItemManager, EventHandler } = this.window;

        // Notify views after the game has applied the inventory changes.
        patchBagUpdateChanges(this.window, changes => {
            // Each open recipe recalculates its available ingredients.
            this.onBagChangeCallbacks.forEach(callback => callback(changes));
        });

        // Request the initial list without waiting to subscribe to new recipes.
        this.update();

        // Acquiring a recipe is not enough: the player must use the item.
        EventHandler.listen('item_used', (itemId: number) => {
            if (ItemManager.get(itemId).type !== 'recipe') return;

            this.logger.log('a recipe was learned', itemId);
            this.lastCraftByRecipe[itemId] = null;

            // Refresh each view even if the bag update arrived before the item_used event.
            this.onBagChangeCallbacks.forEach(callback => callback([]));
        });
    }

    isProfession(profession: Profession): boolean {
        const { Character } = this.window;
        return Character.professionId === profession;
    }

    onBagChange(callback: (changes: Array<BagChange>) => void): () => void {
        // Let discarded tabs release their recipe listeners when the window closes or switches tabs.
        this.onBagChangeCallbacks.push(callback);
        return () => {
            this.onBagChangeCallbacks = this.onBagChangeCallbacks.filter(otherCallback => otherCallback !== callback);
        };
    }
}

function patchBagUpdateChanges(window: TheWestWindow, callback: (changes: Array<BagChange>) => void): void {
    // Preserve the game's receiver and let it finish updating counts before readers run.
    const originalFn = window.Bag.updateChanges;
    window.Bag.updateChanges = function (changes, from) {
        originalFn.call(this, changes, from);
        callback(changes);
    };
}
