import { CraftingRecipeDifficulty, Item, TheWestWindow, tw2gui, tw2widget } from '../../@types/the-west';
import { CraftService } from './craft-service';
import { formatTranslation, Language } from '../language/language';
import { Logger } from '../logger/logger';
import { Resource } from './craft.types';
import { wrapError } from '../error-tracker/wrap-error';
import { zip } from '../../utils/zip';

export type RecipeOnStartCraft = (recipe: Recipe, amount: number) => void;

export class Recipe {
    private readonly item: Item;
    private readonly container: JQuery;
    private readonly title: JQuery;
    private readonly content: JQuery;
    private readonly craftAmount: JQuery;
    private readonly craft: JQuery;
    private readonly collapse: JQuery;
    private readonly difficulty: JQuery;
    private readonly recipeName: JQuery;
    private plusMinusField?: tw2gui.Plusminusfield;

    private readonly resources: { items: Array<Resource>; widgets: Array<tw2widget.CraftingItem> };
    private readonly craftingItem: tw2widget.CraftingItem;
    private readonly unsubscribe: () => void;

    constructor(
        public readonly recipeId: number,
        private readonly craftService: CraftService,
        private readonly window: TheWestWindow,
        private readonly language: Language,
        private readonly logger: Logger,
        private readonly onStartCraft: RecipeOnStartCraft,
    ) {
        const { $, ItemManager, Crafting, tw2widget } = this.window;

        // The game's requirement checks look up the recipe by ID, even on read-only tabs.
        this.item = ItemManager.get(recipeId);
        Crafting.recipes[recipeId] = this.item;

        // Reuse the item widgets when inventory changes only affect their counts.
        this.resources = this.getResources();
        this.craftingItem = new tw2widget.CraftingItem(ItemManager.get(this.item.craftitem));
        this.container = $('<div data-recipe-craft-item-id="' + this.item.craftitem + '"></div>');
        this.title = $('<div class="recipe_title"></div>').attr('data-name', this.item.name).css('margin-left', 0);
        this.collapse = $('<div class="recipe_collapse">+</div>');
        this.collapse.on('click', () => this.toggleExpanded());
        this.difficulty = $('<div class="recipe_difficult hasMousePopup"></div>');
        this.recipeName = $(
            '<div class="recipe_name" style="width: 230px; text-overflow: ellipsis; white-space: nowrap; overflow: hidden;">' +
                this.name.split(':').pop() +
                '</div>',
        );
        this.recipeName.on('click', () => this.toggleExpanded());

        // Match the game's colors for the three skill thresholds in the heading.
        const titleInner = $('<div class="recipe_title_inner"></div>');
        titleInner.append(this.collapse);
        titleInner.append(this.difficulty);
        titleInner.append(this.recipeName);

        titleInner.append(
            $('<div class="recipe_colors"></div>')
                .css({
                    display: 'grid',
                    gridTemplateColumns: '1fr auto 1fr auto 1fr',
                    alignItems: 'center',
                    height: '100%',
                    textAlign: 'center',
                    color: 'white',
                    font: '12px monospace',
                })
                .attr('title', Crafting.description)
                .append(
                    $('<span></span>').css('color', 'rgb(196, 163, 103)').text(this.item.min_level),
                    '/',
                    $('<span></span>').css('color', 'rgb(88, 185, 88)').text(this.getMidLevel()),
                    '/',
                    $('<span></span>').css('color', 'rgb(85, 205, 221)').text(this.item.max_level),
                ),
        );

        // Leave room for the amount and action even when the ingredient list is hidden.
        this.craftAmount = $('<div class="recipe_craft_amount"></div>').css({
            display: 'inline-flex',
            alignItems: 'center',
        });
        this.craft = $(`<div data-id="${recipeId}" class="recipe_craft"></div>`).css({
            color: 'white',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            paddingTop: 0,
            height: '100%',
        });
        this.title.append(titleInner).append(this.craftAmount).append(this.craft);

        this.content = $('<div class="recipe_content"></div>')
            .toggleClass('wide', this.resources.items.length > 6)
            .css({ marginLeft: 0, width: '100%', display: 'none' });

        this.container.append(this.title).append(this.content);

        // Inventory changes can enable crafting without reopening the tab.
        this.unsubscribe = this.craftService.onBagChange(() => this.initMainDiv());
    }

    get name(): string {
        return this.item.name;
    }

    static of(
        recipeId: number,
        craftService: CraftService,
        window: TheWestWindow,
        language: Language,
        logger: Logger,
        onStartCraft: RecipeOnStartCraft,
    ): Recipe {
        return new Recipe(recipeId, craftService, window, language, logger, onStartCraft);
    }

    destroy(): void {
        this.unsubscribe();
    }

    isCraftable(): boolean {
        // Enough ingredients alone do not bypass a cooldown or teach the recipe.
        return this.isLearned() && this.getMaxCraftable() > 0 && this.craftService.getLastCraft(this.recipeId) === null;
    }

    isWithCooldown(): boolean {
        return !!this.item.blocktime;
    }

    getDifficulty(): CraftingRecipeDifficulty | null {
        if (!this.isLearned()) {
            return null;
        }
        return this.window.Crafting.getRecipeColor(this.item);
    }

    getMidLevel(): number {
        // Recipes with a fixed skill color skip the normal midpoint transition.
        if (this.item.skillcolor) return this.item.max_level;
        return this.item.min_level + Math.round((this.item.max_level - this.item.min_level) / 2);
    }

    getMinLevel(): number {
        return this.item.min_level;
    }

    getMaxLevel(): number {
        return this.item.max_level;
    }

    setExpanded(expanded: boolean): void {
        // The heading shows the action that will reverse the current state.
        if (expanded) {
            this.content.slideDown(250);
            this.collapse.text('-');
            return;
        }
        this.content.slideUp(250);
        this.collapse.text('+');
    }

    setVisible(visible: boolean): void {
        this.container.toggle(visible);
    }

    getOffsetTop(): number {
        return this.title[0].offsetTop;
    }

    getMainDiv(): JQuery {
        const { $, ItemPopup } = this.window;
        const craftItem = $('<div class="recipe_craftitem"></div>');
        const resources = $('<div class="recipe_resources"></div>').css({
            display: 'flex',
            flexWrap: 'wrap',
            height: 'auto',
        });

        // Give each ingredient the same source links as a quest requirement.
        this.resources.widgets.forEach(widget => {
            try {
                addMinimapLink(widget, this.window);
                resources.append(widget.getMainDiv());
            } catch (e) {
                throw wrapError(e, `Error while adding resource #${widget.obj.item_id}!`);
            }
        });

        // Distinguish a missing output item from a missing ingredient in the error log.
        try {
            craftItem.append(this.craftingItem.getMainDiv());
        } catch (e) {
            throw wrapError(e, `Error while adding the crafting item #${this.craftingItem.obj.item_id}!`);
        }

        // Keep the full item details accessible even when the heading truncates the name.
        const itemPopup = new ItemPopup(this.item);
        this.recipeName.attr('title', itemPopup.getXHTML());

        this.content.append(resources).append(craftItem);
        this.initMainDiv();

        return this.container;
    }

    initMainDiv(): void {
        this.logger.log('reloading main div of recipe...', this);
        const { Bag, Crafting } = this.window;
        const maxCraftable = this.getMaxCraftable();
        const isCraftable = this.isCraftable();

        // Learning a recipe or gaining skill can change its difficulty without reopening the tab.
        this.difficulty.removeClass('middle hard easy');
        const difficulty = this.getDifficulty();
        if (difficulty) {
            this.difficulty.addClass(difficulty).attr('title', Crafting.description);
        }

        // Rebuild the amount and action together so they use the same inventory limits.
        const plusMinusField = this.getPlusMinusField(isCraftable, maxCraftable);
        this.plusMinusField = plusMinusField;
        this.craftAmount.empty().append(plusMinusField.getMainDiv().css('margin', 0));

        this.updateCraftAction(isCraftable, plusMinusField);

        // Each ingredient keeps its own required count; the output shows only the amount owned.
        const { widgets, items } = this.resources;
        zip(widgets, items, (widget, resource) =>
            widget.setRequired(Bag.getItemCount(resource.item.item_id), resource.count),
        );
        this.craftingItem.setCount(Bag.getItemCount(this.craftingItem.obj.item_id));
        this.recipeName.css('color', this.isLearned() ? 'white' : 'gray');
    }

    private toggleExpanded(): void {
        this.setExpanded(this.collapse.text() === '+');
    }

    private getMaxCraftable(): number {
        // A cooldown prevents a second craft even with enough ingredients for a batch.
        const { maxCount } = this.window.Crafting.checkRequirementsForRecipe(this.recipeId);
        return this.isWithCooldown() ? Math.min(1, maxCount) : maxCount;
    }

    private isLearned(): boolean {
        return this.isMyProfession() && this.craftService.isRecipeLearned(this.recipeId);
    }

    private isLearnable(): boolean {
        // Only unused recipes for the player's profession can be learned from the bag.
        if (!this.isMyProfession() || this.isLearned()) return false;
        if (!this.window.Bag.items_by_id.hasOwnProperty(this.recipeId)) return false;

        // Untrained characters start with zero profession skill.
        return this.item.min_level <= (this.window.Character.professionSkill || 0);
    }

    private updateCraftAction(isCraftable: boolean, plusMinusField: tw2gui.Plusminusfield): void {
        // Replace the previous action even when the recipe is no longer actionable.
        const { $, ItemUse } = this.window;
        this.craft.empty();

        // Read the chosen amount at click time, not when the button is created.
        if (isCraftable) {
            const { dependent } = this.window.Crafting.checkRequirementsForRecipe(this.recipeId);
            const cls = dependent ? 'crafting_dependent' : 'crafting_independent';
            const craftButton = $('<a class="' + cls + '">' + this.language.getTranslation(177) + '</a>');
            craftButton.on('click', () => this.onStartCraft(this, plusMinusField.getValue()));
            underline(craftButton);

            // Flag dependent crafts for players without automation.
            if (dependent && !this.window.Premium.hasBonus('automation')) {
                this.craft.append(
                    $('<img src="/images/premium/automation.png">').attr('alt', this.language.getTranslation(254)),
                );
            }
            this.craft.append(craftButton);
            return;
        }

        // A cooldown takes precedence over any other unavailable state.
        const lastCraft = this.craftService.getLastCraft(this.recipeId);
        if (lastCraft !== null) {
            this.craft.append('<span style="crafting_independent">' + lastCraft.formatDurationBuffWay() + '</span>');
            return;
        }

        // CraftService waits for the game's item_used event before marking the recipe as learned.
        if (!this.isLearnable()) return;
        const learnButton = $('<span>' + this.language.getTranslation(209) + '</span>');
        learnButton.on('click', () => ItemUse.use(this.recipeId, [], 'recipe'));
        underline(learnButton);
        this.craft.append(learnButton);
    }

    private getResources(): { items: Array<Resource>; widgets: Array<tw2widget.CraftingItem> } {
        const { ItemManager, tw2widget } = this.window;
        const items = (this.item.resources || []).map(({ item, count }) => ({ item: ItemManager.get(item), count }));
        const widgets = items.map(resource => new tw2widget.CraftingItem(resource.item).setRequired(0, resource.count));
        return { items, widgets };
    }

    private isMyProfession(): boolean {
        return this.craftService.isProfession(this.item.profession_id);
    }

    private getPlusMinusField(isCraftable: boolean, maxCraftable: number): tw2gui.Plusminusfield {
        const { west } = this.window;
        // Preserve the player's amount across bag updates, clamped to the new ingredient limit.
        const amount = this.plusMinusField?.enabled ? this.plusMinusField.getValue() : 1;
        const value = isCraftable ? Math.min(Math.max(amount, 1), maxCraftable) : maxCraftable;
        const minValue = isCraftable ? 1 : maxCraftable;

        // Mouse clicks and wheel changes must respect the same minimum and maximum.
        const plusMinusField = new west.gui.Plusminusfield(
            'TWCalc_Craft_' + this.recipeId,
            value,
            minValue,
            maxCraftable,
            0,
            event => callbackPlusminusButton(this.window, event),
            event => callbackPlusminusButton(this.window, event),
            (_, delta, button) => callbackWheel(this.window, delta, button),
            callbackInput,
        );
        plusMinusField.setEnabled(isCraftable);
        plusMinusField.divMain.on('mouseover', () =>
            plusMinusField.divMain.attr(
                'title',
                formatTranslation(this.language.getTranslation(253), { max: plusMinusField.getMax() }),
            ),
        );
        return plusMinusField;
    }
}

function callbackPlusminusButton(
    window: TheWestWindow,
    event: JQuery.ClickEvent<JQuery, { obj: tw2gui.Plusminusfield }>,
): boolean {
    const delta = window.$(event.currentTarget).hasClass('butPlus') ? 1 : -1;
    return callbackWheel(window, delta, event.data.obj);
}

function callbackWheel(window: TheWestWindow, delta: number, button: tw2gui.Plusminusfield): boolean {
    // Disabled fields and out-of-range steps must not change the displayed amount.
    if (!button.enabled) {
        return false;
    }
    const nextValue = button.getValue() + delta;
    if (nextValue > button.getMax() || nextValue < button.getMin()) {
        return false;
    }

    // The native control stores the value separately from its visible label.
    button.setValue(nextValue);
    window.$('span.displayValue', button.getMainDiv()).text(button.getValue());
    return true;
}

function callbackInput(event: tw2gui.PlusminusfieldInputEvent, button: tw2gui.Plusminusfield) {
    button.setValue(Number(event.currentTarget.value));
}

function addMinimapLink(tw2item: tw2widget.CraftingItem, window: TheWestWindow) {
    const { $, Quest } = window;
    const minimapLinkContainer = $('<div style="width: 16px; right: 7px; bottom: 10px; position: absolute"></div>');
    const minimapLink = $(
        Quest.getMinimapLink({
            id: tw2item.obj.item_id,
            type: 'inventory_changed',
        }),
    ).css({
        display: 'block',
        width: '16px',
        position: 'relative',
        opacity: '1',
        left: '4px',
    });
    tw2item.getMainDiv().append(minimapLinkContainer.append(minimapLink));
}

function underline(element: JQuery): void {
    element
        .on('mouseover', () => element.css('text-decoration', 'underline'))
        .on('mouseout', () => element.css('text-decoration', 'none'));
}
