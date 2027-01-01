import { CatchErrors } from '../error-tracker/catch-errors';
import { Component } from '../component.types';
import { Config } from '../config/config';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { escapeHtml } from '../../utils/escape-html';
import { formatTranslation, Language } from '../language/language';
import { inject, singleton } from 'tsyringe';
import { Logger } from '../logger/logger';
import { Storage } from '../storage/storage';
import { StorageKey } from '../storage/storage.types';
import { TheWestWindow } from '../../@types/the-west';
import { twCalcLink } from '../../utils/tw-calc-link';

@singleton()
export class Birthday implements Component {
    private readonly date: Date;

    constructor(
        @inject('window') private window: TheWestWindow,
        private config: Config,
        private storage: Storage,
        private logger: Logger,
        private readonly language: Language,
        public readonly errorTracker: ErrorTracker,
    ) {
        this.date = new Date(config.birthday.date);
    }

    @CatchErrors('Birthday.init')
    init(): void {
        // Show at most one greeting each year, even if the player reloads the game.
        if (!this.config.birthday.enabled || this.isSeen() || !this.isBirthdayToday()) {
            return;
        }

        this.logger.log(`it's TW-Calc birthday today!`);
        this.showBirthdayDialog();
    }

    private isSeen(): boolean {
        return (
            this.storage.has(StorageKey.birthday) &&
            this.storage.getNumber(StorageKey.birthday) === new Date().getFullYear()
        );
    }

    private isBirthdayToday(): boolean {
        const date = new Date();
        return date.getMonth() === this.date.getMonth() && date.getDate() === this.date.getDate();
    }

    private showBirthdayDialog(): void {
        // Both dialog actions acknowledge the anniversary for the current year.
        const thisYear = new Date().getFullYear();
        const age = thisYear - this.date.getFullYear();

        new this.window.west.gui.Dialog()
            .setTitle(formatTranslation(this.language.getTranslation(259), { age }))
            .setText(
                `<div style="display: flex; flex-direction: column; padding: 8px; align-items: center">
                    <div style="padding: 8px">
                        <img alt="" src="${this.config.cdn}/images/items/yield/5_year_cake.png?1">
                    </div>
                    <div style="padding: 8px; font-size: 16px; text-align: center">
                        <div>
                            ${escapeHtml(this.language.getTranslation(260))}<br />
                            ${escapeHtml(this.language.getTranslation(261))}
                        </div>
                        <div style="margin: 24px; font-size: 28px; font-weight: bold; font-family: Georgia, 'Times New Roman';">${escapeHtml(this.language.getTranslation(262))}</div>
                        <form action="https://www.paypal.com/cgi-bin/webscr" method="post" target="_top"><input type="hidden" name="cmd" value="_s-xclick"><input type="hidden" name="hosted_button_id" value="LRG4X3PGMYHZY"><input type="image" src="https://www.paypalobjects.com/en_US/i/btn/btn_donate_LG.gif" border="0" name="submit" alt="${escapeHtml(this.language.getTranslation(263))}"><img alt="" border="0" src="https://www.paypalobjects.com/en_US/i/scr/pixel.gif" width="1" height="1"></form>
                    </div>
                </div>`,
            )
            .addButton(this.language.getTranslation(264), () => {
                this.storage.setNumber(StorageKey.birthday, thisYear);
                this.window.open(twCalcLink(this.config.website, 'birthday'));
            })
            .addButton(this.language.getTranslation(162), () => {
                this.storage.setNumber(StorageKey.birthday, thisYear);
            })
            .show();
    }
}
