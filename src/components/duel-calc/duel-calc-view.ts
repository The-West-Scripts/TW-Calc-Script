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
        this.calcMaxDuelLevel();
        this.calcExperience();
    }

    getMainDiv(): JQuery {
        const content = $('<div></div>');
        content.append(this.getMaxDuelLevelCalculatorContent());
        content.append(this.getMotivationCalculatorContent());

        return content;
    }

    private calcMaxDuelLevel: () => void = () => undefined;
    private calcExperience: () => void = () => undefined;

    private getMaxDuelLevelCalculatorContent(): HTMLElement {
        const groupFrameContent = this.window.$(`<div><div><h4>${this.language.getTranslation(63)}</h4></div></div>`);

        const minDuelLevelOutput = $(`<span style="font-weight: bold"></span>`);
        const maxDuelLevelOutput = $(`<span style="font-weight: bold"></span>`);
        const duelLevelInput = new this.window.west.gui.Textfield()
            .setId('TWCalc_DuelLevel')
            .setWidth(100)
            .setLabel(this.language.getTranslation(66))
            .setValue(this.window.Character.duelLevel.toString());

        this.calcMaxDuelLevel = getMaxDuelLevelFunction(duelLevelInput, maxDuelLevelOutput, minDuelLevelOutput);
        duelLevelInput.addKeyUpListener(this.calcMaxDuelLevel);

        groupFrameContent.append(duelLevelInput.getMainDiv());
        groupFrameContent.append(
            $(`<div><span>${this.language.getTranslation(69)}:&nbsp;</span></div>`).append(minDuelLevelOutput),
        );
        groupFrameContent.append(
            $(`<div><span>${this.language.getTranslation(68)}:&nbsp;</span></div>`).append(maxDuelLevelOutput),
        );

        return new this.window.west.gui.Groupframe().appendToContentPane(groupFrameContent).getMainDiv();
    }

    private getMotivationCalculatorContent(): HTMLElement {
        const groupFrameContent = this.window.$(`<div><div><h4>${this.language.getTranslation(64)}</h4></div></div>`);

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

        const duelMotivation = this.window.Character.duelMotivation;
        const motivationInput = new this.window.west.gui.Textfield()
            .setId('TWCalc_DuelLevelMotivation')
            .setWidth(100)
            .setLabel(`<img alt="" src="images/job/motivation.png"> ${this.language.getTranslation(71)}`)
            .onlyNumeric()
            // 0 until the game loads it with the duel or saloon window
            .setValue(Math.round((duelMotivation || 1) * 100));

        const output = $(`<div style="margin-top: 16px"></div>`);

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

        groupFrameContent.append($(`<div></div>`).append(duelLevelInput1.getMainDiv()));
        groupFrameContent.append($(`<div></div>`).append(duelLevelInput2.getMainDiv()));
        groupFrameContent.append($(`<div></div>`).append(motivationInput.getMainDiv()));
        groupFrameContent.append($(`<div></div>`).append(calcButton));
        groupFrameContent.append($(`<div></div>`).append(output));

        return new this.window.west.gui.Groupframe().appendToContentPane(groupFrameContent).getMainDiv();
    }
}

export function getMaxDuelLevelFunction(
    duelLevelInput: tw2gui.Textfield,
    maxDuelLevelOutput: JQuery,
    minDuelLevelOutput: JQuery,
): () => void {
    return function () {
        const level = Number(duelLevelInput.getValue());

        // integer factors, because e.g. 21 / 1.4 is 15.000000000000002 and would be rounded up to 16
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

        const experience = (7 * duelLevel2 - 5 * duelLevel1 + 5) * (motivation / 100);
        const gained = Math.round(experience) * 3;
        const lost = Math.round(experience / 3);

        const victory = formatTranslation(escapeHtml(language.getTranslation(265)), {
            xp: `<b>${gained}</b>`,
            duelXp: `<b>${Math.round(experience)}</b>`,
        });
        const defeat = formatTranslation(escapeHtml(language.getTranslation(266)), { duelXp: `<b>${lost}</b>` });
        duelExperienceOutput.html(`<div>${victory}</div><div>${defeat}</div>`);
    };
}
