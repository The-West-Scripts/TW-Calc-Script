import { CraftService } from './craft-service';
import { CraftView } from './craft-view';
import { CraftWindowTab, CraftWindowTabInitOptions } from './craft-window.types';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { inject, singleton } from 'tsyringe';
import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { TheWestWindow } from '../../@types/the-west';
import { TW2WindowTranslation, TW2WindowView } from '../tw2-window/tw2-window.types';

@singleton()
export class CraftViewFactory {
    constructor(
        @inject('window') private readonly window: TheWestWindow,
        private readonly logger: Logger,
        private readonly craftService: CraftService,
        private readonly language: Language,
        private readonly errorTracker: ErrorTracker,
    ) {}

    getWindowView(
        key: CraftWindowTab,
        title: TW2WindowTranslation,
    ): TW2WindowView<CraftWindowTab, CraftWindowTabInitOptions> {
        this.logger.log('get window view of craft profession...', key);
        let craftView: CraftView | undefined;
        return {
            key,
            title,
            loader: true,
            init: ({ loadCallback, options }) => {
                // Only a product link requests a specific recipe.
                if (!craftView || typeof options === 'undefined') {
                    return loadCallback();
                }

                // Scrolling needs the recipe's position after the game has laid out the tab.
                setTimeout(() => {
                    this.errorTracker.execute(() => {
                        craftView?.show(options.showRecipe.id);
                    });
                }, 250);
                loadCallback();
            },
            destroy: () => {
                craftView?.destroy();
            },
            getMainDiv: (): JQuery => {
                // A tab switch replaces the view, so the old recipes must stop observing the bag.
                craftView?.destroy();
                craftView = CraftView.of(
                    key,
                    this.craftService,
                    this.window,
                    this.logger,
                    this.language,
                    this.errorTracker,
                );
                return craftView.getMainDiv();
            },
        };
    }
}
