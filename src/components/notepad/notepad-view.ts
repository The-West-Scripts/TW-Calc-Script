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
        const caption = new west.gui.Textarea().setWidth(480).setHeight(120);
        const date = dateInput.getValue();
        const time = timeInput.getValue();

        if (!date.length) {
            return MessageError(this.language.getTranslation(230)).show();
        } else if (!time.length) {
            return MessageError(this.language.getTranslation(231)).show();
        } else if (this.alarmClock.getDate(date, time) <= Date.now() - 60 * 1000) {
            return MessageError(this.language.getTranslation(232)).show();
        }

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
        // save while typing, the textarea is thrown away on a tab switch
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

        const datetime = this.storage.getObject<AlarmClockAlarm>(StorageKey.alarmClock, {
            date: '',
            time: '',
            caption: '',
        }); // yyyy-mm-dd hh:mm:ss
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
    // find an input and change its type
    element.find('input').attr('type', inputType);
    // return original element
    return element;
}
