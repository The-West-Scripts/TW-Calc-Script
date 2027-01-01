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
        post.calls.mostRecent().args[2](response);
    }

    // the request is never answered, as if it had failed
    it('reloads players after a move along a single axis, even when the last request failed', () => {
        duelBar['update']();
        duelBar['update']();
        expect(post).toHaveBeenCalledTimes(1);

        position.x = 11;
        duelBar['update']();
        expect(post).toHaveBeenCalledTimes(2);
    });

    it('stops on a game error without an opponent list and recovers on the next move', () => {
        const changed = jasmine.createSpy('changed');
        duelBar['onNearbyPlayersChange'](changed);
        changed.calls.reset();

        duelBar['update']();
        respond({ error: true, msg: 'Duels unavailable' });
        duelBar['update']();
        expect(warn).toHaveBeenCalledWith(jasmine.any(String), 'Duels unavailable');
        expect(changed).not.toHaveBeenCalled();
        expect(post).toHaveBeenCalledTimes(1);

        position.y++;
        duelBar['update']();
        respond({ oplist: { pclist: [], next: false } });
        expect(changed).toHaveBeenCalledOnceWith([]);
    });

    it('rejects missing or malformed opponent lists instead of publishing an empty result', () => {
        const loaded = jasmine.createSpy('loaded');
        for (const response of [null, {}, { oplist: { pclist: {} } }]) {
            duelBar['loadNearbyPlayers'](loaded);
            respond(response);
        }

        expect(warn).toHaveBeenCalledTimes(3);
        expect(loaded).not.toHaveBeenCalled();
        expect(post).toHaveBeenCalledTimes(3);
    });

    for (const next of [false, 0, undefined]) {
        it(`stops at a nonempty final page when next is ${next}`, () => {
            const loaded = jasmine.createSpy('loaded');
            const player = { player_id: 1 };
            duelBar['loadNearbyPlayers'](loaded);
            respond({ oplist: { pclist: [player], next: true } });
            expect(post.calls.mostRecent().args[1]).toEqual({ page: 1 });
            respond({ oplist: { pclist: [player], next } });

            expect(post).toHaveBeenCalledTimes(2);
            expect(loaded).toHaveBeenCalledOnceWith([player]);
        });
    }
});
