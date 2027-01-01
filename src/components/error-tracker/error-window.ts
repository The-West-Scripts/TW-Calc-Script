import { Config } from '../config/config';
import { ErrorTracker } from './error-tracker';
import { escapeHtml } from '../../utils/escape-html';
import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { TheWestWindow } from '../../@types/the-west';
import { TW2Window } from '../tw2-window/tw2-window';

export class ErrorWindow extends TW2Window {
    constructor(
        window: TheWestWindow,
        errorTracker: ErrorTracker,
        logger: Logger,
        private config: Config,
        language: Language,
    ) {
        super('TWCalcError', errorTracker, window, language, logger, {
            title: { type: 'translation', translation: 256 },
            size: { width: 400, height: 360 },
        });
    }

    show(error: Error, component?: string): void {
        super.open();
        const { $ } = this.window;
        const div = this.window.$('<div></div>');

        // Keep reporting instructions separate from the error details the player can copy.
        const reportLink = $('<a target="_blank"></a>')
            .attr('href', this.config.discordUrl)
            .text(this.language.getTranslation(258));
        div.append(
            $('<p></p>')
                .text(this.language.getTranslation(257) + ' ')
                .append($('<b></b>').append(reportLink)),
            '<br /><hr><br />',
        );

        if (component) {
            div.append($(`<h2>${component}</h2>`));
        }

        div.append($(`<p><b>${error.name}</b>: ${escapeHtml(error.message)}</p>`));

        // Some browsers omit the stack, so reserve space for it only when available.
        if (error.stack) {
            const textarea = new this.window.west.gui.Textarea();
            textarea.setHeight(150);
            textarea.setWidth(325);
            textarea.setReadonly();
            textarea.setContent(error.stack);
            div.append(textarea.getMainDiv());
        }

        this.tw2win.appendToContentPane(div);
    }
}
