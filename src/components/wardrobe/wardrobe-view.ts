import { CatchErrors } from '../error-tracker/catch-errors';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { inject, singleton } from 'tsyringe';
import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { renameSet } from './wearable-view';
import { Storage } from '../storage/storage';
import { StorageKey } from '../storage/storage.types';
import { TheWestWindow } from '../../@types/the-west';
import { TW2WindowView } from '../tw2-window/tw2-window.types';
import { WardrobeWearable } from './wardrobe-view.types';
import { WardrobeWindowTab } from './wardrobe-window.types';
import { WearableViewFactory } from './wearable-view-factory';

@singleton()
export class WardrobeView {
    constructor(
        @inject('window') private readonly window: TheWestWindow,
        private readonly wardrobeViewFactory: WearableViewFactory,
        private readonly storage: Storage,
        private readonly language: Language,
        private readonly logger: Logger,
        public readonly errorTracker: ErrorTracker,
    ) {
        this.errorTracker.execute(() => {
            // Legacy outfits are arrays; current saves already have named fields and stable IDs.
            const outfits = this.storage.getObject<unknown>(StorageKey.wardrobe, []);
            if (!Array.isArray(outfits) || !Array.isArray(outfits[0])) return;

            // Keep each outfit's original position as its ID, including the first set at zero.
            const wardrobe = outfits.map((outfit, id) => {
                // The last entry is the name. Empty equipment slots have no item to restore.
                const items = outfit.slice(0, -1).filter(Boolean);
                return { id, items, name: outfit[outfit.length - 1] };
            });
            this.setList(wardrobe);
        });
    }

    @CatchErrors('WardrobeView.addWear')
    private addWardrobeWearable(name: string): WardrobeWearable {
        const { Wear, MessageSuccess } = this.window;
        // Save the equipped item IDs, not the game's mutable inventory objects.
        const items = Object.values(Wear.wear).map(item => item.obj.item_id);
        const wearable: WardrobeWearable = {
            id: Date.now(),
            name: name,
            items,
        };
        const list = this.getList();
        list.push(wearable);
        this.setList(list);
        this.logger.log('set wardrobe to', list);
        MessageSuccess(this.language.getTranslation(165)).show();
        return wearable;
    }

    getTW2WindowView(): TW2WindowView<WardrobeWindowTab> {
        return this.wardrobeViewFactory.getWindowView(
            WardrobeWindowTab.Wardrobe,
            {
                type: 'translation',
                translation: 170,
            },
            {
                add: (callback: (id: number) => void): void => {
                    // The game creates the input in setText using the placeholder already set.
                    new this.window.west.gui.TextInputDialog()
                        .setTitle(this.language.getTranslation(161))
                        .setPlaceholder(this.language.getTranslation(166))
                        .setText(this.language.getTranslation(164))
                        .addButton(this.language.getTranslation(163), value => {
                            const wearable = this.addWardrobeWearable(value);
                            callback(wearable.id);
                        })
                        .addButton(this.language.getTranslation(162))
                        .show();
                },
                list: () => this.getList().map(({ id, name }) => ({ id, name })),
                rename: (id, name) => this.setList(renameSet(this.getList(), id, name)),
                remove: (id: number) => {
                    const newList = this.getList().filter(obj => obj.id !== id);
                    this.setList(newList);
                },
                show: id => this.getList().find(outfit => outfit.id === id) ?? null,
            },
        );
    }

    private setList(list: Array<WardrobeWearable>): void {
        this.storage.setObject<Array<WardrobeWearable>>(StorageKey.wardrobe, list);
    }

    private getList(): Array<WardrobeWearable> {
        return this.storage.getObject<Array<WardrobeWearable>>(StorageKey.wardrobe, []);
    }
}
