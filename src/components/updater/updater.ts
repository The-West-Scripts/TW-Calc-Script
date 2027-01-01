import { CatchErrors } from '../error-tracker/catch-errors';
import { checkForUpdates, getUpdateUrl, showUpdateLink } from './update-check';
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
        // Join a pending recovery check or start a new one with the loaded translations.
        checkForUpdates(this.window, this.config.version, (response, version, showPrompt) => {
            // The server can invalidate translations independently of a script release.
            this.resetLanguagePack(response);
            if (showPrompt) this.showUpdaterWindow(response, version);
        });
    }

    private resetLanguagePack(updaterResponse: UpdaterResponse): void {
        // A storage failure must not prevent the player from downloading a fix.
        try {
            // Reuse the cached pack until the service changes its reset marker.
            if (
                this.storage.has(StorageKey.languagePackReset) &&
                this.storage.getNumber(StorageKey.languagePackReset) === Number(updaterResponse.reset_language_pack)
            ) {
                return;
            }

            // Expire the pack for the next startup without changing the current UI.
            this.logger.log('language pack reset');
            this.storage.remove(StorageKey.languagePackLastUpdate);
            this.storage.setString(StorageKey.languagePackReset, updaterResponse.reset_language_pack);
        } catch (err) {
            this.logger.error('Failed to reset the language pack after checking for updates', err);
        }
    }

    private showUpdaterWindow(updaterResponse: UpdaterResponse, currentVersion: string): void {
        // Preserve the player's language when the game dialog or its popup is unavailable.
        const showLink = () =>
            showUpdateLink(this.window.document, currentVersion, updaterResponse.version, id =>
                this.language.getTranslation(id),
            );
        const Dialog = this.window.west?.gui?.Dialog;
        if (!Dialog) return showLink();

        // Show release notes and let the player choose when to install.
        new Dialog(
            this.language.getTranslation(78),
            `<div class="txcenter">${this.language.getTranslation(77)}</div><div><br />${this.language.getTranslation(
                79,
            )}: ${currentVersion}<br />${this.language.getTranslation(111)}: ${
                updaterResponse.version
            }<br/></br><b>${this.language.getTranslation(112)}?</b></br>${updaterResponse.news}</div>`,
            Dialog.SYS_WARNING,
        )
            .addButton(this.language.getTranslation(240), () => {
                // A browser policy can still block the popup even from a game button.
                if (!this.window.open(getUpdateUrl())) showLink();
            })
            .addButton(this.language.getTranslation(80), () => undefined)
            .show();
    }
}
