import $ from 'jquery';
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

    const map: MapAjaxResponse = { error: false, job_groups: {}, quest_locations: {}, towns: {} };
    let request: JQuery.Deferred<MapAjaxResponse>;
    let queuedJobs: number[];
    let get: jasmine.Spy;
    let track: jasmine.Spy;
    let logError: jasmine.Spy;
    let showError: jasmine.Spy;
    let nearestJobs: NearestJobs;
    let window: TheWestWindow;

    beforeEach(() => {
        // Model the game's jqXHR so each test can control when pending actions run.
        showError = jasmine.createSpy('showError');
        queuedJobs = [];
        get = jasmine
            .createSpy('get')
            .and.callFake((_: string, __: string, ___: object, callback: (data: MapAjaxResponse) => void) => {
                request = $.Deferred<MapAjaxResponse>();
                return request.done(callback);
            });

        // Capture job order and player-facing errors without opening any game windows.
        window = {
            Character: {},
            JobList: {},
            TaskJob: class {
                constructor(readonly id: number) {}
            },
            TaskQueue: { queue: [], add: (job: { id: number }) => queuedJobs.push(job.id) },
            MessageError: (message: string) => ({ show: () => showError(message) }),
            UserMessage: class {
                constructor(private readonly message: string) {}
                show() {
                    showError(this.message);
                }
            },
            Ajax: { get },
        } as unknown as TheWestWindow;

        // Keep real callback isolation while intercepting error reports.
        logError = jasmine.createSpy('error');
        const logger = new Mock<Logger>({ log: Mock.ANY_FUNC, error: logError }).Object;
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

    it('loads the minimap on first use rather than during startup, then reuses it', () => {
        // assemble
        const loaded = jasmine.createSpy('loaded');

        // act
        jasmine.clock().withMock(() => nearestJobs.init());

        // assert
        expect(track).not.toHaveBeenCalled();
        expect(get).not.toHaveBeenCalled();

        // act
        nearestJobs.getMinimap(loaded);
        request.resolve(map);
        nearestJobs.getMinimap(loaded);

        // assert
        expect(get).toHaveBeenCalledTimes(1);
        expect(loaded.calls.allArgs()).toEqual([[map], [map]]);
    });

    it('queues quick job starts in click order using one minimap request', () => {
        // assemble
        spyOn(nearestJobs, 'find').and.returnValue({ x: 10, y: 20, distance: 0 });

        // act
        nearestJobs.start(1, 15);
        nearestJobs.start(2, 3600);

        // assert
        expect(get).toHaveBeenCalledTimes(1);
        expect(queuedJobs).toEqual([]);

        // act
        request.resolve(map);

        // assert
        expect(queuedJobs).toEqual([1, 2]);
    });

    it('retries after transport and game errors without replaying failed actions', () => {
        // assemble
        const failed = jasmine.createSpy('failed');
        const loaded = jasmine.createSpy('loaded');

        // act
        nearestJobs.getMinimap(failed);
        nearestJobs.getMinimap(failed);
        request.reject();

        // assert
        expect(get).toHaveBeenCalledTimes(1);
        expect(failed).not.toHaveBeenCalled();

        // act
        nearestJobs.getMinimap(failed);
        request.resolve({ ...map, error: true });

        // assert
        expect(showError).toHaveBeenCalledOnceWith('translation 228');

        // act
        nearestJobs.getMinimap(loaded);
        request.resolve(map);

        // assert
        expect(get).toHaveBeenCalledTimes(3);
        expect(failed).not.toHaveBeenCalled();
        expect(loaded).toHaveBeenCalledOnceWith(map);
    });

    it('shows the translated warning when neither a player position nor a queued destination is available', () => {
        // assemble
        // The nearestJobs fixture has no character position or queued tasks.

        // act
        nearestJobs.openNearestJobWindowByProductId(42);
        request.resolve(map);

        // assert
        expect(showError).toHaveBeenCalledOnceWith('translation 227');
        expect(track).not.toHaveBeenCalled();
    });

    it('opens the nearest location of the best eligible job regardless of reply order', async () => {
        // assemble
        const fetchJob = jasmine.createSpy('fetchJob');
        const open = jasmine.createSpy('open');
        window.Ajax.remoteCallMode = fetchJob;
        window.JobWindow = { open };
        window.Character.position = { x: 10, y: 10 };
        window.Character.level = 5;
        window.JobList.getJobsIdsByItemId = () => [1, 2, 3];
        window.JobList.getJobById = id => ({ id, groupid: id, level: id * 5, malus: 10, name: '', shortname: '' });
        const reply = (requestIndex: number, jobSkillPoints: number, chance: number) => {
            // Respond for the job actually requested, not an ID supplied by the test.
            const [, , { jobId }, callback] = fetchJob.calls.argsFor(requestIndex);
            callback({
                id: jobId,
                jobSkillPoints,
                durations: [{ items: [{ itemid: 42, prop: chance, probBonus: 0 }] }],
            });
        };

        // act
        nearestJobs.openNearestJobWindowByProductId(42);
        request.resolve({
            ...map,
            job_groups: {
                1: [[1, 1]],
                2: [
                    [9, 8],
                    [11, 12],
                    [5, 5],
                ],
                3: [[20, 20]],
            },
        });

        // assert
        expect(fetchJob.calls.allArgs()).toEqual([
            ['job', 'job', { jobId: 1, x: 1, y: 1 }, jasmine.any(Function)],
            ['job', 'job', { jobId: 2, x: 11, y: 12 }, jasmine.any(Function)],
            ['job', 'job', { jobId: 3, x: 20, y: 20 }, jasmine.any(Function)],
        ]);

        // act
        reply(2, 0, 90);
        reply(1, 10, 50);
        reply(0, 0, 20);
        // Allow the combined job responses to reach the window before checking the selection.
        await new Promise(resolve => setTimeout(resolve));

        // assert
        expect(open).toHaveBeenCalledOnceWith(2, 11, 12);
        expect(track).not.toHaveBeenCalled();
    });

    it('tracks a throwing minimap callback once and still runs the next action', () => {
        // assemble
        const loaded = jasmine.createSpy('loaded');

        // act
        nearestJobs.getMinimap(throwError);
        nearestJobs.getMinimap(loaded);

        // assert
        expect(track).not.toHaveBeenCalled();

        // act
        request.resolve(map);

        // assert
        expect(track).toHaveBeenCalledOnceWith(error);
        expect(loaded).toHaveBeenCalledOnceWith(map);
    });

    it('starts the next job even when reporting a minimap callback error throws', () => {
        // assemble
        const reportError = new Error('error reporting failed');
        track.and.throwError(reportError);
        spyOn(nearestJobs, 'find').and.returnValue({ x: 10, y: 20, distance: 0 });

        // act
        nearestJobs.getMinimap(throwError);
        nearestJobs.start(2, 3600);
        request.resolve(map);

        // assert
        expect(queuedJobs).toEqual([2]);
        expect(track).toHaveBeenCalledOnceWith(error);
        expect(logError).toHaveBeenCalledOnceWith(jasmine.any(String), reportError);
    });

    it('tracks an error of the minimap callback once when the map is cached', () => {
        // assemble
        nearestJobs.getMinimap();
        request.resolve(map);

        // act
        nearestJobs.getMinimap(throwError);

        // assert
        expect(track).toHaveBeenCalledOnceWith(error);
    });
});
