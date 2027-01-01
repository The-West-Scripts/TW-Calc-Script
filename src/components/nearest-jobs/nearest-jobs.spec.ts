import { Config } from '../config/config';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { MapAjaxResponse, OnGoingEntry, TheWestWindow } from '../../@types/the-west';
import { Mock } from 'ts-mocks';
import { NearestJobs } from './nearest-jobs';
import { Settings } from '../settings/settings';
import { Storage } from '../storage/storage';

describe('NearestJobs', () => {
    const error = new Error('callback failed');
    const throwError = () => {
        throw error;
    };

    let respond: (data: MapAjaxResponse) => void;
    let track: jasmine.Spy;
    let showError: jasmine.Spy;
    let nearestJobs: NearestJobs;

    beforeEach(() => {
        showError = jasmine.createSpy('showError');
        const window = {
            Character: {},
            TaskQueue: { queue: [] },
            MessageError: (message: string) => ({ show: () => showError(message) }),
            Ajax: {
                get: (_: string, __: string, ___: object, callback: typeof respond) => {
                    respond = callback;
                },
            },
        } as unknown as TheWestWindow;
        const logger = new Mock<Logger>({ log: Mock.ANY_FUNC }).Object;
        const language = new Mock<Language>({ getTranslation: id => `translation ${id}` }).Object;
        const errorTracker = new ErrorTracker(
            window,
            () => new Mock<OnGoingEntry>().Object,
            logger,
            new Config(),
            language,
        );
        track = spyOn(errorTracker, 'track');
        nearestJobs = new NearestJobs(
            window,
            new Mock<Settings>().Object,
            new Mock<Storage>().Object,
            logger,
            language,
            errorTracker,
        );
    });

    it('shows the translated warning when neither a player position nor a queued destination is available', () => {
        nearestJobs.openNearestJobWindowByProductId(42);
        respond({ error: false, job_groups: {}, quest_locations: {}, towns: {} });

        expect(showError).toHaveBeenCalledOnceWith('translation 227');
        expect(track).not.toHaveBeenCalled();
    });

    it('tracks an error of the minimap callback once when the map is fetched', () => {
        nearestJobs.getMinimap(throwError);
        expect(track).not.toHaveBeenCalled();

        respond({ error: false } as MapAjaxResponse);

        expect(track).toHaveBeenCalledOnceWith(error);
    });

    it('tracks an error of the minimap callback once when the map is cached', () => {
        nearestJobs.getMinimap();
        respond({ error: false } as MapAjaxResponse);

        nearestJobs.getMinimap(throwError);

        expect(track).toHaveBeenCalledOnceWith(error);
    });
});
