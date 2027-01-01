import $ from 'jquery';
import { Character, TheWestWindow } from '../../@types/the-west';
import { Config } from '../config/config';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { Mock } from 'ts-mocks';
import { Settings } from '../settings/settings';
import { Storage } from '../storage/storage';
import { XpHpEnergyCalculator } from './xp-hp-energy-calculator';

describe('XpHpEnergyCalculator', () => {
    function createBars(health: number, energy: number) {
        const healthBar = $('<div>');
        const energyBar = $('<div>');
        healthBar.addMousePopup = text => healthBar.attr('title', text);
        energyBar.addMousePopup = text => energyBar.attr('title', text);
        const query = jasmine.createSpy('$').and.callFake((selector: string) => {
            if (selector.endsWith('.health_bar')) return healthBar;
            if (selector.endsWith('.energy_bar')) return energyBar;
            return $('<div>').data('experience', 0);
        });
        const window = new Mock<TheWestWindow>({
            $: Object.assign(query, $),
            Character: new Mock<Character>({
                getExperience4Level: () => 0,
                getMaxExperience4Level: () => 0,
                health,
                maxHealth: 100,
                healthRegen: 0.5,
                energy,
                maxEnergy: 100,
                energyRegen: 1,
            }).Object,
        }).Object;
        const logger = new Mock<Logger>({ log: Mock.ANY_FUNC }).Object;
        const storage = new Mock<Storage>({
            has: () => true,
            getString: () => new Date().toISOString(),
            getObject: jasmine.createSpy('getObject').and.returnValue({
                locale: 'de_DE',
                pack: {
                    lang_100: 'Energie',
                    lang_101: 'Std.',
                    lang_102: 'Min.',
                    lang_104: 'Gesundheit:',
                    lang_268: '{minutes} min + {hours} h',
                },
            }),
        });
        const language = new Language(window, new Config(), storage.Object, logger);
        language.init('de_DE', () => undefined);
        const calculator = new XpHpEnergyCalculator(
            window,
            language,
            1000,
            new Mock<Settings>().Object,
            logger,
            new Mock<ErrorTracker>().Object,
        );
        return { calculator, healthBar, energyBar };
    }

    it('honors translated unit order and keeps the legacy timer for a missing template', () => {
        // assemble
        const { calculator, healthBar, energyBar } = createBars(25, 75);

        // act
        calculator['inject']();

        // assert
        expect(healthBar.text()).toBe('25 / 100 (-75)');
        expect(healthBar.attr('title')).toContain('<br />30 min + 1 h');
        expect(energyBar.attr('title')).toContain('<br />Energie: 0 Std. 15 Min.');
    });

    it('omits the recovery line when the bars are full', () => {
        // assemble
        const { calculator, healthBar, energyBar } = createBars(100, 100);

        // act
        calculator['inject']();

        // assert
        expect(healthBar.attr('title')).toBe('Health points: 100 / 100');
        expect(energyBar.attr('title')).toBe('Energy: 100 / 100');
    });
});
