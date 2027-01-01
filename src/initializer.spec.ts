import $ from 'jquery';
import DependencyContainer from 'tsyringe/dist/typings/types/dependency-container';
import { AlarmClock } from './components/notepad/alarm-clock';
import { automaticLanguage, Language } from './components/language/language';
import { BattleCalc } from './components/battle-calc/battle-calc';
import { Birthday } from './components/birthday/birthday';
import { Character, Game, GameScript, NotiBar, TheWestWindow, tw2gui, WestUi } from './@types/the-west';
import { Chests } from './components/chests/chests';
import { container } from 'tsyringe';
import { Craft } from './components/craft/craft';
import { DuelBar } from './components/duel-bar/duel-bar';
import { ErrorTracker } from './components/error-tracker/error-tracker';
import { Gui } from './components/gui/gui';
import { Initializer } from './initializer';
import { Logger } from './components/logger/logger';
import { Mock } from 'ts-mocks';
import { NearestJobs } from './components/nearest-jobs/nearest-jobs';
import { Quests } from './components/quests/quests';
import { SettingBoolean, SettingNumber, SettingString } from './components/settings/settings.types';
import { Settings } from './components/settings/settings';
import { Storage } from './components/storage/storage';
import { StorageKey } from './components/storage/storage.types';
import { TombolaExporter } from './components/tombola/tombola-exporter';
import { Updater } from './components/updater/updater';

describe('Initializer', () => {
    let dependencyContainer: DependencyContainer;
    let updaterMock: Mock<Updater>;
    let guiMock: Mock<Gui>;
    let birthdayMock: Mock<Birthday>;
    let nearestJobsMock: Mock<NearestJobs>;
    let duelBarMock: Mock<DuelBar>;
    let tombolaExporterMock: Mock<TombolaExporter>;
    let languageMock: Mock<Language>;
    let battleCalcMock: Mock<BattleCalc>;
    let alarmClockMock: Mock<AlarmClock>;
    let chestsMock: Mock<Chests>;
    let questsMock: Mock<Quests>;
    let craftMock: Mock<Craft>;
    let windowMock: Mock<TheWestWindow>;
    let languageInitCallback: () => void;

    beforeEach(() => {
        dependencyContainer = container.createChildContainer();
        const items = new Map<string, string>();
        const storage = new Mock<WindowLocalStorage['localStorage']>({
            getItem: key => items.get(key) ?? null,
            setItem: (key, value) => items.set(key, value),
        });
        dependencyContainer.register('localStorage', { useValue: storage.Object });

        updaterMock = new Mock<Updater>({
            init: Mock.ANY_FUNC,
        });
        guiMock = new Mock<Gui>({
            init: Mock.ANY_FUNC,
        });
        birthdayMock = new Mock<Birthday>({
            init: Mock.ANY_FUNC,
        });
        nearestJobsMock = new Mock<NearestJobs>({
            init: Mock.ANY_FUNC,
        });
        duelBarMock = new Mock<DuelBar>({
            init: Mock.ANY_FUNC,
        });
        tombolaExporterMock = new Mock<TombolaExporter>({
            init: Mock.ANY_FUNC,
        });
        languageMock = new Mock<Language>({
            init: (_locale, cb) => (languageInitCallback = cb),
            getTranslation: () => '',
        });
        battleCalcMock = new Mock<BattleCalc>({
            init: Mock.ANY_FUNC,
        });
        alarmClockMock = new Mock<AlarmClock>({
            init: Mock.ANY_FUNC,
        });
        chestsMock = new Mock<Chests>({
            init: Mock.ANY_FUNC,
        });
        questsMock = new Mock<Quests>({
            init: Mock.ANY_FUNC,
        });
        craftMock = new Mock<Craft>({
            init: Mock.ANY_FUNC,
        });

        windowMock = new Mock<TheWestWindow>({
            Character: new Mock<Character>().Object,
            Game: new Mock<Game>({ version: 2.136 }).Object,
            $: $,
            TheWestApi: {
                register: () =>
                    new Mock<GameScript>({
                        setGui: () => undefined,
                    }).Object,
            },
            WestUi: new Mock<WestUi>({
                NotiBar: new Mock<NotiBar>({
                    add: Mock.ANY_FUNC,
                }).Object,
            }).Object,
            console: console,
        });

        dependencyContainer.register(Updater, {
            useValue: updaterMock.Object,
        });
        dependencyContainer.register(Gui, { useValue: guiMock.Object });
        dependencyContainer.register(Birthday, { useValue: birthdayMock.Object });
        dependencyContainer.register(NearestJobs, { useValue: nearestJobsMock.Object });
        dependencyContainer.register(DuelBar, { useValue: duelBarMock.Object });
        dependencyContainer.register(TombolaExporter, { useValue: tombolaExporterMock.Object });
        dependencyContainer.register(Language, { useValue: languageMock.Object });
        dependencyContainer.register(BattleCalc, { useValue: battleCalcMock.Object });
        dependencyContainer.register(AlarmClock, { useValue: alarmClockMock.Object });
        dependencyContainer.register(Chests, { useValue: chestsMock.Object });
        dependencyContainer.register(Quests, { useValue: questsMock.Object });
        dependencyContainer.register(Craft, { useValue: craftMock.Object });
        dependencyContainer.register('window', {
            useValue: windowMock.Object,
        });
        dependencyContainer.register('onGoingEntry', { useValue: Mock.ANY_FUNC });
        dependencyContainer.register('tw2patch', { useValue: Mock.ANY_FUNC });
    });

    afterEach(() => {
        container.clearInstances();
    });

    it('reports a synchronous error during startup', () => {
        // assemble
        const error = new Error('Language initialization failed');
        const track = spyOn(ErrorTracker.prototype, 'track');
        languageMock.extend({ init: jasmine.createSpy('init').and.throwError(error) });

        // act
        dependencyContainer.resolve(Initializer);

        // assert
        expect(track).toHaveBeenCalledOnceWith(error);
    });

    it('reports a failed API registration and continues loading the language pack', () => {
        // assemble
        const error = new Error('Registration failed');
        const track = spyOn(ErrorTracker.prototype, 'track');
        windowMock.extend({ TheWestApi: { register: jasmine.createSpy('register').and.throwError(error) } });

        // act
        dependencyContainer.resolve(Initializer);

        // assert
        expect(track).toHaveBeenCalledOnceWith(error, 'Initializer.registerApi');
        expect(languageMock.Object.init).toHaveBeenCalledWith(automaticLanguage, jasmine.any(Function));
    });

    // Both valid JSON with the wrong shape and malformed JSON must leave startup usable.
    for (const value of ['null', '{']) {
        it(`starts with defaults when saved settings are "${value}"`, () => {
            // assemble
            const storage = dependencyContainer.resolve(Storage);
            storage.setString(StorageKey.settings, value);
            const warn = spyOn(Logger.prototype, 'warn');
            languageMock.extend({ init: (_locale, cb) => cb() });

            // act
            const initializer = dependencyContainer.resolve(Initializer);

            // assert
            expect(languageMock.Object.init).toHaveBeenCalledWith(automaticLanguage, jasmine.any(Function));
            expect(guiMock.Object.init).toHaveBeenCalled();
            expect(updaterMock.Object.init).toHaveBeenCalled();
            expect(initializer.settings.get(SettingBoolean.Wardrobe)).toBeTrue();
            expect(warn).toHaveBeenCalledTimes(1);
            expect(storage.getString(StorageKey.settings)).toBe(value);
        });
    }

    it('starts with the saved language pack and preserves the other control values', () => {
        // assemble
        windowMock.extend({
            MessageSuccess: jasmine.createSpy('MessageSuccess').and.returnValue({ show: () => undefined }),
        });
        const settings = dependencyContainer.resolve(Settings);
        settings.save([
            {
                name: SettingString.LanguagePack,
                controller: new Mock<tw2gui.Combobox<string>>({ getValue: () => 'sk_SK' }).Object,
            },
            {
                name: SettingNumber.DuelBar,
                controller: new Mock<tw2gui.Combobox<number>>({ getValue: () => 2 }).Object,
            },
            {
                name: SettingBoolean.Wardrobe,
                controller: new Mock<tw2gui.Checkbox>({ isSelected: () => false }).Object,
            },
        ]);

        // act
        dependencyContainer.resolve(Initializer);

        // assert
        expect(languageMock.Object.init).toHaveBeenCalledWith('sk_SK', jasmine.any(Function));
        expect(settings.get(SettingNumber.DuelBar)).toBe(2);
        expect(settings.get(SettingBoolean.Wardrobe)).toBeFalse();
    });

    it('registers immediately but renders the settings link with the loaded translation', () => {
        // assemble
        const setGui = jasmine.createSpy('setGui');
        const register = jasmine.createSpy('register').and.returnValue({ setGui });
        windowMock.extend({ TheWestApi: { register } });

        // act
        dependencyContainer.resolve(Initializer);

        // assert
        expect(register).toHaveBeenCalledTimes(1);
        const registeredUrl = new URL(register.calls.mostRecent().args[5]);
        expect(registeredUrl.searchParams.get('utm_referrer')).toBe('scripts-panel');
        expect(setGui).not.toHaveBeenCalled();

        // assemble
        languageMock.extend({ getTranslation: id => (id === 3 ? 'Nastavenia' : '') });

        // act
        languageInitCallback();

        // assert
        const content: JQuery = setGui.calls.mostRecent().args[0];
        const homepage = content.find<HTMLAnchorElement>('a[href^="https://tw-calc.net"]')[0];
        expect(homepage.textContent).toBe('https://tw-calc.net');
        expect(new URL(homepage.href).searchParams.get('utm_referrer')).toBe('script-info');
        expect(content.find('a[href*="settings"]').text()).toBe('Nastavenia');
    });

    it('waits for translations before starting the other components', () => {
        // assemble
        const initFunctions = [
            guiMock,
            birthdayMock,
            nearestJobsMock,
            duelBarMock,
            tombolaExporterMock,
            battleCalcMock,
            alarmClockMock,
            chestsMock,
            questsMock,
            craftMock,
        ].map(component => component.Object.init);

        // act
        dependencyContainer.resolve(Initializer);

        // assert
        expect(languageMock.Object.init).toHaveBeenCalledWith(automaticLanguage, jasmine.any(Function));
        // No feature should render with a partially loaded language pack.
        initFunctions.forEach(init => expect(init).not.toHaveBeenCalled());

        // act
        languageInitCallback();

        // assert
        // Each feature should start exactly once when the pack is ready.
        initFunctions.forEach(init => expect(init).toHaveBeenCalledTimes(1));
    });
});
