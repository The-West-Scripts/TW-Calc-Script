import { AlarmClock } from './alarm-clock';
import { AlarmClockAlarm } from './alarm-clock.types';
import { CatchErrors } from '../error-tracker/catch-errors';
import { Component } from '../component.types';
import { Config } from '../config/config';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { escapeHtml } from '../../utils/escape-html';
import { inject, singleton } from 'tsyringe';
import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { Storage } from '../storage/storage';
import { StorageKey } from '../storage/storage.types';
import { TheWestWindow, tw2gui } from '../../@types/the-west';
import { TW2WindowTranslation, TW2WindowView } from '../tw2-window/tw2-window.types';
import { WestCalcWindowTab } from '../west-calc/west-calc-window.types';

@singleton()
export class NotepadView implements TW2WindowView<WestCalcWindowTab>, Component {
    key = WestCalcWindowTab.Notepad;
    title: TW2WindowTranslation = {
        type: 'translation',
        translation: 210,
    };

    constructor(
        @inject('window') private readonly window: TheWestWindow,
        private readonly language: Language,
        private readonly config: Config,
        private readonly storage: Storage,
        private readonly logger: Logger,
        private readonly alarmClock: AlarmClock,
        public readonly errorTracker: ErrorTracker,
    ) {}

    @CatchErrors('NotepadView.clearNotes')
    private clearNotes(notepad: tw2gui.Textarea): void {
        // Keep both the editor and its autosaved copy until the player confirms.
        new this.window.west.gui.Dialog(
            `${this.language.getTranslation(210)}: ${this.language.getTranslation(35)}`,
            this.language.getTranslation(123),
        )
            .addButton('ok', () => {
                this.storage.remove(StorageKey.notepad);
                notepad.setContent('');
                this.window.MessageSuccess(this.language.getTranslation(89)).show();
            })
            .addButton('cancel')
            .show();
    }

    @CatchErrors('NotepadView.saveNotes')
    private saveNotes(notepad: tw2gui.Textarea): void {
        this.storage.setString(StorageKey.notepad, notepad.getContent());
        this.window.MessageSuccess(this.language.getTranslation(88)).show();
    }

    @CatchErrors('NotepadView.setAlarmClock')
    private setAlarmClock(dateInput: tw2gui.Textfield, timeInput: tw2gui.Textfield): void {
        const { west, MessageSuccess, MessageError } = this.window;
        const date = dateInput.getValue();
        const time = timeInput.getValue();

        // Validate the schedule before asking for a caption.
        if (!date.length) {
            return MessageError(this.language.getTranslation(230)).show();
        }
        if (!time.length) {
            return MessageError(this.language.getTranslation(231)).show();
        }
        if (this.alarmClock.isExpired(date, time)) {
            return MessageError(this.language.getTranslation(232)).show();
        }

        // Canceling the caption dialog leaves the previous alarm intact.
        const caption = new west.gui.Textarea().setWidth(480).setHeight(120);
        new west.gui.Dialog(this.language.getTranslation(93), caption.getMainDiv())
            .addButton('ok', () => {
                const alarm: AlarmClockAlarm = {
                    date,
                    time,
                    caption: caption.getContent(),
                };
                this.storage.setObject<AlarmClockAlarm>(StorageKey.alarmClock, alarm);
                this.logger.log('alarm clock set ', alarm);
                MessageSuccess(this.language.getTranslation(96)).show();
            })
            .addButton(this.language.getTranslation(92))
            .show();
    }

    getMainDiv(): JQuery {
        const { west, $ } = this.window;

        const textarea = new west.gui.Textarea().setContent(this.storage.getString(StorageKey.notepad, ''));
        const editor = textarea.getMainDiv().css({ display: 'flex', flex: 1, minHeight: 0 });
        editor.find('.tw2gui_textarea_wrapper').css('flex', 1);
        editor.find('textarea').css({ width: '100%', height: '100%' });

        // A tab switch discards the textarea, so persist changes as the player types.
        editor.on(
            'input',
            this.errorTracker.catchErrors(() => this.storage.setString(StorageKey.notepad, textarea.getContent())),
        );
        const leftActions = $('<div></div>').css({ display: 'flex', alignItems: 'center', gap: 4 });
        const rightActions = leftActions.clone();

        leftActions.append(
            new west.gui.Button()
                .setCaption(this.language.getTranslation(36))
                .click(() => this.saveNotes(textarea))
                .getMainDiv(),
        );
        leftActions.append(
            new west.gui.Button()
                .setCaption(this.language.getTranslation(35))
                .click(() => this.clearNotes(textarea))
                .getMainDiv(),
        );

        // Restore the scheduled date and time when the player revisits the notepad.
        const datetime = this.storage.getObject<AlarmClockAlarm>(StorageKey.alarmClock, {
            date: '',
            time: '',
            caption: '',
        });
        const alarmClockDateInput = new west.gui.Textfield()
            .setValue(datetime.date)
            .setLabel(
                `<img src="${this.config.cdn}/images/icons/clock.png" width="20" height="20" alt="${escapeHtml(this.language.getTranslation(94))}" />`,
            );
        const alarmClockTimeInput = new west.gui.Textfield().setValue(datetime.time);
        rightActions.append(changeInput(alarmClockDateInput.getMainDiv(), 'date'));
        rightActions.append(changeInput(alarmClockTimeInput.getMainDiv(), 'time'));
        rightActions.append(
            new west.gui.Button()
                .setCaption(this.language.getTranslation(37))
                .click(() => this.setAlarmClock(alarmClockDateInput, alarmClockTimeInput))
                .getMainDiv(),
        );

        const actions = $('<div></div>')
            .css({ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 })
            .append(leftActions, rightActions);
        return $('<div></div>')
            .css({ display: 'flex', flexDirection: 'column', height: '100%', gap: 6 })
            .append(actions, editor);
    }
}

function changeInput(element: JQuery, inputType: 'time' | 'date'): JQuery {
    // Keep the game's field wrapper while enabling the browser's native picker.
    element.find('input').attr('type', inputType);
    return element;
}
