import { automaticLanguage, Language } from '../language/language';
import { inject, singleton } from 'tsyringe';
import { Logger } from '../logger/logger';
import {
    Setting,
    SettingAppearance,
    SettingBoolean,
    SettingController,
    SettingNumber,
    SettingString,
    SettingValues,
} from './settings.types';
import { Storage } from '../storage/storage';
import { StorageKey } from '../storage/storage.types';
import { TheWestWindow } from '../../@types/the-west';

@singleton()
export class Settings {
    private warnedAboutInvalidSettings = false;
    private readonly defaults: SettingValues = {
        [SettingBoolean.Wardrobe]: true,
        [SettingBoolean.MenuCraftButton]: true,
        [SettingBoolean.TransferFeeCalc]: true,
        [SettingBoolean.XpHpEnergyCalc]: true,
        [SettingBoolean.WestCalc]: true,
        [SettingNumber.NearestJobsBar]: 1,
        [SettingNumber.DuelBar]: 1,
        [SettingString.LanguagePack]: automaticLanguage,
    };

    constructor(
        private readonly language: Language,
        private readonly storage: Storage,
        private readonly logger: Logger,
        @inject('window') private readonly window: TheWestWindow,
    ) {}

    save(settings: Array<SettingController>): void {
        const output: Record<string, number | boolean | string> = {};

        // Read each control through its native accessor to preserve booleans, numbers and locales.
        settings.forEach(({ name, controller }) => {
            output[name] = 'isSelected' in controller ? controller.isSelected() : controller.getValue();
        });

        this.logger.log('saving settings...', output);
        this.storage.setObject(StorageKey.settings, output);
        this.window.MessageSuccess(this.language.getTranslation(88)).show();
    }

    get<T extends Setting>(setting: T): SettingValues[T] {
        // Older saves can omit new settings, but false and zero are valid choices.
        try {
            const settings = this.storage.getObject<Partial<SettingValues> | null>(StorageKey.settings, {});
            if (settings !== null && typeof settings === 'object' && !Array.isArray(settings)) {
                return settings[setting] ?? this.defaults[setting];
            }
        } catch (error) {
            if (!(error instanceof SyntaxError)) throw error;
        }

        // Several features read settings at startup. Warn once and leave the original save intact.
        if (!this.warnedAboutInvalidSettings) {
            this.logger.warn('Invalid saved settings, using defaults');
            this.warnedAboutInvalidSettings = true;
        }
        return this.defaults[setting];
    }
}

export function isBooleanSetting(appearance: SettingAppearance): appearance is SettingAppearance<SettingBoolean> {
    return appearance.behaviour.type === 'checkbox';
}

export function isComboboxSetting(
    appearance: SettingAppearance,
): appearance is SettingAppearance<SettingNumber | SettingString> {
    return appearance.behaviour.type === 'combobox';
}
