import $ from 'jquery';
import { Chests } from './chests';
import { Config } from '../config/config';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { Game, TheWestWindow } from '../../@types/the-west';
import { Logger } from '../logger/logger';
import { Mock } from 'ts-mocks';

describe('Chests', () => {
    let prefilter: jasmine.Spy;
    let get: jasmine.Spy;
    let track: jasmine.Spy;
    let logError: jasmine.Spy;

    beforeEach(() => {
        // Capture the game's request hook without installing a global prefilter for later specs.
        prefilter = spyOn($, 'ajaxPrefilter');
        get = spyOn($, 'get');
        track = jasmine.createSpy('track');
        logError = jasmine.createSpy('error');
        const game = new Mock<Game>({ version: 2.266 }).Object;
        const chests = new Chests(
            { $, Game: game } as TheWestWindow,
            new Mock<Logger>({ log: Mock.ANY_FUNC, warn: Mock.ANY_FUNC, error: logError }).Object,
            new Config(),
            new Mock<ErrorTracker>({ track }).Object,
        );
        chests.init();
    });

    function request(itemId: number, window = 'itemuse', action = 'use_item') {
        // Give each item use a separate response that the test can complete in any order.
        const xhr = $.Deferred();
        const filter = prefilter.calls.mostRecent().args[1];
        filter({}, { window, action, data: { item_id: itemId } }, xhr);
        return xhr;
    }

    it('exports each chest with its own item ID when responses arrive out of order', async () => {
        // assemble
        const first = request(123);
        const second = request(456);
        const onUsed = jasmine.createSpy('onUsed');
        first.done(onUsed);
        const result = { msg: { effects: [{ type: 'content', items: [{ item_id: 7, count: 2 }] }] } };

        // act
        second.resolve({ msg: { effects: [{ type: 'lottery', items: [{ item_id: 8, count: 1 }] }] } });
        first.resolve(result);
        await Promise.resolve();

        // assert
        expect(onUsed).toHaveBeenCalledOnceWith(result);
        expect(get.calls.allArgs().map(args => args[1])).toEqual([
            { chest: 456, count: 1, content: { 8: 1 }, version: 2.266 },
            { chest: 123, count: 1, content: { 7: 2 }, version: 2.266 },
        ]);
        expect(track).not.toHaveBeenCalled();
    });

    it('lets the game finish item use even if both export and error reporting throw', async () => {
        // assemble
        const exportError = new Error('export failed');
        const reportError = new Error('error reporting failed');
        get.and.throwError(exportError);
        track.and.throwError(reportError);
        const onUsed = jasmine.createSpy('onUsed');
        const result = { msg: { effects: [{ type: 'content', items: [] }] } };

        // act
        request(123).done(onUsed).resolve(result);

        // assert
        expect(onUsed).toHaveBeenCalledOnceWith(result);
        expect(get).not.toHaveBeenCalled();

        // act
        await Promise.resolve();

        // assert
        expect(track).toHaveBeenCalledOnceWith(exportError, 'Chests.trackChest');
        expect(logError).toHaveBeenCalledWith(jasmine.any(String), reportError);
    });

    it('ignores unrelated requests, unsuccessful uses and non-chest effects', async () => {
        // assemble
        const msg = { effects: [{ type: 'content', items: [{ item_id: 7, count: 2 }] }] };

        // act
        request(123, 'shop').resolve({ msg });
        request(123, 'itemuse', 'preview').resolve({ msg });
        request(123).resolve({ error: true, msg });
        request(123).reject();
        request(123).resolve({ msg: { effects: [{ type: 'learn_recipe' }] } });
        await Promise.resolve();

        // assert
        expect(get).not.toHaveBeenCalled();
        expect(track).not.toHaveBeenCalled();
    });
});
