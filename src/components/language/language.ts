import en_us from './en_us';
import { Config } from '../config/config';
import { inject, singleton } from 'tsyringe';
import { LanguagePack } from './language.types';
import { Logger } from '../logger/logger';
import { Storage } from '../storage/storage';
import { StorageKey } from '../storage/storage.types';
import { TheWestWindow } from '../../@types/the-west';

const fetchTimeout = 4000;
const defaultLocale = 'en_US';
export const automaticLanguage = 'auto';

interface CachedLanguagePack {
    locale: string;
    pack: LanguagePack;
}

export function formatTranslation(template: string, values: Record<string, string | number>): string {
    // Leave unknown placeholders visible rather than substituting inherited object properties.
    return template.replace(/\{(\w+)\}/g, (placeholder, name: string) =>
        Object.prototype.hasOwnProperty.call(values, name) ? String(values[name]) : placeholder,
    );
}

// Older hosted and cached packs split these messages into fragments. Prefer complete translations.
function withLegacyTemplates(pack: LanguagePack): LanguagePack {
    // Reconstruct each duel result only if all of its translated fragments are available.
    const result = { ...pack };
    const { lang_86: victory, lang_87: xpAnd, lang_110: duelXpUnit, lang_199: defeat } = pack;
    if (!pack.lang_265 && victory && xpAnd && duelXpUnit) {
        result.lang_265 = `${victory} {xp} ${xpAnd} {duelXp} ${duelXpUnit}`;
    }
    if (!pack.lang_266 && defeat && duelXpUnit) {
        result.lang_266 = `${defeat} {duelXp} ${duelXpUnit}`;
    }

    // Older recovery messages share the same time units but use different prefixes.
    const { lang_100: energy, lang_101: hours, lang_102: minutes, lang_104: health } = pack;
    if (hours && minutes) {
        const duration = `{hours} ${hours} {minutes} ${minutes}`;
        if (!pack.lang_267 && energy) result.lang_267 = `${energy}: ${duration}`;
        if (!pack.lang_268 && health) result.lang_268 = `${health} ${duration}`;
    }
    return result;
}

@singleton()
export class Language {
    private languagePack?: LanguagePack;
    private locale = defaultLocale;
    private cb?: () => void;

    constructor(
        @inject('window') private readonly window: TheWestWindow,
        private readonly config: Config,
        private readonly storage: Storage,
        private readonly logger: Logger,
    ) {}

    init(preferredLocale: string, cb: () => void): void {
        // Resolve automatic selection before comparing the locale with the saved pack.
        this.logger.log('initializing language service...');
        this.cb = cb;
        this.locale = this.getAvailableLocale(preferredLocale);

        // The updater can expire a pack by removing just its timestamp.
        if (!this.storage.has(StorageKey.languagePackLastUpdate) || !this.storage.has(StorageKey.languagePack)) {
            this.fetch();
            return;
        }

        // Refresh translations after five days even without an explicit cache reset.
        const updateDate = new Date(this.storage.getString(StorageKey.languagePackLastUpdate));
        const today = new Date();
        const diffDays = Math.ceil(Math.abs(today.getTime() - updateDate.getTime()) / (1000 * 3600 * 24));

        if (diffDays > 5) {
            this.logger.log('language pack is too old');
            this.fetch();
            return;
        }

        try {
            // Older caches contain only the pack, with no locale to verify.
            const cached = this.storage.getObject<CachedLanguagePack>(StorageKey.languagePack);
            if (cached?.locale === this.locale && cached.pack) {
                this.logger.log('using language pack from storage');
                this.use(cached.pack);
                return;
            }
        } catch (e) {
            this.logger.error('error while loading a cached language pack, fetching a new one...', e);
        }
        this.fetch();
    }

    getTranslation(id: number): string {
        // A hosted pack can be missing individual entries even after it has loaded.
        const key = `lang_${id}`;
        const translation = this.languagePack?.[key];
        if (translation) return translation;

        // Translation debugging exposes gaps that bundled English would otherwise fill.
        if (this.config.showUntranslated) {
            return 'untranslated';
        }
        return (en_us as LanguagePack)[key] || 'undefined';
    }

    getTranslator(): string {
        return this.languagePack?.translator || this.config.author;
    }

    loadPack(languagePack: LanguagePack): void {
        // A late JSONP reply must not replace the pack already used to initialize the UI.
        if (this.languagePack) {
            return this.logger.warn('not overwriting language pack since it is already loaded');
        }

        // Save the locale alongside the pack so a language change invalidates it immediately.
        this.logger.log('loading and storing language pack...', languagePack);
        this.storage.setObject<CachedLanguagePack>(StorageKey.languagePack, {
            locale: this.locale,
            pack: languagePack,
        });

        const today = new Date();
        const updateDate = `${today.getMonth() + 1}/${today.getDate()}/${today.getFullYear()}`;
        this.storage.setString(StorageKey.languagePackLastUpdate, updateDate);
        this.use(languagePack);
    }

    private use(languagePack: LanguagePack): void {
        // The hosted response and fallback timer race to start the application exactly once.
        if (this.languagePack) return;
        this.languagePack = withLegacyTemplates(languagePack);

        // Even a cache hit must let bootstrap publish the public API before components start.
        const callback = this.cb;
        if (!callback) {
            throw new Error('callback is not defined, was init method called?');
        }
        setTimeout(() => callback());
    }

    private fetch(): void {
        // The service calls TW_Calc.loadPack directly rather than jQuery's JSONP callback.
        this.logger.log('fetching language pack from the server...');
        this.window.$.ajax({
            url:
                this.config.website +
                '/service/get-script-language-pack?lang=' +
                this.locale +
                '&' +
                new Date().toDateString() +
                '&' +
                this.config.version,
            dataType: 'jsonp',
            timeout: fetchTimeout,
        });

        // Do not let an unavailable translation server block normal startup.
        setTimeout(() => this.use(en_us), fetchTimeout);
    }

    private getAvailableLocale(preferredLocale: string): string {
        // Unknown saved locales follow the automatic path, but merit a warning.
        if (this.config.languages.has(preferredLocale)) return preferredLocale;
        if (preferredLocale !== automaticLanguage) {
            this.logger.warn('Unsupported language pack, using game language', preferredLocale);
        }

        // Some game worlds have no hosted translation.
        const { locale } = this.window.Game;
        return this.config.languages.has(locale) ? locale : defaultLocale;
    }
}
