import $ from 'jquery';
import { Config } from '../config/config';
import { Language } from '../language/language';
import { Mock } from 'ts-mocks';
import { questsMonkeyPatch } from './quests-patch';
import { TheWestWindow } from '../../@types/the-west';

describe('Quest book', () => {
    it('links the employer header to the current quest without adding links to bold description text', () => {
        // assemble
        const quest = { id: 42, el: $('<div>', document.implementation.createHTMLDocument()) };
        const game = new Mock<TheWestWindow>({
            $,
            Quest: {
                getMinimapLink: () => '',
                render() {
                    this.el.append(`<div class="quest_description_container">
                        <span class="strong">Employer<i class="hourglass_quest"></i></span>
                        <span>Find the <span class="strong">item</span></span>
                    </div>`);
                },
            },
        }).Object;
        const language = new Mock<Language>({ getTranslation: () => 'View quest' }).Object;
        questsMonkeyPatch(game, language, new Config());

        // act
        game.Quest.render.call(quest);

        // assert
        const book = quest.el.find<HTMLAnchorElement>('.quest_calclink');
        expect(book.length).toBe(1);
        expect(book.siblings('.hourglass_quest').length).toBe(1);
        const url = new URL(book[0].href);
        expect(url.pathname).toBe('/quests/quest/42');
        expect(url.searchParams.get('utm_source')).toBe('userscript');
        expect(url.searchParams.get('utm_referrer')).toBe('quest-book');
    });
});
