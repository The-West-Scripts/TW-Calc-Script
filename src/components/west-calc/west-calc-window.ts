import { BattleCalcView } from '../battle-calc/battle-calc-view';
import { CharacterView } from '../battle-calc/character-view';
import { DuelCalcView } from '../duel-calc/duel-calc-view';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { ImporterView } from '../importer/importer-view';
import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { NotepadView } from '../notepad/notepad-view';
import { Setting } from '../settings/settings.types';
import { SettingsView } from '../settings/settings-view';
import { TheWestWindow } from '../../@types/the-west';
import { TombolaViewFactory } from '../tombola/tombola-view-factory';
import { TW2Window } from '../tw2-window/tw2-window';
import { TW2WindowOpenOptions } from '../tw2-window/tw2-window.types';
import { WestCalcWindowTab } from './west-calc-window.types';

export class WestCalcWindow extends TW2Window<WestCalcWindowTab> {
    constructor(
        window: TheWestWindow,
        errorTracker: ErrorTracker,
        language: Language,
        logger: Logger,
        notepadView: NotepadView,
        importerView: ImporterView,
        characterView: CharacterView,
        battleCalcView: BattleCalcView,
        duelCalcView: DuelCalcView,
        tombolaViewFactory: TombolaViewFactory,
        settingsView: SettingsView,
    ) {
        super('TWCalcWindow', errorTracker, window, language, logger, { title: 'The-West Calc', fitContent: true });

        // Registration order makes the notepad the default tab.
        this.addView(notepadView);
        this.addView(importerView);
        this.addView(characterView);
        this.addView(battleCalcView);
        this.addView(duelCalcView);
        this.addView(tombolaViewFactory.getWindowView());
        this.addView(settingsView);
    }

    open(options?: Partial<TW2WindowOpenOptions<WestCalcWindowTab>>): void {
        super.open(options);
        // The hosted importer replaces the tab contents with its own 680 x 360 frame.
        this.getMainDiv().find('#tab_import').css('margin', 0);
    }

    openSettings(highlight?: Setting): void {
        this.open({ tab: WestCalcWindowTab.Settings });

        // A shortcut from a bar points to its setting once the tab has rendered.
        if (!highlight) return;
        setTimeout(() => {
            this.getMainDiv()
                .find('#TWCalc_Settings_' + highlight)
                .css({
                    'background-color': 'rgb(255 255 0 / 0.5)',
                    'font-weight': 'bold',
                });
        });
    }
}
