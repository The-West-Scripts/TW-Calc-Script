import { CatchErrors } from '../error-tracker/catch-errors';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { Language } from '../language/language';
import { LocalSettingsExporter } from './local-settings-exporter';
import { Logger } from '../logger/logger';
import { TheWestWindow, tw2gui } from '../../@types/the-west';
import { TW2Window } from '../tw2-window/tw2-window';
import { TW2WindowOpenOptions, TW2WindowView } from '../tw2-window/tw2-window.types';

export class LocalSettingsExporterWindow extends TW2Window {
    constructor(
        readonly window: TheWestWindow,
        private readonly texts: Language, // the inherited language can be null
        logger: Logger,
        public readonly errorTracker: ErrorTracker,
        private readonly localSettingsExporter: LocalSettingsExporter,
    ) {
        super('TWCalcSettingImporter', errorTracker, window, texts, logger, {
            title: { type: 'translation', translation: 225 },
        });

        this.addView(this.getExportView());
        this.addView(this.getImportView());
    }

    @CatchErrors('SettingsManagerWindow.open')
    open(options?: Partial<TW2WindowOpenOptions<string>>): void {
        super.open(options);
    }

    private getExportView(): TW2WindowView<string> {
        return {
            key: 'Export',
            title: { type: 'translation', translation: 236 },
            loader: false,
            getMainDiv: (): JQuery => {
                const exportable = this.localSettingsExporter.getSerializedExportableSettings();
                const textarea = new this.window.west.gui.Textarea()
                    .setHeight(260)
                    .setWidth(650)
                    .setReadonly()
                    .setContent(exportable);

                return $(`<div></div>`)
                    .append(`<div>${this.texts.getTranslation(237)}</div>`)
                    .append(textarea.getMainDiv());
            },
        };
    }

    private getImportView(): TW2WindowView<string> {
        return {
            key: 'Import',
            title: { type: 'translation', translation: 211 },
            loader: false,
            getMainDiv: (): JQuery => {
                const textarea = new this.window.west.gui.Textarea().setHeight(260).setWidth(650);
                const submitButton = new this.window.west.gui.Button()
                    .setCaption(this.texts.getTranslation(211))
                    .click(() => this.importSettings(textarea));

                return $(`<div></div>`)
                    .append(`<div>${this.texts.getTranslation(238)}</div>`)
                    .append(textarea.getMainDiv())
                    .append($('<div style="text-align: right"></div>').append(submitButton.getMainDiv()));
            },
        };
    }

    private importSettings(textarea: tw2gui.Textarea) {
        new this.window.west.gui.Dialog(this.texts.getTranslation(225), this.texts.getTranslation(235))
            .addButton('ok', () => {
                if (!this.localSettingsExporter.setSettings(textarea.getContent())) return;
                setTimeout(() => this.window.location.reload(), 1000);
            })
            .addButton('cancel')
            .show();
    }
}
