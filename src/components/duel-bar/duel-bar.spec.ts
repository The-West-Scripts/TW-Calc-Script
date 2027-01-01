import { DuelBar } from './duel-bar';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { Mock } from 'ts-mocks';
import { Settings } from '../settings/settings';
import { TheWestWindow } from '../../@types/the-west';
import { WestCalc } from '../west-calc/west-calc';

describe('DuelBar', () => {
    let duelBar: DuelBar;
    let post: jasmine.Spy;
    let warn: jasmine.Spy;
    let position: { x: number; y: number };

    beforeEach(() => {
        // Keep movement and network responses independent of the game's refresh timer.
        post = jasmine.createSpy('post');
        warn = jasmine.createSpy('warn');
        position = { x: 10, y: 20 };
        duelBar = new DuelBar(
            { $: { post }, Character: { position }, Player: { h: 'h' } } as unknown as TheWestWindow,
            new Mock<Settings>().Object,
            new Mock<Language>().Object,
            {} as WestCalc,
            new Mock<Logger>({ log: Mock.ANY_FUNC, warn }).Object,
            new Mock<ErrorTracker>({ catchErrors: fn => fn }).Object,
        );
    });

    function respond(response: unknown): void {
        // Deliver the result to the most recently requested page.
        post.calls.mostRecent().args[2](response);
    }

    it('reloads players after a move along a single axis, even when the last request failed', () => {
        // assemble
        // The duel bar fixture leaves the first search unanswered.

        // act
        duelBar['update']();
        duelBar['update']();

        // assert
        expect(post).toHaveBeenCalledTimes(1);

        // assemble
        position.x = 11;

        // act
        duelBar['update']();

        // assert
        expect(post).toHaveBeenCalledTimes(2);
    });

    it('stops on a game error without an opponent list and recovers on the next move', () => {
        // assemble
        const changed = jasmine.createSpy('changed');
        duelBar['onNearbyPlayersChange'](changed);
        changed.calls.reset();

        // act
        duelBar['update']();
        respond({ error: true, msg: 'Duels unavailable' });
        duelBar['update']();

        // assert
        expect(warn).toHaveBeenCalledWith(jasmine.any(String), 'Duels unavailable');
        expect(changed).not.toHaveBeenCalled();
        expect(post).toHaveBeenCalledTimes(1);

        // assemble
        position.y++;

        // act
        duelBar['update']();
        respond({ oplist: { pclist: [], next: false } });

        // assert
        expect(changed).toHaveBeenCalledOnceWith([]);
    });

    it('rejects missing or malformed opponent lists instead of publishing an empty result', () => {
        // assemble
        const loaded = jasmine.createSpy('loaded');

        // act
        // Each malformed response must stop its own search without changing the displayed players.
        for (const response of [null, {}, { oplist: { pclist: {} } }]) {
            duelBar['loadNearbyPlayers'](loaded);
            respond(response);
        }

        // assert
        expect(warn).toHaveBeenCalledTimes(3);
        expect(loaded).not.toHaveBeenCalled();
        expect(post).toHaveBeenCalledTimes(3);
    });

    // The game's page controls treat each of these values as the end of the list.
    for (const next of [false, 0, undefined]) {
        it(`stops at a nonempty final page when next is ${next}`, () => {
            // assemble
            const loaded = jasmine.createSpy('loaded');
            const player = { player_id: 1 };

            // act
            duelBar['loadNearbyPlayers'](loaded);
            respond({ oplist: { pclist: [player], next: true } });

            // assert
            expect(post.calls.mostRecent().args[1]).toEqual({ page: 1 });

            // act
            respond({ oplist: { pclist: [player], next } });

            // assert
            expect(post).toHaveBeenCalledTimes(2);
            expect(loaded).toHaveBeenCalledOnceWith([player]);
        });
    }
});
