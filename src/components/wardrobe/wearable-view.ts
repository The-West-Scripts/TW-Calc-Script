import { ErrorTracker } from '../error-tracker/error-tracker';
import { escapeHtml } from '../../utils/escape-html';
import { formatTranslation, Language } from '../language/language';
import { getIconButton } from '../tw2-window/icon-button';
import { TheWestWindow } from '../../@types/the-west';
import { TW2WindowFactoryView } from '../tw2-window/tw2-window.types';
import { Wearable, WearableViewConfig } from './wearable-view.types';
import { zip } from '../../utils/zip';
import ClickEvent = JQuery.ClickEvent;
import { CatchErrors } from '../error-tracker/catch-errors';
import { Logger } from '../logger/logger';

export class WearableView implements TW2WindowFactoryView {
    private readonly container: JQuery;
    private wearable?: Wearable;

    constructor(
        private readonly config: WearableViewConfig,
        private readonly window: TheWestWindow,
        private readonly logger: Logger,
        private readonly language: Language,
        public readonly errorTracker: ErrorTracker,
    ) {
        this.container = this.window.$('<div></div>').css({
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            height: '100%',
        });
    }

    static of(
        config: WearableViewConfig,
        window: TheWestWindow,
        logger: Logger,
        language: Language,
        errorTracker: ErrorTracker,
    ): WearableView {
        return new WearableView(config, window, logger, language, errorTracker);
    }

    @CatchErrors('WearableView.add()')
    private add() {
        this.config.add(id => this.show(id));
    }

    @CatchErrors('WearableView.rename')
    private rename({ id, name }: Wearable): void {
        // Save against the set that opened the dialog, not its position in the list.
        const dialog = new this.window.west.gui.TextInputDialog(
            this.language.getTranslation(272),
            this.language.getTranslation(166),
        )
            .addButton(this.language.getTranslation(36), value => {
                this.errorTracker.execute(() => {
                    this.config.rename(id, value.trim());
                    this.show(id);
                });
            })
            .addButton(this.language.getTranslation(92))
            .show();

        // Preselect the stored name, not the translated fallback for an unnamed set.
        dialog.getMainDiv().find('input').val(name).trigger('select');
    }

    @CatchErrors('WearableView.remove()')
    private remove() {
        // Capture the selected set before a confirmation dialog can outlive the selection.
        if (typeof this.wearable === 'undefined') {
            throw new Error('No wearable is selected!');
        }
        const { west, MessageSuccess } = this.window;
        const { id, name } = this.wearable;
        new west.gui.Dialog(
            this.language.getTranslation(171),
            `<div><b>${escapeHtml(getViewName(this.language, name))}</b></div>`,
        )
            .addButton('ok', () =>
                this.errorTracker.execute(() => {
                    this.config.remove(id);
                    this.wearable = undefined;
                    this.show(false);
                    MessageSuccess(this.language.getTranslation(165)).show();
                }),
            )
            .addButton('cancel')
            .show();
    }

    @CatchErrors('WearableView.bindSelectBox()')
    private bindSelectBox(to: ClickEvent): void {
        const selectBox = new this.window.west.gui.Selectbox()
            .setHeader(this.language.getTranslation(170))
            .setWidth(300);
        // Each name is player-provided and the game's picker renders it as HTML.
        this.config.list().forEach(item => {
            selectBox.addItem(item.id, escapeHtml(getViewName(this.language, item.name)));
        });
        selectBox.addListener(itemId => this.errorTracker.execute(() => this.show(itemId)));
        selectBox.show(to);
    }

    @CatchErrors('WearableView.wear')
    private wear(itemId: number, itemDOM: JQuery): void {
        const { Bag, Wear, $, MessageError } = this.window;
        this.logger.log(`wearing item id = ${itemId}`, itemDOM);

        // A loading bag is different from a saved item that is no longer owned.
        if (!Bag.loaded) {
            MessageError(this.language.getTranslation(143)).show();
            this.logger.warn('bag is not loaded, cannot wear an item...');
            return;
        }

        // Only dim the item when it can be passed to the game's equipment handler.
        const inventoryItem = Bag.getItemByItemId(itemId);
        if (!inventoryItem) return;
        Wear.carry(inventoryItem);
        $(itemDOM).css('opacity', '0.5');
    }

    getMainDiv(): JQuery {
        return this.container;
    }

    show(id: number): void;
    show(selectFirst: boolean): void;
    show(param: number | boolean): void {
        this.errorTracker.execute(() => {
            // Zero is a valid migrated ID. Only a boolean requests the first set or the empty state.
            let wearableId = param;
            if (typeof wearableId === 'boolean') {
                const list = this.config.list();
                if (!list.length || !wearableId) {
                    this.showEmpty(list.length > 0);
                    return;
                }
                wearableId = list[0].id;
            }

            // A different tab may have removed the selected set since the picker opened.
            const { tw2widget, ItemManager, $, west, Premium, MessageError } = this.window;

            this.logger.log(`show wearable, id = ${wearableId}`);
            const actions = $('<div></div>');
            const wearableConfig = this.config.show(wearableId, actions);
            if (!wearableConfig) {
                this.logger.error(`not found a wearable id = ${wearableId}`);
                MessageError(formatTranslation(this.language.getTranslation(255), { id: wearableId })).show();
                return;
            }

            // Keep each icon paired with its saved item for individual and bulk equipment changes.
            this.logger.log('wearable config', wearableConfig);
            const itemsDOM = wearableConfig.items.map(itemId => {
                const itemDOM = new tw2widget.InventoryItem(ItemManager.get(itemId)).getMainDiv();

                if (this.isWearing(itemId)) {
                    $(itemDOM).css('opacity', '0.5');
                }

                return $(itemDOM).on('click', () => {
                    this.wear(itemId, itemDOM);
                });
            });

            // Let long sets wrap without displacing the header or the wear-all button.
            const items = $('<div></div>').css({
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'center',
                alignContent: 'center',
                flex: 1,
                gap: '2px 4px',
            });
            items.append(...itemsDOM);
            this.container.empty().append(this.getHeader(wearableConfig, actions), items);

            // Bulk equipment changes require the automation bonus.
            if (Premium.hasBonus('automation')) {
                this.logger.log('wear all button enabled');
                const wearAllButton = new west.gui.Button().setCaption(this.language.getTranslation(207)).click(() => {
                    this.errorTracker.execute(() => {
                        // Apply the same bag checks and visual feedback as an individual click.
                        zip(wearableConfig.items, itemsDOM, (itemId, itemDOM) => this.wear(itemId, itemDOM));
                    });
                });
                this.container.append($(wearAllButton.getMainDiv()).css('margin', 0));
            } else {
                this.logger.log('wear all button disabled, no automation');
            }

            this.wearable = wearableConfig;
        });
    }

    private showEmpty(hasSets: boolean): void {
        const { $, west } = this.window;
        const add = new west.gui.Button().setCaption(this.language.getTranslation(161)).click(() => this.add());
        this.container
            .empty()
            .append(
                $('<b></b>').css({ textAlign: 'center', marginBottom: 12 }).text(this.language.getTranslation(208)),
                add.getMainDiv(),
            );
        if (hasSets) {
            const list = new west.gui.Button().setCaption(this.language.getTranslation(170));
            this.container.append(
                $(list.getMainDiv())
                    .css('margin-top', 4)
                    .on('click', e => this.bindSelectBox(e)),
            );
        }
    }

    private getHeader(set: Wearable, actions: JQuery): JQuery {
        // Only the list button and name open the picker, not the Add button between them.
        const { $ } = this.window;
        const selectSet = (event: ClickEvent) => this.bindSelectBox(event);
        const list = getIconButton(this.window, 'bookshelf', this.language.getTranslation(271)).on('click', selectSet);
        const name = getViewName(this.language, set.name);
        const caption = $('<h4></h4>')
            .css({ overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis', cursor: 'pointer' })
            .attr('title', escapeHtml(name))
            .text(name)
            .on('click', selectSet);

        // Let long names truncate without shrinking the buttons on either side.
        const title = $('<div></div>').css({ display: 'flex', marginLeft: 4, minWidth: 0, flex: 1 }).append(caption);

        // Group Own Calc's skill viewer with the edit and remove buttons on the right.
        return $('<div></div>')
            .css({ display: 'flex', alignItems: 'center', width: '100%' })
            .append(
                list,
                getIconButton(this.window, 'plus', this.language.getTranslation(161), () => this.add()),
                title,
                actions.children(),
                getIconButton(this.window, 'gear', this.language.getTranslation(272), () => this.rename(set)),
                getIconButton(this.window, 'delete', this.language.getTranslation(171), () => this.remove()),
            );
    }

    private isWearing(itemId: number): boolean {
        return Object.values(this.window.Wear.wear).some(slot => {
            return slot.obj.item_id === itemId;
        });
    }
}

export function getViewName(language: Language, name?: string): string {
    return name || language.getTranslation(249);
}

export function renameSet<T extends Wearable>(sets: T[], id: number, name: string): T[] {
    // Keep each tab's stored items or skill weights, not the calculated equipment shown in the view.
    return sets.map(set => (set.id === id ? { ...set, name } : set));
}
