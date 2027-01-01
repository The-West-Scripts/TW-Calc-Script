import { CatchErrors } from '../error-tracker/catch-errors';
import { CraftService, craftTranslations } from './craft-service';
import { CraftViewFactory } from './craft-view-factory';
import { CraftWindowTab, CraftWindowTabInitOptions } from './craft-window.types';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { TheWestWindow } from '../../@types/the-west';
import { TW2Window } from '../tw2-window/tw2-window';
import { TW2WindowOpenOptions } from '../tw2-window/tw2-window.types';

export class CraftWindow extends TW2Window<CraftWindowTab, CraftWindowTabInitOptions> {
    constructor(
        readonly window: TheWestWindow,
        language: Language,
        logger: Logger,
        private readonly craftViewFactory: CraftViewFactory,
        private readonly craftService: CraftService,
        public readonly errorTracker: ErrorTracker,
    ) {
        super('TWCalcCraft', errorTracker, window, language, logger, {
            title: { type: 'translation', translation: 183 },
            size: { width: 660, height: 471 },
            fitContent: true,
        });

        // Each profession needs a tab so quest links can open recipes outside the player's profession.
        for (const [profession, translation] of Object.entries(craftTranslations)) {
            this.addView(this.craftViewFactory.getWindowView(Number(profession), { type: 'translation', translation }));
        }
    }

    @CatchErrors('CraftWindow.open')
    open(options?: Partial<TW2WindowOpenOptions<CraftWindowTab, CraftWindowTabInitOptions>>): void {
        super.open(options);
        // Cooldowns can expire while the window is closed.
        this.craftService.update();
    }
}
