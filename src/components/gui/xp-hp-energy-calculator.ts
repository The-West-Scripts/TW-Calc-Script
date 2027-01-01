import { CatchErrors } from '../error-tracker/catch-errors';
import { Component } from '../component.types';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { escapeHtml } from '../../utils/escape-html';
import { formatTranslation, Language } from '../language/language';
import { inject, registry, singleton } from 'tsyringe';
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
export class XpHpEnergyCalculator implements Component {
    private interval: number | undefined;

    constructor(
        @inject('window') private readonly window: TheWestWindow,
        private readonly language: Language,
        @inject('timeout') private readonly timeout: number,
        private readonly settings: Settings,
        private readonly logger: Logger,
        public readonly errorTracker: ErrorTracker,
    ) {}

    @CatchErrors<XpHpEnergyCalculator>({
        component: 'XpHpEnergyCalc.inject',
        callback: object => {
            object.window.clearInterval(object.interval);
        },
    })
    private inject(): void {
        const characterExperience = this.window.Character.getExperience4Level();
        const characterMaxExperience = this.window.Character.getMaxExperience4Level();
        const nextLevelExperience = characterExperience - Number(characterMaxExperience);
        const uiExperienceBar = this.window.$('#ui_experience_bar');

        if (!isNaN(nextLevelExperience) && Number(uiExperienceBar.data('experience')) !== characterExperience) {
            this.logger.log('updating xp indicator...');
            uiExperienceBar.data('experience', characterExperience);
            uiExperienceBar.addMousePopup(
                this.language.getTranslation(103) +
                    ':' +
                    ' ' +
                    characterExperience +
                    ' / ' +
                    characterMaxExperience +
                    ' (' +
                    nextLevelExperience +
                    ')',
            );
        }

        const characterHealth = this.window.Character.health;
        const characterMaxHealth = this.window.Character.maxHealth;
        const uiHealthBar = this.window.$('#ui_character_container > .health_bar');

        const healthKey = `${characterHealth}/${characterMaxHealth}`;

        if (uiHealthBar.data('health') !== healthKey) {
            this.logger.log('updating health indicator...');
            uiHealthBar.data('health', healthKey);
            updateRecoveryBar(
                uiHealthBar,
                characterHealth,
                characterMaxHealth,
                this.window.Character.healthRegen,
                this.language.getTranslation(98),
                this.language.getTranslation(268),
            );
        }

        const characterEnergy = this.window.Character.energy;
        const characterMaxEnergy = this.window.Character.maxEnergy;
        const uiEnergyBar = this.window.$('#ui_character_container > .energy_bar');

        const energyKey = `${characterEnergy}/${characterMaxEnergy}`;

        if (uiEnergyBar.data('energy') !== energyKey) {
            this.logger.log('updating energy indicator...');
            uiEnergyBar.data('energy', energyKey);
            updateRecoveryBar(
                uiEnergyBar,
                characterEnergy,
                characterMaxEnergy,
                this.window.Character.energyRegen,
                this.language.getTranslation(200),
                this.language.getTranslation(267),
            );
        }
    }

    init(): any {
        if (this.settings.get(SettingBoolean.XpHpEnergyCalc)) {
            this.logger.log('initializing xp, hp and energy ui indicator...');
            this.interval = this.window.setInterval(this.inject.bind(this), this.timeout);
        }
    }
}

function updateRecoveryBar(
    bar: JQuery,
    current: number,
    max: number,
    regen: number,
    label: string,
    template: string,
): void {
    let text = `${current} / ${max}`;
    let recovery = '';
    if (current < max) {
        text += ` (${current - max})`;
        const duration = (max - current) / (regen * max);
        const hours = Math.floor(duration);
        const minutes = Math.floor((duration - hours) * 60);
        recovery = `<br />${escapeHtml(formatTranslation(template, { hours, minutes }))}`;
    }
    bar.text(text).addMousePopup(`${escapeHtml(label)}: ${text}${recovery}`);
}
