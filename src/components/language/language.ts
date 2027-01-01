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
    return template.replace(/\{(\w+)\}/g, (placeholder, name: string) =>
        Object.prototype.hasOwnProperty.call(values, name) ? String(values[name]) : placeholder,
    );
}

// Older hosted and cached packs split these messages into fragments. Prefer complete translations.
function withLegacyTemplates(pack: LanguagePack): LanguagePack {
    const result = { ...pack };
    const { lang_86: victory, lang_87: xpAnd, lang_110: duelXpUnit, lang_199: defeat } = pack;
    if (!pack.lang_265 && victory && xpAnd && duelXpUnit) {
        result.lang_265 = `${victory} {xp} ${xpAnd} {duelXp} ${duelXpUnit}`;
    }
    if (!pack.lang_266 && defeat && duelXpUnit) {
        result.lang_266 = `${defeat} {duelXp} ${duelXpUnit}`;
    }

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
        this.logger.log('initializing language service...');
        this.cb = cb;
        this.locale = this.getAvailableLocale(preferredLocale);

        if (!this.storage.has(StorageKey.languagePackLastUpdate) || !this.storage.has(StorageKey.languagePack)) {
            this.fetch();
            return;
        }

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

    /**
     * Returns a translation. If the language pack is not loaded yet
     * return en_us translation.
     * @param id
     */
    getTranslation(id: number): string {
        const languagePack = this.languagePack;
        if (languagePack && languagePack[`lang_${id}`]) {
            return languagePack[`lang_${id}`];
        }
        if (this.config.showUntranslated) {
            return 'untranslated';
        }
        return (en_us as LanguagePack)[`lang_${id}`] || 'undefined';
    }

    getTranslator(): string {
        const languagePack = this.languagePack;
        if (languagePack && languagePack.translator) {
            return languagePack.translator;
        }
        return this.config.author;
    }

    /**
     * Loads language pack from the server and saves it to storage.
     * @param languagePack
     */
    loadPack(languagePack: LanguagePack): void {
        if (this.languagePack) {
            return this.logger.warn('not overwriting language pack since it is already loaded');
        }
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
        if (this.languagePack) {
            // language pack is already set
            // and the callback was called
            return;
        }
        this.languagePack = withLegacyTemplates(languagePack);
        const callback = this.cb;
        if (!callback) {
            throw new Error('callback is not defined, was init method called?');
        }
        setTimeout(() => callback());
    }

    private fetch(): void {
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

        // if after 4000ms, the language pack is still not loaded, use en_US
        setTimeout(() => this.use(en_us), fetchTimeout);
    }

    private getAvailableLocale(preferredLocale: string): string {
        if (this.config.languages.has(preferredLocale)) return preferredLocale;
        if (preferredLocale !== automaticLanguage) {
            this.logger.warn('Unsupported language pack, using game language', preferredLocale);
        }
        const { locale } = this.window.Game;
        return this.config.languages.has(locale) ? locale : defaultLocale;
    }
}
