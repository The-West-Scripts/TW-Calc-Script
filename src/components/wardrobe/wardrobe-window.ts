import { ErrorTracker } from '../error-tracker/error-tracker';
import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { OwnCalcView } from './own-calc-view';
import { TheWestWindow } from '../../@types/the-west';
import { TW2Window } from '../tw2-window/tw2-window';
import { WardrobeView } from './wardrobe-view';
import { WardrobeWindowTab } from './wardrobe-window.types';

export class WardrobeWindow extends TW2Window<WardrobeWindowTab> {
    constructor(
        window: TheWestWindow,
        errorTracker: ErrorTracker,
        language: Language,
        logger: Logger,
        wardrobeView: WardrobeView,
        ownCalcView: OwnCalcView,
    ) {
        super('TWCalcWardrobe', errorTracker, window, language, logger, {
            title: { type: 'translation', translation: 170 },
            // Fit two rows of five 61px inventory tiles between the header and Equip All.
            size: { width: 398, height: 340 },
            fitContent: true,
        });
        this.addView(wardrobeView.getTW2WindowView());
        this.addView(ownCalcView.getTW2WindowView());
    }
}
