import { BattleCalc } from './battle-calc';
import { BattleCalcInput, BattleCalcViewInput } from './battle-calc.types';
import { CatchErrors } from '../error-tracker/catch-errors';
import { Component } from '../component.types';
import { Config } from '../config/config';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { getBattleResults, updateBattleResults } from './battle-results';
import { getCheckboxRow } from '../tw2-window/checkbox-row';
import { inject, singleton } from 'tsyringe';
import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { Storage } from '../storage/storage';
import { StorageKey } from '../storage/storage.types';
import { TheWestWindow } from '../../@types/the-west';
import { TW2WindowTranslation, TW2WindowView } from '../tw2-window/tw2-window.types';
import { WestCalcWindowTab } from '../west-calc/west-calc-window.types';

// Native text fields and combo boxes add different caps to their content width.
const controlWidth = 176;
const textWidth = controlWidth - 20;
const comboWidth = controlWidth - 33;
const damageWidth = (controlWidth - 16) / 2 - 20;

@singleton()
export class BattleCalcView implements TW2WindowView<WestCalcWindowTab>, Component {
    key = WestCalcWindowTab.BattleCalc;
    title: TW2WindowTranslation = {
        type: 'translation',
        translation: 214,
    };

    constructor(
        @inject('window') private readonly window: TheWestWindow,
        private readonly language: Language,
        private readonly storage: Storage,
        private readonly config: Config,
        private readonly battleCalc: BattleCalc,
        private readonly logger: Logger,
        public readonly errorTracker: ErrorTracker,
    ) {}

    @CatchErrors('BattleCalcView.calculate')
    private calculate(): void {
        // A tab opened before the core loads shows a message instead of result fields.
        const battleCalcDiv = this.window.$('#BattleCalc');
        if (!battleCalcDiv.length) {
            return;
        }

        // Group the flat form values into the skill, weapon and bonus inputs expected by the core.
        const {
            charClass,
            premium,
            level,
            health,
            leadership,
            pitfall,
            hide,
            dodge,
            aim,
            mapPosition,
            charTower,
            damageBonus,
            dodgeBonus,
            resistanceBonus,
            hitBonus,
            weaponMax,
            weaponMin,
        } = this.getCachedInput();

        const input: BattleCalcInput = {
            charClass,
            premium,
            level,
            skills: {
                health,
                leadership,
                pitfall,
                hide,
                dodge,
                aim,
            },
            mapPosition,
            charTower,
            damage: [weaponMin, weaponMax],
            bonus: {
                attack: hitBonus,
                defense: dodgeBonus,
                resistance: resistanceBonus,
                damage: damageBonus,
            },
        };

        // Unlike the character tab, this simulation must not include equipped items.
        this.logger.log('calculating battle calc based on input...', input);
        const output = this.battleCalc.getInstance().coreCalc(input, false);
        this.logger.log('battle calc calculation finished', output);
        updateBattleResults(battleCalcDiv, output, this.language);
    }

    @CatchErrors('BattleCalcView.getCachedInput')
    private getCachedInput(): BattleCalcViewInput {
        // Older saved forms may be missing fields added in later versions.
        const defaultInput: BattleCalcViewInput = {
            health: 0,
            dodge: 0,
            hide: 0,
            aim: 0,
            pitfall: 0,
            leadership: 0,
            weaponMin: 50,
            weaponMax: 110,
            level: 1,
            charClass: 'greenhorn',
            mapPosition: 0,
            premium: false,
            charTower: false,
            hitBonus: 0,
            dodgeBonus: 0,
            resistanceBonus: 0,
            damageBonus: 0,
        };
        if (!this.storage.has(StorageKey.battleCalc)) {
            return defaultInput;
        }
        return Object.assign(defaultInput, this.storage.getObject<Partial<BattleCalcViewInput>>(StorageKey.battleCalc));
    }

    init(): void {
        this.calculate();
    }

    getMainDiv(): JQuery {
        const { west, $ } = this.window;
        // Reopening the tab can recover from a failed background load.
        if (!this.battleCalc.isAvailable()) {
            this.battleCalc.load();
            return $(`<div>${this.language.getTranslation(241)}</div>`);
        }

        // Give each group the same control column so labels can wrap independently.
        const inputs = $('<div></div>').css({ display: 'grid', gap: 4 });
        const addGroup = (title: number) => {
            const fields = $('<div></div>').css({
                display: 'grid',
                gridTemplateColumns: `minmax(0, 1fr) ${controlWidth}px`,
                alignItems: 'center',
                gap: '4px 8px',
                marginTop: 8,
            });
            const frame = new west.gui.Groupframe()
                .appendToContentPane($('<h4></h4>').text(this.language.getTranslation(title)))
                .appendToContentPane(fields);
            inputs.append(frame.getMainDiv());
            return fields;
        };

        const skillsFrame = addGroup(4);
        const skills = {
            health: this.language.getTranslation(29),
            dodge: this.language.getTranslation(8),
            hide: this.language.getTranslation(6),
            aim: this.language.getTranslation(9),
            pitfall: this.language.getTranslation(193),
            leadership: this.language.getTranslation(5),
        };

        // Each skill uses the same key for its saved value and its label target.
        Object.entries(skills).forEach(([key, label]) => {
            skillsFrame.append(
                $('<label></label>').attr('for', `TWCalc_Battle_${key}`).text(label),
                this.getNumericInput(key),
            );
        });

        // Keep both weapon damage limits in a single row.
        const characterFrame = addGroup(32);
        characterFrame.append(
            $('<label for="TWCalc_Battle_level"></label>').text(this.language.getTranslation(30)),
            this.getNumericInput('level'),
            $('<label for="TWCalc_Battle_weaponMin"></label>').text(this.language.getTranslation(201)),
            $('<div></div>')
                .css({ display: 'flex', alignItems: 'center', justifyContent: 'space-between' })
                .append(
                    this.getNumericInput('weaponMin', { width: damageWidth }),
                    ' - ',
                    this.getNumericInput('weaponMax', { width: damageWidth }),
                ),
        );

        // The core expects class identifiers rather than their translated names.
        const characterCombobox = new west.gui.Combobox<string>('TWCalc_Character').setWidth(comboWidth);
        characterFrame.append(
            $('<span></span>').text(this.language.getTranslation(46)),
            characterCombobox
                .addItem('greenhorn', this.language.getTranslation(38))
                .addItem('soldier', this.language.getTranslation(41))
                .addItem('worker', this.language.getTranslation(42))
                .addItem('duelist', this.language.getTranslation(39))
                .addItem('adventurer', this.language.getTranslation(40))
                .select(this.getCachedInputValue('charClass'))
                .addListener(this.onInputChange('charClass', () => characterCombobox.getValue()))
                .getMainDiv(),
        );

        // Position IDs distinguish fort locations that share the same displayed level.
        const placeCombobox = new west.gui.Combobox<number>('TWCalc_Place').setWidth(comboWidth);
        characterFrame.append(
            $('<span></span>').text(this.language.getTranslation(18)),
            placeCombobox
                .addItem(0, this.language.getTranslation(21))
                .addItem(10000, this.language.getTranslation(223))
                .addItem(10001, this.language.getTranslation(224))
                .addItem(100, this.language.getTranslation(22) + ' 0')
                .addItem(1, this.language.getTranslation(22) + ' 1')
                .addItem(2, this.language.getTranslation(22) + ' 2')
                .addItem(3, this.language.getTranslation(22) + ' 3')
                .addItem(4, this.language.getTranslation(22) + ' 4')
                .addItem(5, this.language.getTranslation(22) + ' 5')
                .addItem(1000, this.language.getTranslation(203) + ' 0')
                .addItem(11, this.language.getTranslation(203) + ' 1')
                .addItem(12, this.language.getTranslation(203) + ' 2')
                .addItem(13, this.language.getTranslation(203) + ' 3')
                .addItem(14, this.language.getTranslation(203) + ' 4')
                .addItem(15, this.language.getTranslation(203) + ' 5')
                .select(this.getCachedInputValue('mapPosition'))
                .addListener(this.onInputChange('mapPosition', () => placeCombobox.getValue()))
                .getMainDiv(),
        );

        const checkBoxes = {
            premium: this.language.getTranslation(2),
            charTower: this.language.getTranslation(20),
        };
        // Restore each switch before registering the callback that saves changes.
        Object.entries(checkBoxes).forEach(([key, label]) => {
            const checkBox = new west.gui.Checkbox('').setId(key).setSelected(this.getCachedInputValue(key));
            checkBox.setCallback(this.onInputChange(key, () => checkBox.isSelected()));
            characterFrame.append(getCheckboxRow($, checkBox, label).css({ gridColumn: '1 / -1', marginTop: 4 }));
        });

        const bonusesFrame = addGroup(202);
        const bonuses = {
            hitBonus: this.language.getTranslation(14),
            dodgeBonus: this.language.getTranslation(51),
            resistanceBonus: this.language.getTranslation(140),
            damageBonus: this.language.getTranslation(141),
        };

        // Unlike skill points, each bonus can include a fractional value.
        Object.entries(bonuses).forEach(([key, label]) => {
            bonusesFrame.append(
                $('<label></label>').attr('for', `TWCalc_Battle_${key}`).text(label),
                this.getNumericInput(key, { isIntegerOnly: false }),
            );
        });

        // Keep the results visible while the player scrolls through the inputs.
        return $('<div id="BattleCalc"></div>')
            .css({ display: 'grid', gridTemplateColumns: '54% 1fr', gap: 20, height: '100%' })
            .append(
                new west.gui.Scrollpane().appendContent(inputs).getMainDiv(),
                getBattleResults($, this.config, this.language).css({ alignSelf: 'start', margin: '15px 8px 0 0' }),
            );
    }

    private getNumericInput(
        key: string,
        { width = textWidth, isIntegerOnly = true }: { width?: number; isIntegerOnly?: boolean } = {},
    ): JQuery {
        const input = new this.window.west.gui.Textfield().setId(`TWCalc_Battle_${key}`);
        if (isIntegerOnly) input.onlyNumeric();

        return input
            .setWidth(width)
            .setValue(this.getCachedInputValue(key))
            .addKeyUpListener(
                this.onInputChange<number>(key, () => {
                    // Accept either decimal separator without passing a partial number to the core.
                    const value = Number(input.getValue().replace(/,/, '.'));
                    if ((isIntegerOnly && !Number.isInteger(value)) || !Number.isFinite(value)) {
                        return 0;
                    }
                    return value;
                }),
            )
            .getMainDiv();
    }

    private onInputChange<T extends string | boolean | number>(key: string, getValue: () => T) {
        return () => {
            // Calculation reads from storage, so save the changed field first.
            this.errorTracker.execute(() => {
                this.setCachedInputValue(key, getValue());
                this.calculate();
            });
        };
    }

    private getCachedInputValue<T>(key: string): T {
        const cachedInput: Record<string, any> = this.getCachedInput();
        if (!cachedInput) {
            throw new Error();
        }
        if (!(key in cachedInput)) {
            throw new Error(`key "${key}" does not exist on battle calc view input!`);
        }
        return cachedInput[key];
    }

    private setCachedInputValue<T extends string | boolean | number>(key: string, value: T) {
        const cachedInput: Record<string, any> = this.getCachedInput();
        if (!(key in cachedInput)) {
            throw new Error(`key "${key}" does not exist on battle calc view input!`);
        }
        cachedInput[key] = value;
        this.storage.setObject(StorageKey.battleCalc, cachedInput);
    }
}
