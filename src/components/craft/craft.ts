import { CatchErrors } from '../error-tracker/catch-errors';
import { Component } from '../component.types';
import { CraftService } from './craft-service';
import { CraftViewFactory } from './craft-view-factory';
import { CraftWindow } from './craft-window';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { inject, singleton } from 'tsyringe';
import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { Profession } from './craft.types';
import { recipes } from './recipes';
import { TheWestWindow } from '../../@types/the-west';

@singleton()
export class Craft implements Component {
    public readonly craftWindow: CraftWindow;
    private recipeByProduct?: Record<number, number>;

    constructor(
        @inject('window') private readonly window: TheWestWindow,
        private readonly language: Language,
        private readonly logger: Logger,
        private readonly craftService: CraftService,
        private readonly craftViewFactory: CraftViewFactory,
        public readonly errorTracker: ErrorTracker,
    ) {
        this.craftWindow = new CraftWindow(
            window,
            this.language,
            this.logger,
            this.craftViewFactory,
            this.craftService,
            this.errorTracker,
        );
    }

    @CatchErrors('Craft.init')
    init(): void {
        this.craftService.init();
    }

    @CatchErrors('Craft.open')
    open(): void {
        this.craftWindow.open({ tab: this.getCurrentProfession() });
    }

    @CatchErrors('Craft.openCraftRecipeWindow')
    openCraftRecipeWindow(productId: number): void {
        // A quest can link to a product that is missing from our recipe list.
        const { MessageError, ItemManager } = this.window;
        this.logger.log(`show recipe for productId = ${productId}`);
        const recipeId = this.getRecipeForProduct(productId);
        if (!recipeId) {
            MessageError(this.language.getTranslation(226)).show();
            return;
        }

        // Open the recipe's profession even if the player practices a different one.
        const professionId = ItemManager.get(recipeId).profession_id;
        this.logger.log(`opening recipe ${recipeId} for product ${productId} in profession ${professionId}`);
        this.craftWindow.open({
            tab: professionId,
            tabInitOptions: { showRecipe: { id: recipeId } },
        });
    }

    private getCurrentProfession(): Profession | undefined {
        return this.window.Character.professionId || undefined;
    }

    private getRecipeForProduct(productId: number): number | undefined {
        // Defer the item lookups until the first product link is opened.
        if (this.recipeByProduct) {
            return this.recipeByProduct[productId];
        }

        const recipeByProduct: Record<number, number> = {};
        // Products can come from any profession, not just the active tab.
        for (const professionRecipes of Object.values(recipes)) {
            // Quest links supply the output item ID rather than the recipe ID.
            for (const recipeId of professionRecipes) {
                const outputId = this.window.ItemManager.get(recipeId).craftitem;
                recipeByProduct[outputId] = recipeId;
            }
        }

        // Only cache a complete index, so a failed item lookup can be retried.
        this.recipeByProduct = recipeByProduct;
        return recipeByProduct[productId];
    }
}
