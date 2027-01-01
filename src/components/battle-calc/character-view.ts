import { BattleCalc } from './battle-calc';
import { BattleCalcInput } from './battle-calc.types';
import { Config } from '../config/config';
import { getBattleResults, updateBattleResults } from './battle-results';
import { inject, singleton } from 'tsyringe';
import { Language } from '../language/language';
import { SkillKey, TheWestWindow } from '../../@types/the-west';
import { TW2WindowTranslation, TW2WindowView } from '../tw2-window/tw2-window.types';
import { WestCalcWindowTab } from '../west-calc/west-calc-window.types';

@singleton()
export class CharacterView implements TW2WindowView<WestCalcWindowTab> {
    key = WestCalcWindowTab.Character;
    title: TW2WindowTranslation = {
        type: 'translation',
        translation: 212,
    };

    constructor(
        @inject('window') private readonly window: TheWestWindow,
        private readonly config: Config,
        private readonly language: Language,
        private readonly battleCalc: BattleCalc,
    ) {}

    init(): void {
        // The loading message has no result fields to update.
        const { Character, Premium, CharacterSkills } = this.window;
        const battleCalcDiv = this.window.$('#BattleCalcCharacterView');
        if (!battleCalcDiv.length) {
            return;
        }

        // Use the player's actual skills and let the core supply equipment bonuses.
        const input: BattleCalcInput = {
            charClass: Character.charClass,
            premium: Premium.hasBonus('character'),
            level: Character.level,
            skills: {
                health: CharacterSkills.skills.health.getPointsWithBonus(),
                leadership: CharacterSkills.skills.leadership.getPointsWithBonus(),
                pitfall: CharacterSkills.skills.pitfall.getPointsWithBonus(),
                hide: CharacterSkills.skills.hide.getPointsWithBonus(),
                dodge: CharacterSkills.skills.dodge.getPointsWithBonus(),
                aim: CharacterSkills.skills.aim.getPointsWithBonus(),
            },
            mapPosition: 0,
            charTower: false,
            damage: [0, 0],
            bonus: {
                attack: 0,
                defense: 0,
                resistance: 0,
                damage: 0,
            },
        };

        updateBattleResults(battleCalcDiv, this.battleCalc.getInstance().coreCalc(input, true), this.language);
    }

    getMainDiv(): JQuery {
        const { $, west, CharacterSkills } = this.window;
        // Reopening the tab can recover from a failed background load.
        if (!this.battleCalc.isAvailable()) {
            this.battleCalc.load();
            return $(`<div>${this.language.getTranslation(241)}</div>`);
        }

        const skills: Array<SkillKey> = ['health', 'dodge', 'hide', 'aim', 'pitfall', 'leadership'];
        const strip = $('<div></div>').css({
            display: 'grid',
            gridTemplateColumns: 'repeat(6, minmax(0, 1fr))',
            textAlign: 'center',
            overflowWrap: 'anywhere',
            gap: 6,
        });
        // Use the game's icon and localized name for each skill that affects the result.
        for (const key of skills) {
            const skill = CharacterSkills.skills[key];
            strip.append(
                $('<div></div>')
                    .css({ display: 'grid', justifyItems: 'center', gap: 6 })
                    .append(skill.getSkillImage(), $('<span></span>').text(skill.name)),
            );
        }

        return $('<div id="BattleCalcCharacterView"></div>').append(
            new west.gui.Groupframe().appendToContentPane(strip).getMainDiv(),
            getBattleResults($, this.config, this.language).css('margin', '24px 16px 0'),
        );
    }
}
