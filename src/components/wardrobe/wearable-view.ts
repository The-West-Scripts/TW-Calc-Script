import { ErrorTracker } from '../error-tracker/error-tracker';
import { escapeHtml } from '../../utils/escape-html';
import { formatTranslation, Language } from '../language/language';
import { TheWestWindow } from '../../@types/the-west';
import { TW2WindowFactoryView } from '../tw2-window/tw2-window.types';
import { WearableConfig, WearableViewConfig } from './wearable-view.types';
import ClickEvent = JQuery.ClickEvent;
import { CatchErrors } from '../error-tracker/catch-errors';
import { Logger } from '../logger/logger';

interface WearableDOM {
    config: WearableConfig;
    itemsDOM: Array<JQuery>;
}

export class WearableView implements TW2WindowFactoryView {
    private readonly container: JQuery;
    private wearable: WearableDOM | undefined;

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

    @CatchErrors('WearableView.remove()')
    private remove() {
        if (typeof this.wearable === 'undefined') {
            throw new Error('No wearable is selected!');
        }
        const { west, MessageSuccess } = this.window;
        const { id, name } = this.wearable.config;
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

        if (Bag.loaded) {
            const inventoryItem = Bag.getItemByItemId(itemId);
            if (typeof inventoryItem !== 'undefined') {
                Wear.carry(inventoryItem);
                $(itemDOM).css('opacity', '0.5');
            }
        } else {
            MessageError(this.language.getTranslation(143)).show();
            this.logger.warn('bag is not loaded, cannot wear an item...');
        }
    }

    getMainDiv(): JQuery {
        return this.container;
    }

    /**
     * @private
     * @param id of the wearable to be shown
     */
    show(id: number): void;
    /**
     *
     * @param fromListFallback if true opens the first item in list if there is no wearable selected
     * @private
     */
    show(fromListFallback: boolean): void;
    show(param: number | boolean): void {
        this.errorTracker.execute(() => {
            // get wearable id
            let wearableId: number | undefined;
            if (typeof param === 'number') {
                wearableId = param;
            }
            if (typeof wearableId === 'undefined') {
                const list = this.config.list();
                if (!list.length || !param) {
                    this.showEmpty(list.length > 0);
                    return;
                }
                wearableId = list[0].id;
            }

            const { tw2widget, ItemManager, $, west, Premium, MessageError } = this.window;

            this.logger.log(`show wearable, id = ${wearableId}`);
            const actions = $('<div></div>');
            const wearableConfig = this.config.show(wearableId, actions);
            if (!wearableConfig) {
                this.logger.error(`not found a wearable id = ${wearableId}`);
                MessageError(formatTranslation(this.language.getTranslation(255), { id: wearableId })).show();
                return;
            }
            this.logger.log('wearable config', wearableConfig);
            const wearableDOM: WearableDOM = {
                config: wearableConfig,
                itemsDOM: [],
            };
            // get items
            wearableDOM.itemsDOM = wearableConfig.items.map(itemId => {
                const itemDOM = new tw2widget.InventoryItem(ItemManager.get(itemId)).getMainDiv();

                if (this.isWearing(itemId)) {
                    $(itemDOM).css('opacity', '0.5');
                }

                return $(itemDOM).on('click', () => {
                    this.wear(itemId, itemDOM);
                });
            });

            // append items to DOM
            const items = $('<div></div>').css({
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'center',
                alignContent: 'center',
                flex: 1,
                gap: '2px 4px',
            });
            wearableDOM.itemsDOM.forEach(itemDOM => items.append(itemDOM));
            this.container
                .empty()
                .append(this.getHeader(getViewName(this.language, wearableConfig.name), actions), items);

            // add wear all button
            if (Premium.hasBonus('automation')) {
                this.logger.log('wear all button enabled');
                const wearAllButton = new west.gui.Button().setCaption(this.language.getTranslation(207)).click(() => {
                    this.errorTracker.execute(() => {
                        const itemIds = wearableDOM.config.items;
                        for (let i = 0; i < itemIds.length; i++) {
                            const itemId = itemIds[i];
                            const itemDOM = wearableDOM.itemsDOM[i];
                            // wear an item
                            this.wear(itemId, itemDOM);
                        }
                    });
                });
                this.container.append($(wearAllButton.getMainDiv()).css('margin', 0));
            } else {
                this.logger.log('wear all button disabled, no automation');
            }

            this.wearable = wearableDOM;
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

    private getHeader(name: string, actions: JQuery): JQuery {
        const { $, west } = this.window;
        const caption = $('<h4></h4>')
            .css({ overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' })
            .text(name);
        const selector = $('<div></div>')
            .css({ display: 'flex', alignItems: 'center', gap: 4, minWidth: 0, flex: 1, cursor: 'pointer' })
            .attr('title', escapeHtml(name))
            .append(caption, new west.gui.Icon('arrowdown').getMainDiv())
            .on('click', e => this.bindSelectBox(e));
        return $('<div></div>')
            .css({ display: 'flex', alignItems: 'center', gap: 4, width: '100%' })
            .append(
                selector,
                actions.children(),
                getWearableAction(this.window, 'plus', this.language.getTranslation(161), () => this.add()),
                getWearableAction(this.window, 'delete', this.language.getTranslation(171), () => this.remove()),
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

export function getWearableAction(window: TheWestWindow, icon: string, title: string, onClick: () => void): JQuery {
    const { Icon, Iconbutton } = window.west.gui;
    const button = new Iconbutton(new Icon(icon), onClick).setTitle(title);
    // The game sizes the wrapper to its 16px icon, but the button caps are 36px tall.
    return window.$(button.getMainDiv()).css({ height: 36, margin: 0 });
}
