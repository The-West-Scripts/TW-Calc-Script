import { CatchErrors } from '../error-tracker/catch-errors';
import { checkForUpdates, confirmUpdate, downloadUpdate } from './update-check';
import { Component } from '../component.types';
import { Config } from '../config/config';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { inject, singleton } from 'tsyringe';
import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { Storage } from '../storage/storage';
import { StorageKey } from '../storage/storage.types';
import { TheWestWindow } from '../../@types/the-west';
import { UpdaterResponse } from './updater.types';

@singleton()
export class Updater implements Component {
    constructor(
        @inject('window') private window: TheWestWindow,
        private readonly config: Config,
        private readonly logger: Logger,
        private readonly language: Language,
        private readonly storage: Storage,
        public readonly errorTracker: ErrorTracker,
    ) {}

    @CatchErrors('Updater.init')
    init(): void {
        checkForUpdates(this.window, this.config.version, (response, version, updateAvailable) => {
            this.resetLanguagePack(response);
            if (updateAvailable) this.showUpdaterWindow(response, version);
        });
    }

    private resetLanguagePack(updaterResponse: UpdaterResponse): void {
        try {
            if (
                !this.storage.has(StorageKey.languagePackReset) ||
                this.storage.getNumber(StorageKey.languagePackReset) !== Number(updaterResponse.reset_language_pack)
            ) {
                this.logger.log('language pack reset');
                this.storage.remove(StorageKey.languagePackLastUpdate);
                this.storage.setString(StorageKey.languagePackReset, updaterResponse.reset_language_pack);
            }
        } catch (err) {
            this.logger.error('Failed to reset the language pack after checking for updates', err);
        }
    }

    private showUpdaterWindow(updaterResponse: UpdaterResponse, currentVersion: string): void {
        const Dialog = this.window.west?.gui?.Dialog;
        if (!Dialog) {
            return confirmUpdate(this.window, currentVersion, updaterResponse.version, id =>
                this.language.getTranslation(id),
            );
        }
        new Dialog(
            this.language.getTranslation(78),
            `<div class="txcenter">${this.language.getTranslation(77)}</div><div><br />${this.language.getTranslation(
                79,
            )}: ${currentVersion}<br />${this.language.getTranslation(111)}: ${
                updaterResponse.version
            }<br/></br><b>${this.language.getTranslation(112)}?</b></br>${updaterResponse.news}</div>`,
            Dialog.SYS_WARNING,
        )
            .addButton(this.language.getTranslation(240), () => downloadUpdate(this.window))
            .addButton(this.language.getTranslation(80), () => undefined)
            .show();
    }
}
