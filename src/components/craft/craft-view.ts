import { CatchErrors } from '../error-tracker/catch-errors';
import {
    CraftingRecipeDifficulty,
    CraftingWindowStartCraftXHRResponse,
    TheWestWindow,
    tw2gui,
    XHRErrorResponse,
} from '../../@types/the-west';
import { CraftService } from './craft-service';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { Profession } from './craft.types';
import { Recipe } from './recipe';
import { recipes } from './recipes';
import { twCalcIcon } from '../gui/tw-calc.icon';
import { twCalcLink } from '../../utils/tw-calc-link';
import { WEBSITE } from '../../constants';

interface CraftViewFilter {
    craftableOnly: boolean;
    difficulty: CraftingRecipeDifficulty | null;
    search: string;
}

export class CraftView {
    private readonly noResults: JQuery;
    private readonly collapseAll: JQuery;
    private readonly progressBar: tw2gui.Progressbar;
    private readonly search: tw2gui.Textfield;
    private readonly scrollpane: tw2gui.Scrollpane;
    private readonly filters: CraftViewFilter = {
        craftableOnly: false,
        difficulty: null,
        search: '',
    };
    private readonly recipes: Array<Recipe>;

    constructor(
        public readonly profession: Profession,
        private readonly craftService: CraftService,
        private readonly window: TheWestWindow,
        private readonly logger: Logger,
        private readonly language: Language,
        public readonly errorTracker: ErrorTracker,
    ) {
        const { west, Character, $ } = this.window;
        this.logger.log('initializing craft view...');
        this.progressBar = new west.gui.Progressbar().setValue(Character.professionSkill || 0);

        // Filter the existing rows as the player types rather than rebuilding the widgets.
        this.search = new west.gui.Textfield().setPlaceholder(this.language.getTranslation(220));
        this.search.addKeyUpListener(() => {
            this.filters.search = this.search.getValue().toLowerCase();
            this.apply();
        });

        this.scrollpane = new west.gui.Scrollpane();

        // Keep each recipe's controls alive across filter changes.
        this.recipes = recipes[this.profession].map(recipe =>
            Recipe.of(recipe, this.craftService, this.window, this.language, this.logger, (recipe, amount) =>
                this.startCraft(recipe, amount),
            ),
        );

        // Break ties at the next difficulty threshold when recipes unlock at the same level.
        this.recipes.sort(
            (a, b) =>
                a.getMinLevel() - b.getMinLevel() ||
                a.getMidLevel() - b.getMidLevel() ||
                a.getMaxLevel() - b.getMaxLevel(),
        );

        // The empty state replaces the expand-all control when no recipes match.
        this.noResults = $(
            `<div style="margin: 8px; text-align: center; font-weight: bold;"><p>${this.language.getTranslation(
                242,
            )}</p></div>`,
        );
        this.noResults.hide();

        this.collapseAll = this.getCollapseAllDiv();
    }

    static of(
        key: Profession,
        craftService: CraftService,
        window: TheWestWindow,
        logger: Logger,
        language: Language,
        errorTracker: ErrorTracker,
    ): CraftView {
        return new CraftView(key, craftService, window, logger, language, errorTracker);
    }

    @CatchErrors('CraftView.destroy')
    destroy(): void {
        this.logger.log('destroying craft view...');
        // Each recipe owns a separate subscription to inventory changes.
        this.recipes.forEach(recipe => recipe.destroy());
    }

    @CatchErrors('CraftView.getFiltersDiv')
    private getFiltersDiv(): JQuery {
        const { Crafting, $, west } = this.window;

        const difficultyTitle = Crafting.description.split('<br />');
        const filters = $('<div></div>').css({ display: 'flex', alignItems: 'center', gap: 4 });

        // Craftability can be combined with any one difficulty.
        const craftableCheckbox = new west.gui.Checkbox('')
            .setValue(true)
            .setTooltip(this.language.getTranslation(176))
            .setSelected(false);

        craftableCheckbox.setCallback(() => {
            this.filters.craftableOnly = craftableCheckbox.isSelected();
            this.apply();
        });

        filters.append(craftableCheckbox.getMainDiv().css('margin-right', 8));

        const difficultyFilters: Array<CraftingRecipeDifficulty | null> = [null, 'hard', 'middle', 'easy'];
        // The first radio button clears the filter; the remaining labels follow the game's order.
        difficultyFilters.forEach((value, index) => {
            const checkbox = new west.gui.Checkbox<CraftingRecipeDifficulty | null>('', 'TWCalc_CraftFilter')
                .setValue(value)
                .setSelected(value === null)
                .setRadiobutton()
                .setTooltip(index ? difficultyTitle[index - 1] : this.language.getTranslation(243));

            checkbox.setCallback(() => {
                this.filters.difficulty = checkbox.getValue();
                this.apply();
            });

            filters.append(checkbox.getMainDiv());
        });

        return filters;
    }

    show(recipeId: number): void {
        this.logger.log(`showing recipe id = ${recipeId}`);
        const recipe = this.getRecipe(recipeId);
        // Convert the recipe's content offset to the game's scrollbar coordinates.
        const posY =
            ((this.scrollpane.clipPane[0].clientHeight - 30) / this.scrollpane.contentPane[0].clientHeight) *
            recipe.getOffsetTop();
        this.scrollpane.scrollTo(0, posY, true);
        recipe.setExpanded(true);
    }

    apply(): void {
        this.logger.log('apply craft filter...', this.filters);
        const { difficulty, craftableOnly, search } = this.filters;
        let visibleCount = 0;

        // A recipe must pass every active filter to count toward the result.
        this.recipes.forEach(recipe => {
            const visible =
                (difficulty === null || difficulty === recipe.getDifficulty()) &&
                (!craftableOnly || recipe.isCraftable()) &&
                (!search || recipe.name.toLowerCase().includes(search));
            if (visible) {
                visibleCount++;
            }
            recipe.setVisible(visible);
        });

        // Filtering can leave the old scroll position below the last matching row.
        this.collapseAll.toggle(visibleCount > 0);
        this.noResults.toggle(visibleCount === 0);
        this.scrollpane.scrollToTop();
    }

    getMainDiv(): JQuery {
        const { $ } = this.window;
        const toolbar = $('<div></div>').css({ display: 'flex', alignItems: 'center', gap: 12 });
        // Other professions are read-only, so their search field can use the whole toolbar.
        const ownProfession = this.craftService.isProfession(this.profession);
        toolbar.append(this.search.setWidth(ownProfession ? 170 : 529).getMainDiv());
        if (ownProfession) {
            this.progressBar.setMaxValue(this.craftService.maxProfessionSkill);
            toolbar.append(this.progressBar.getMainDiv().css('flex', 1), this.getFiltersDiv());
        }

        // Link to the profession currently displayed, even if the player hasn't learned it.
        const href = twCalcLink(`${WEBSITE}/craft/${this.profession}`, 'craft');
        toolbar.append(
            $('<a target="_blank"></a>')
                .attr({ href, title: this.language.getTranslation(245) })
                .css({ backgroundImage: `url(${twCalcIcon})`, width: 25, height: 25 }),
        );

        // Keep both the headings and expanded rows aligned to the game's recipe texture.
        this.scrollpane.getContentPane().css({ width: 563, margin: '0 auto' });
        this.scrollpane.appendContent(this.collapseAll);
        this.scrollpane.appendContent(this.getRecipes());
        this.scrollpane.appendContent(this.noResults);

        return $(`<div id="TWCalcCraft_${this.profession}"></div>`)
            .css({ display: 'grid', gridTemplateRows: 'auto 1fr', gap: 8, height: '100%' })
            .append(toolbar, this.scrollpane.getMainDiv());
    }

    private startCraft(recipe: Recipe, amount: number): void {
        this.logger.log(`start craft recipe id ${recipe.recipeId} (amount = ${amount})`);
        const { Ajax, Character, MessageError, EventHandler, MessageSuccess } = this.window;

        // Apply the game's skill and inventory changes before refreshing the recipe controls.
        const callback = (resp: CraftingWindowStartCraftXHRResponse) => {
            Character.setProfessionSkill(resp.msg.profession_skill);
            Character.updateDailyTask('crafts', resp.msg.count);
            EventHandler.signal('inventory_changed');

            this.progressBar.setValue(Character.professionSkill || 0);
            // Other recipes may now have a different difficulty or fewer ingredients.
            this.recipes.forEach(recipe => recipe.initMainDiv());

            MessageSuccess(resp.msg.msg).show();
        };

        Ajax.remoteCall<CraftingWindowStartCraftXHRResponse | XHRErrorResponse, { recipe_id: number; amount: number }>(
            'crafting',
            'start_craft',
            {
                recipe_id: recipe.recipeId,
                amount: amount,
            },
            resp => {
                if (resp.error) {
                    MessageError(resp.msg).show();
                    return;
                }
                // The craft response omits the new cooldown, so fetch it before redrawing.
                if (recipe.isWithCooldown()) {
                    this.craftService.update(() => callback(resp));
                    return;
                }
                callback(resp);
            },
        );
    }

    private getRecipes(): JQuery {
        const { $ } = this.window;
        const recipesDiv = $('<div></div>');

        // Isolate rendering failures so one missing item cannot hide the entire profession.
        this.recipes.forEach(recipe => {
            this.errorTracker.execute(
                () => recipesDiv.append(recipe.getMainDiv()),
                `Error while adding recipe #${recipe.recipeId}!`,
            );
        });
        return recipesDiv;
    }

    private getRecipe(recipeId: number): Recipe {
        const recipe = this.recipes.find(recipe => recipe.recipeId === recipeId);
        if (!recipe) {
            throw new Error(`recipe (id = ${recipeId}) not found`);
        }
        return recipe;
    }

    private getCollapseAllDiv(): JQuery {
        const { $ } = this.window;
        const recipeTitle = $('<div class="recipe_title"></div>').css({ marginLeft: 0, marginBottom: 6 });
        const recipeTitleInner = $('<div class="recipe_title_inner"></div>');
        const collapseAll = $('<div class="recipe_collapse">+</div>');

        recipeTitleInner.append(
            collapseAll,
            '<div class="recipe_difficult"></div>',
            $('<div class="recipe_name"></div>').text(this.language.getTranslation(178)),
        );

        // The symbol describes the next action, not the current state.
        recipeTitle.on('click', () => {
            const expand = collapseAll.text() === '+';
            // Include filtered rows so clearing the filter preserves the choice.
            this.recipes.forEach(recipe => recipe.setExpanded(expand));
            collapseAll.text(expand ? '-' : '+');
        });

        return recipeTitle.append(recipeTitleInner);
    }
}
