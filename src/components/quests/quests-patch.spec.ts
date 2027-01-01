import $ from 'jquery';
import { Config } from '../config/config';
import { Language } from '../language/language';
import { Mock } from 'ts-mocks';
import { questsMonkeyPatch } from './quests-patch';
import { TheWestWindow } from '../../@types/the-west';

describe('Quest book', () => {
    function questFixture(icons: string) {
        // The game builds the employer header and description before the userscript adds the book.
        const quest = { id: 42, el: $('<div>', document.implementation.createHTMLDocument()) };
        const game = new Mock<TheWestWindow>({
            $,
            Quest: {
                getMinimapLink: () => '',
                render() {
                    this.el.append(`<div class="quest_description_container">
                        <span class="strong" style="line-height: 20px">Employer${icons}</span>
                        <span>Find the <span class="strong">item</span></span>
                    </div>`);
                },
            },
        }).Object;

        // Exercise the patched renderer with the same quest ID in each header layout.
        const language = new Mock<Language>({ getTranslation: () => 'View quest' }).Object;
        questsMonkeyPatch(game, language, new Config());
        return { game, quest };
    }

    it('links the employer header to the current quest without adding links to bold description text', () => {
        // assemble
        const { game, quest } = questFixture('');

        // act
        game.Quest.render.call(quest);

        // assert
        const book = quest.el.find<HTMLAnchorElement>('.quest_calclink');
        expect(book.length).toBe(1);
        expect(book.closest('.quest_description_container > .strong').length).toBe(1);
        const url = new URL(book[0].href);
        expect(url.pathname).toBe('/quests/quest/42');
        expect(url.searchParams.get('utm_source')).toBe('userscript');
        expect(url.searchParams.get('utm_referrer')).toBe('quest-book');
    });

    it('centers the book beside different-sized icons and preserves their right-to-left order', () => {
        // assemble
        const { game, quest } = questFixture(`
            <i class="hourglass_quest" style="float: right; width: 16px; height: 16px"></i>
            <i class="info_point_big" style="float: right; width: 20px; height: 20px"></i>
        `);
        const centerY = (rect: DOMRect) => rect.top + rect.height / 2;

        // act
        game.Quest.render.call(quest);
        // Measure the image box without requesting the game's artwork from the test server.
        quest.el.find('img').removeAttr('src');
        quest.el.appendTo(document.body);
        const book = quest.el.find('.quest_calclink img')[0].getBoundingClientRect();
        const hint = quest.el.find('.info_point_big')[0].getBoundingClientRect();
        const timer = quest.el.find('.hourglass_quest')[0].getBoundingClientRect();
        quest.el.remove();

        // assert
        expect(centerY(book)).toBe(centerY(hint));
        expect(centerY(book)).toBe(centerY(timer));
        expect(book.right).toBeLessThanOrEqual(hint.left);
        expect(hint.right).toBeLessThanOrEqual(timer.left);
    });
});
