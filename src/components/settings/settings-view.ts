import { automaticLanguage, Language } from '../language/language';
import { Config } from '../config/config';
import { DuelBarPosition } from '../duel-bar/duel-bar.types';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { getCheckboxRow } from '../tw2-window/checkbox-row';
import { inject, singleton } from 'tsyringe';
import { isBooleanSetting, isComboboxSetting, Settings } from './settings';
import { LocalSettingsExporter } from './local-settings-exporter';
import { LocalSettingsExporterWindow } from './local-settings-exporter-window';
import { Logger } from '../logger/logger';
import { NearestJobs } from '../nearest-jobs/nearest-jobs';
import { NearestJobsBarPosition } from '../nearest-jobs/nearest-jobs.types';
import { SettingAppearance, SettingBoolean, SettingController, SettingNumber, SettingString } from './settings.types';
import { TheWestWindow } from '../../@types/the-west';
import { TW2WindowTranslation, TW2WindowView } from '../tw2-window/tw2-window.types';
import { WestCalcWindowTab } from '../west-calc/west-calc-window.types';

@singleton()
export class SettingsView implements TW2WindowView<WestCalcWindowTab> {
    key = WestCalcWindowTab.Settings;
    title: TW2WindowTranslation = {
        type: 'translation',
        translation: 216,
    };

    private readonly settingsImporterWindow: LocalSettingsExporterWindow;

    constructor(
        @inject('window') private readonly window: TheWestWindow,
        private readonly language: Language,
        private readonly settings: Settings,
        private readonly nearestJobs: NearestJobs,
        private readonly errorTracker: ErrorTracker,
        private readonly config: Config,
        logger: Logger,
        localSettingsExporter: LocalSettingsExporter,
    ) {
        this.settingsImporterWindow = new LocalSettingsExporterWindow(
            window,
            language,
            logger,
            errorTracker,
            localSettingsExporter,
        );
    }

    getMainDiv(): JQuery {
        // Both columns save through the same list so changing one control preserves the others.
        const { west, $ } = this.window;
        const elements: Array<SettingController> = [];
        const save = () => this.settings.save(elements);
        const options = $('<div></div>').css({ display: 'grid', gap: 6 });
        const selectors = $('<div></div>').css({ display: 'grid', gap: 6, marginTop: 4 });

        // Register one native control for each preference in display order.
        for (const appearance of this.getOptions()) {
            // Boolean settings use the game's labeled checkbox row.
            if (isBooleanSetting(appearance)) {
                const { translation, name } = appearance;
                const checkbox = new west.gui.Checkbox('')
                    .setId(`TWCalc_${name}`)
                    .setSelected(this.settings.get(name))
                    .setCallback(save);

                elements.push({ name, controller: checkbox });
                options.append(getCheckboxRow($, checkbox, translation).attr('id', `TWCalc_Settings_${name}`));
                continue;
            }

            // Keep numeric bar positions and string locales in their original types.
            if (!isComboboxSetting(appearance)) continue;
            const { behaviour, translation, name } = appearance;
            const combobox = new west.gui.Combobox<number | string>(`TWCalc_${name}`).setWidth(185);

            // Pair each stored value with its translated label before restoring the selection.
            for (const option of behaviour.options) {
                combobox.addItem(option.value, option.translation);
            }

            // Display automatic selection for a retired language without saving during setup.
            const saved = this.settings.get(name);
            const unknownPack =
                name === SettingString.LanguagePack && !behaviour.options.some(option => option.value === saved);
            combobox.select(unknownPack ? automaticLanguage : saved);
            combobox.addListener(save);
            elements.push({ name, controller: combobox });

            // Keep the row addressable from the settings shortcuts on the bars.
            selectors.append(
                $(`<div id="TWCalc_Settings_${name}"></div>`)
                    .css({ display: 'flex', flexDirection: 'column', gap: 4 })
                    .append($('<b></b>').text(translation), combobox.getMainDiv()),
            );
        }

        // These actions open separate dialogs and do not contribute saved values.
        const actions = $('<div></div>')
            .css({ display: 'flex', flexWrap: 'wrap', gap: 6 })
            .append(
                new west.gui.Button()
                    .setCaption(this.language.getTranslation(152))
                    .click(() => this.nearestJobs.dialog.open())
                    .getMainDiv(),
            )
            .append(
                new west.gui.Button()
                    .setCaption(this.language.getTranslation(225))
                    .click(() => this.settingsImporterWindow.open())
                    .getMainDiv(),
            )
            .append(
                new west.gui.Button()
                    .setCaption(this.language.getTranslation(239))
                    .click(() => this.errorTracker.open())
                    .getMainDiv(),
            );

        // Let longer translations scroll with the controls rather than clipping the footer.
        const controls = $('<div></div>')
            .css({ display: 'grid', gridTemplateColumns: '1fr 218px', gap: 16, alignItems: 'start' })
            .append(options, selectors);
        const mainDiv = $('<div></div>')
            .css({ display: 'grid', gap: 16, padding: 8 })
            .append(
                controls,
                `<div>${this.language.getTranslation(218)}<b> (F5)</b></div>`,
                '<hr>',
                actions,
                `<div>${this.language.getTranslation(250)} <b>${this.language.getTranslator()}</b>. ${this.language.getTranslation(251)}: <b>v${this.config.version}</b></div>`,
            );
        return $(new west.gui.Scrollpane().appendContent(mainDiv).getMainDiv());
    }

    private getOptions(): Array<SettingAppearance> {
        return [
            {
                name: SettingBoolean.Wardrobe,
                translation: this.language.getTranslation(175),
                behaviour: { type: 'checkbox' },
            },
            {
                name: SettingBoolean.MenuCraftButton,
                translation: this.language.getTranslation(153),
                behaviour: { type: 'checkbox' },
            },
            {
                name: SettingBoolean.TransferFeeCalc,
                translation: this.language.getTranslation(108),
                behaviour: { type: 'checkbox' },
            },
            {
                name: SettingBoolean.XpHpEnergyCalc,
                translation: this.language.getTranslation(109),
                behaviour: { type: 'checkbox' },
            },
            {
                name: SettingBoolean.WestCalc,
                translation: this.language.getTranslation(184),
                behaviour: { type: 'checkbox' },
            },
            {
                name: SettingString.LanguagePack,
                translation: this.language.getTranslation(269),
                behaviour: {
                    type: 'combobox',
                    options: [
                        { value: automaticLanguage, translation: this.language.getTranslation(270) },
                        ...Array.from(this.config.languages, ([value, translation]) => ({ value, translation })),
                    ],
                },
            },
            {
                name: SettingNumber.NearestJobsBar,
                translation: this.language.getTranslation(185),
                behaviour: {
                    type: 'combobox',
                    options: [
                        {
                            value: NearestJobsBarPosition.downTransparent,
                            translation: `${this.language.getTranslation(187)} (${this.language.getTranslation(244)})`,
                        },
                        { value: NearestJobsBarPosition.down, translation: this.language.getTranslation(187) },
                        { value: NearestJobsBarPosition.up, translation: this.language.getTranslation(186) },
                        { value: NearestJobsBarPosition.right, translation: this.language.getTranslation(188) },
                        { value: NearestJobsBarPosition.hidden, translation: this.language.getTranslation(189) },
                    ],
                },
            },
            {
                name: SettingNumber.DuelBar,
                translation: this.language.getTranslation(191),
                behaviour: {
                    type: 'combobox',
                    options: [
                        { value: DuelBarPosition.up, translation: this.language.getTranslation(186) },
                        { value: DuelBarPosition.down, translation: this.language.getTranslation(187) },
                        { value: DuelBarPosition.hidden, translation: this.language.getTranslation(189) },
                    ],
                },
            },
        ];
    }
}
