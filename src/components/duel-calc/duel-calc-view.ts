import { escapeHtml } from '../../utils/escape-html';
import { formatTranslation, Language } from '../language/language';
import { inject, singleton } from 'tsyringe';
import { TheWestWindow, tw2gui } from '../../@types/the-west';
import { TW2WindowTranslation, TW2WindowView } from '../tw2-window/tw2-window.types';
import { WestCalcWindowTab } from '../west-calc/west-calc-window.types';

@singleton()
export class DuelCalcView implements TW2WindowView<WestCalcWindowTab> {
    key = WestCalcWindowTab.DuelCalc;
    title: TW2WindowTranslation = {
        type: 'translation',
        translation: 215,
    };

    constructor(
        @inject('window') private readonly window: TheWestWindow,
        private readonly language: Language,
    ) {}

    init(): void {
        // Show results for the prefilled character values before the first edit.
        this.calcMaxDuelLevel();
        this.calcExperience();
    }

    getMainDiv(): JQuery {
        const { $, west } = this.window;
        const content = $('<div></div>')
            .css({ display: 'grid', gap: 10, padding: '4px 12px' })
            .append(this.getMaxDuelLevelCalculatorContent(), '<hr>', this.getMotivationCalculatorContent());
        return $(new west.gui.Scrollpane().appendContent(content).getMainDiv());
    }

    private calcMaxDuelLevel: () => void = () => undefined;
    private calcExperience: () => void = () => undefined;

    private getCalculator(title: number, fields: tw2gui.Textfield[], output: JQuery, button?: HTMLElement): JQuery {
        const { $ } = this.window;
        const body = $('<div></div>').css({
            display: 'grid',
            gridTemplateColumns: '45% minmax(0, 1fr)',
            gridAutoRows: 'minmax(30px, auto)',
            gap: '6px 24px',
            marginTop: 10,
        });
        // Keep each native field and its label together opposite the results.
        for (const field of fields) {
            body.append(
                field.getMainDiv().css({
                    gridColumn: 1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                }),
            );
        }
        // Only the experience calculator needs an explicit calculation button.
        if (button) {
            body.append($(button).css({ gridColumn: 1, justifySelf: 'end' }));
        }
        // Align both result lines with the first two input rows.
        body.append(
            output.css({
                display: 'grid',
                gridColumn: 2,
                gridRow: '1 / span 2',
                gridTemplateRows: 'subgrid',
                alignItems: 'center',
                font: '17px/20px "Times New Roman", serif',
                fontVariantNumeric: 'tabular-nums',
                color: '#482d17',
            }),
        );
        return $('<div></div>').append($('<h4></h4>').text(this.language.getTranslation(title)), body);
    }

    private getMaxDuelLevelCalculatorContent(): JQuery {
        const minDuelLevelOutput = $('<b></b>');
        const maxDuelLevelOutput = $('<b></b>');
        const duelLevelInput = new this.window.west.gui.Textfield()
            .setId('TWCalc_DuelLevel')
            .setWidth(100)
            .setLabel(this.language.getTranslation(66))
            .setValue(this.window.Character.duelLevel.toString());

        // The initial render and subsequent edits use the same rounding rules.
        this.calcMaxDuelLevel = getMaxDuelLevelFunction(duelLevelInput, maxDuelLevelOutput, minDuelLevelOutput);
        duelLevelInput.addKeyUpListener(this.calcMaxDuelLevel);

        const output = $('<div></div>')
            .css({ gridTemplateColumns: 'auto max-content', justifyContent: 'start', columnGap: 12 })
            .append(
                $('<span></span>').text(this.language.getTranslation(69)),
                minDuelLevelOutput,
                $('<span></span>').text(this.language.getTranslation(68)),
                maxDuelLevelOutput,
            );
        return this.getCalculator(63, [duelLevelInput], output);
    }

    private getMotivationCalculatorContent(): JQuery {
        // Start with the player's level and an opponent ten levels higher.
        const duelLevelInput1 = new this.window.west.gui.Textfield()
            .setId('TWCalc_DuelLevel1')
            .setWidth(100)
            .setLabel(this.language.getTranslation(66))
            .onlyNumeric()
            .setValue(this.window.Character.duelLevel.toString());

        const duelLevelInput2 = new this.window.west.gui.Textfield()
            .setId('TWCalc_DuelLevel2')
            .setWidth(100)
            .setLabel(this.language.getTranslation(70))
            .onlyNumeric()
            .setValue(this.window.Character.duelLevel + 10);

        // Until the duel or saloon window loads motivation, the game supplies zero.
        const duelMotivation = this.window.Character.duelMotivation;
        const motivationInput = new this.window.west.gui.Textfield()
            .setId('TWCalc_DuelLevelMotivation')
            .setWidth(100)
            .setLabel(
                `<img alt="" src="images/job/motivation.png" style="vertical-align: middle"> ${this.language.getTranslation(71)}`,
            )
            .onlyNumeric()
            .setValue(Math.round((duelMotivation || 1) * 100));

        const output = $('<div></div>');

        this.calcExperience = getDuelExperienceFunction(
            duelLevelInput1,
            duelLevelInput2,
            motivationInput,
            output,
            this.language,
        );

        const calcButton = new this.window.west.gui.Button()
            .setCaption(this.language.getTranslation(67))
            .click(this.calcExperience)
            .getMainDiv();

        return this.getCalculator(64, [duelLevelInput1, duelLevelInput2, motivationInput], output, calcButton);
    }
}

export function getMaxDuelLevelFunction(
    duelLevelInput: tw2gui.Textfield,
    maxDuelLevelOutput: JQuery,
    minDuelLevelOutput: JQuery,
): () => void {
    return function () {
        const level = Number(duelLevelInput.getValue());

        // Integer factors avoid rounding 21 / 1.4 up to 16 instead of 15.
        maxDuelLevelOutput.html(Math.floor((level * 14) / 10).toString());
        minDuelLevelOutput.html(Math.ceil((level * 10) / 14).toString());
    };
}

export function getDuelExperienceFunction(
    duelLevelInput1: tw2gui.Textfield,
    duelLevelInput2: tw2gui.Textfield,
    motivationInput: tw2gui.Textfield,
    duelExperienceOutput: JQuery,
    language: Language,
): () => void {
    return function () {
        const duelLevel1 = Number(duelLevelInput1.getValue());
        const duelLevel2 = Number(duelLevelInput2.getValue());
        const motivation = Number(motivationInput.getValue());

        // Victory triples rounded duel XP, but defeat divides before rounding.
        const experience = (7 * duelLevel2 - 5 * duelLevel1 + 5) * (motivation / 100);
        const duelXp = Math.round(experience);
        const gained = duelXp * 3;
        const lost = Math.round(experience / 3);

        // Escape the translated text before inserting the bold numeric values.
        const victory = formatTranslation(escapeHtml(language.getTranslation(265)), {
            xp: `<b>${gained}</b>`,
            duelXp: `<b>${duelXp}</b>`,
        });
        const defeat = formatTranslation(escapeHtml(language.getTranslation(266)), { duelXp: `<b>${lost}</b>` });
        duelExperienceOutput.html(`<div>${victory}</div><div>${defeat}</div>`);
    };
}
