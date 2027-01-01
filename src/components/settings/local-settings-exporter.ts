import { inject, singleton } from 'tsyringe';
import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { Storage } from '../storage/storage';
import { StorageKey } from '../storage/storage.types';
import { TheWestWindow } from '../../@types/the-west';

@singleton()
export class LocalSettingsExporter {
    // Back up the player's data, not transient caches and debug flags.
    private readonly exportable: StorageKey[] = [
        StorageKey.alarmClock,
        StorageKey.battleCalc,
        StorageKey.ownCalc,
        StorageKey.jobList,
        StorageKey.notepad,
        StorageKey.settings,
        StorageKey.tombola,
        StorageKey.wardrobe,
    ];

    constructor(
        @inject('window') private readonly window: TheWestWindow,
        private readonly storage: Storage,
        private readonly logger: Logger,
        private readonly language: Language,
    ) {}

    public setSettings(serializedSettings: string): boolean {
        // The dialog must not reload the page if the import failed.
        try {
            this.setSerializedSettings(serializedSettings);
            return true;
        } catch (e) {
            this.logger.error(e);
            this.window.MessageError(this.language.getTranslation(233)).show();
            return false;
        }
    }

    public getSerializedExportableSettings(): string {
        // Missing settings should not overwrite existing values on the destination.
        const settings = this.exportable
            .filter(key => this.storage.has(key))
            .map(key => ({ key, value: this.storage.getString(key) }));
        return JSON.stringify(settings);
    }

    private setSerializedSettings(serializedSettings: string): void {
        // Reject an invalid envelope before overwriting any settings.
        const settings: unknown = JSON.parse(serializedSettings);
        if (!Array.isArray(settings)) throw new Error('Array expected!');

        let failures = settings.length;
        // Validate entries independently so a malformed item does not block the rest of the backup.
        for (const item of settings) {
            if (typeof item !== 'object' || item === null) {
                this.logger.warn('Object expected!');
                continue;
            }

            // Backups store raw strings, even for values that contain serialized objects.
            const { key, value } = item;
            if (!this.isValidKey(key)) {
                this.logger.warn('Invalid key!', item);
                continue;
            }
            if (typeof value !== 'string') {
                this.logger.warn('Invalid value!', item);
                continue;
            }
            this.storage.setString(key, value);
            failures--;
        }

        // Report partial imports separately from fully restored backups.
        if (failures) {
            this.window.MessageHint(`${this.language.getTranslation(234)} (${failures})`).show();
            return;
        }
        this.window.MessageSuccess(this.language.getTranslation(165)).show();
    }

    private isValidKey(value: unknown): value is StorageKey {
        return Object.values(StorageKey).some(key => key === value);
    }
}
