import $ from 'jquery';
import { Config } from '../config/config';
import { getDuelExperienceFunction, getMaxDuelLevelFunction } from './duel-calc-view';
import { Language } from '../language/language';
import { LanguagePack } from '../language/language.types';
import { Logger } from '../logger/logger';
import { Mock } from 'ts-mocks';
import { Storage } from '../storage/storage';
import { TheWestWindow, tw2gui } from '../../@types/the-west';

describe('DuelCalcView', () => {
    it('does not let float errors shift the duel level range', () => {
        const max = jasmine.createSpy('max');
        const min = jasmine.createSpy('min');

        getMaxDuelLevelFunction(
            { getValue: () => '21' } as tw2gui.Textfield,
            { html: max } as unknown as JQuery,
            { html: min } as unknown as JQuery,
        )();

        expect(min).toHaveBeenCalledWith('15');
        expect(max).toHaveBeenCalledWith('29');
    });

    function duelResults(pack: LanguagePack): JQuery {
        const storage = new Mock<Storage>({
            has: () => true,
            getString: () => new Date().toISOString(),
            getObject: jasmine.createSpy('getObject').and.returnValue({ locale: 'de_DE', pack }),
        });
        const language = new Language(
            new Mock<TheWestWindow>().Object,
            new Config(),
            storage.Object,
            new Mock<Logger>({ log: Mock.ANY_FUNC }).Object,
        );
        language.init('de_DE', () => undefined);

        const field = (value: string) => new Mock<tw2gui.Textfield>({ getValue: () => value }).Object;
        const output = $('<div>');
        getDuelExperienceFunction(field('10'), field('15'), field('50'), output, language)();
        return output.children();
    }

    it('lets a translation reorder bold XP amounts without treating translated text as HTML', () => {
        const results = duelResults({
            lang_265: 'Sieg: {duelXp} Duell-XP & {xp} XP <extra>',
            lang_266: 'Niederlage: {duelXp} Duell-XP',
        });

        expect(results.first().html()).toBe('Sieg: <b>30</b> Duell-XP &amp; <b>90</b> XP &lt;extra&gt;');
        expect(results.last().html()).toBe('Niederlage: <b>10</b> Duell-XP');
    });

    it('uses older cached duel fragments only for results without a complete template', () => {
        const results = duelResults({
            lang_86: 'Gewinn:',
            lang_87: 'XP und',
            lang_110: 'Duell-XP',
            lang_199: 'Verlust:',
            lang_266: 'Niederlage: -{duelXp}',
        });

        expect(results.first().text()).toBe('Gewinn: 90 XP und 30 Duell-XP');
        expect(results.last().text()).toBe('Niederlage: -10');
    });

    it('falls back to whole English sentences for incomplete fragments', () => {
        const results = duelResults({ lang_86: 'Gewinn:', lang_199: 'Verlust:' });

        expect(results.first().text()).toBe('Victory: You gain 90 XP and 30 duel XP.');
        expect(results.last().text()).toBe('Defeat: You lose 10 duel XP.');
    });
});
