import { automaticLanguage, Language } from './language';
import { Config } from '../config/config';
import { Game, TheWestWindow } from '../../@types/the-west';
import { Logger } from '../logger/logger';
import { Mock } from 'ts-mocks';
import { Storage } from '../storage/storage';
import { StorageKey } from '../storage/storage.types';

describe('Language', () => {
    let storage: Storage;
    let requests: (string | null)[];

    beforeEach(() => {
        jasmine.clock().install();
        requests = [];
        const items = new Map<string, string>();
        storage = new Storage(
            new Mock<WindowLocalStorage['localStorage']>({
                getItem: key => items.get(key) ?? null,
                setItem: (key, value) => items.set(key, value),
            }).Object,
        );
    });

    afterEach(() => jasmine.clock().uninstall());

    function start(preference: string, gameLocale = 'sk_SK'): Language {
        const ajax = jasmine
            .createSpy('ajax')
            .and.callFake(({ url }) => requests.push(new URL(url).searchParams.get('lang')));
        const window = new Mock<TheWestWindow>({
            Game: new Mock<Game>({ locale: gameLocale }).Object,
            $: new Mock<JQueryStatic>({ ajax }).Object,
        }).Object;
        const logger = new Mock<Logger>({ log: Mock.ANY_FUNC, warn: Mock.ANY_FUNC }).Object;
        const language = new Language(window, new Config(), storage, logger);
        language.init(preference, () => undefined);
        return language;
    }

    it('reuses a fresh pack only for the same language, including after returning to automatic', () => {
        // assemble
        start('de_DE').loadPack({ lang_3: 'Einstellungen' });

        // act
        const german = start('de_DE');

        // assert
        expect(german.getTranslation(3)).toBe('Einstellungen');

        // assemble
        start(automaticLanguage).loadPack({ lang_3: 'Nastavenia' });

        // act
        const slovak = start('sk_SK');

        // assert
        expect(slovak.getTranslation(3)).toBe('Nastavenia');
        expect(requests).toEqual(['de_DE', 'sk_SK']);
    });

    it('allows English to override the game language even with an untagged cache', () => {
        // assemble
        storage.setObject(StorageKey.languagePack, { lang_3: 'Nastavenia' });
        storage.setString(StorageKey.languagePackLastUpdate, new Date().toISOString());

        // act
        start('en_US');

        // assert
        expect(requests).toEqual(['en_US']);
    });

    it('does not reuse a cached Brazilian Portuguese pack when European Portuguese is selected', () => {
        // assemble
        start(automaticLanguage, 'pt_BR').loadPack({ lang_3: 'Configurações' });

        // act
        start('pt_PT', 'pt_BR');

        // assert
        expect(requests).toEqual(['pt_BR', 'pt_PT']);
    });

    it('ignores an unsupported preference and falls back to English for an unsupported game language', () => {
        // assemble
        // The start fixture defaults to a Slovak world with an empty cache.

        // act
        start('unknown');
        start(automaticLanguage, 'en_DK');

        // assert
        expect(requests).toEqual(['sk_SK', 'en_US']);
    });
});
