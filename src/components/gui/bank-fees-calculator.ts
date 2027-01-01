import { CatchErrors } from '../error-tracker/catch-errors';
import { Component } from '../component.types';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { inject, registry, singleton } from 'tsyringe';
import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { SettingBoolean } from '../settings/settings.types';
import { Settings } from '../settings/settings';
import { TheWestWindow } from '../../@types/the-west';

@singleton()
@registry([
    {
        token: 'timeout',
        useValue: 1000,
    },
])
export class BankFeesCalculator implements Component {
    private interval: number | undefined;

    constructor(
        @inject('window') private readonly window: TheWestWindow,
        private readonly language: Language,
        @inject('timeout') private readonly timeout: number,
        private readonly settings: Settings,
        private readonly logger: Logger,
        public readonly errorTracker: ErrorTracker,
    ) {}

    @CatchErrors<BankFeesCalculator>({
        component: 'BankFeesCalculator.inject',
        callback: object => {
            object.window.clearInterval(object.interval);
        },
    })
    private inject(): void {
        // The polling timer also runs when the game's bank window has no DOM.
        const { $, BankWindow, format_money } = this.window;
        if (BankWindow.DOM === '*') return;

        // Cache on the pane so reopening the bank redraws even the same amount.
        const amount = Math.max(Number($('#amount').val()), 0);
        const transferInfoDiv = $('div.bank-transfer-info .tw2gui_groupframe_content_pane', BankWindow.DOM);
        if (Number(transferInfoDiv.data('amount')) === amount) return;

        // Subtract the rounded fee so the displayed amounts add up to the transfer.
        const { fee } = BankWindow.Transfer;
        const bankFee = Math.round((amount / 100) * fee);
        const transferredAmount = Math.round(amount - bankFee);
        this.logger.log('updating transfer fees...');
        transferInfoDiv.data('amount', amount);
        transferInfoDiv
            .empty()
            .append(
                `${this.language.getTranslation(105)}: ${fee}% ` +
                    `<span style="font-size: 9px">(${this.language.getTranslation(106)}: - $${format_money(bankFee)}, ` +
                    `${this.language.getTranslation(107)}: $${format_money(transferredAmount)})</span>`,
            );
    }

    init(): void {
        // Avoid polling the bank window when the player has disabled fee estimates.
        if (!this.settings.get(SettingBoolean.TransferFeeCalc)) return;
        this.logger.log('initializing transfer fees calculator...');
        this.interval = this.window.setInterval(this.inject.bind(this), this.timeout);
    }
}
