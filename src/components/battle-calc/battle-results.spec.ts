import $ from 'jquery';
import { Config } from '../config/config';
import { getBattleResults, updateBattleResults } from './battle-results';
import { Language } from '../language/language';
import { Mock } from 'ts-mocks';

describe('Battle results', () => {
    it('updates both sides and totals without changing the other tab', () => {
        // assemble
        const language = new Mock<Language>({ getTranslation: id => (id === 252 ? 'HP' : '') }).Object;
        const character = getBattleResults($, new Config(), language);
        const calculator = getBattleResults($, new Config(), language);
        const output = {
            attack: { hit: 21, dodge: 32, resistance: 43, resistance_bonus: 4 },
            defense: { hit: 54, dodge: 65, resistance: 76, resistance_bonus: 8 },
            health: 450,
            damage: 50,
        };
        const values = (root: JQuery) =>
            root
                .find('b')
                .toArray()
                .map(element => element.textContent);

        // act
        updateBattleResults(character, output, language);
        updateBattleResults(calculator, output, language);
        updateBattleResults(calculator, { ...output, health: 500, damage: 60 }, language);

        // assert
        expect(values(character)).toEqual(['21', '32', '43 (+4)', '54', '65', '76 (+8)', '450 HP', '50']);
        expect(values(calculator).slice(-2)).toEqual(['500 HP', '60']);
    });
});
