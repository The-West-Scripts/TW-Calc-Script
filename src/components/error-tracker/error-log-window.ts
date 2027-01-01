import { ErrorTracker } from './error-tracker';
import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { TheWestWindow } from '../../@types/the-west';
import { TW2Window } from '../tw2-window/tw2-window';

export class ErrorLogWindow extends TW2Window {
    constructor(window: TheWestWindow, errorTracker: ErrorTracker, logger: Logger, language: Language) {
        super('TWCalcErrorLog', errorTracker, window, language, logger, {
            title: { type: 'translation', translation: 239 },
        });
    }

    show(log: Array<Error>): void {
        super.open();
        const div = this.window.$('<div></div>');
        const textarea = new this.window.west.gui.Textarea();

        textarea.setHeight(355);
        textarea.setWidth(675);
        textarea.setReadonly();
        // Show recent errors first without changing the tracker's chronological log.
        textarea.setContent(
            [...log]
                .reverse()
                .map(err => {
                    const row: Array<string> = [err.name];
                    if (err.message.length) {
                        row.push(err.message);
                    }
                    if (err.stack) {
                        row.push(err.stack);
                    }
                    return row.join('| ');
                })
                .join('\n'),
        );

        div.append(textarea.getMainDiv());

        this.tw2win.appendToContentPane(div);
    }
}
