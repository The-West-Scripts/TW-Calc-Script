import { CatchErrors } from '../error-tracker/catch-errors';
import { Component } from '../component.types';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { inject, singleton } from 'tsyringe';
import { Job, JobViewWindowXHRResponse, MapAjaxResponse, TheWestWindow } from '../../@types/the-west';
import { jobListMonkeyPatch } from './job-list-patch';
import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { NearestJobsBar } from './nearest-jobs-bar';
import { NearestJobsBarPosition } from './nearest-jobs.types';
import { NearestJobsDialog } from './nearest-jobs-dialog';
import { NearestJobsList } from './nearest-jobs-list';
import { SettingNumber } from '../settings/settings.types';
import { Settings } from '../settings/settings';
import { Storage } from '../storage/storage';
import { StorageKey } from '../storage/storage.types';

@singleton()
export class NearestJobs implements Component {
    public readonly dialog: NearestJobsDialog;
    public readonly bar: NearestJobsBar;
    public readonly list: NearestJobsList;

    private map?: MapAjaxResponse;
    private minimapRequest?: JQuery.jqXHR<MapAjaxResponse>;
    private onJobListChangeCallbacks: Array<(jobList: Array<number>) => void> = [];

    constructor(
        @inject('window') private window: TheWestWindow,
        private readonly settings: Settings,
        private readonly storage: Storage,
        private readonly logger: Logger,
        private readonly language: Language,
        public readonly errorTracker: ErrorTracker,
    ) {
        this.dialog = new NearestJobsDialog(this, window, language, this.logger);
        this.bar = new NearestJobsBar(this, window, settings, language, this.logger, this.errorTracker);
        this.list = new NearestJobsList(this, window, language, this.logger, this.errorTracker);
    }

    @CatchErrors('NearestJobs.init')
    init(): void {
        // Hidden products need the patch immediately, but the map can wait for a lookup.
        jobListMonkeyPatch(this.logger, this.window);
    }

    @CatchErrors('NearestJobs.openNearestJobWindowByProductId')
    openNearestJobWindowByProductId(itemId: number): void {
        this.getMinimap(map => {
            this.logger.log(`finding the best nearby job for item = ${itemId}`);
            const { JobList, MessageError, MessageHint } = this.window;
            const lastPosition = getPlayerLastPosition(this.window);
            if (!lastPosition) {
                return MessageError(this.language.getTranslation(227)).show();
            }
            // get job is for that item
            const jobIds = JobList.getJobsIdsByItemId(itemId);
            // based on that job ids get data of those jobs nearest to the player
            const jobPromiseList: Array<Promise<JobViewWindowXHRResponse>> = [];
            jobIds
                .map(jobId => JobList.getJobById(jobId))
                .forEach(job => {
                    if (!job) {
                        return this.logger.warn('A job was expected to be found by its jobId, but it was not!');
                    }
                    const nearestJob = findNearestJob(job, lastPosition, map, this.logger);
                    if (!nearestJob) {
                        this.logger.warn(`Could not find a nearest job for (jobId: ${job.id})`, job, lastPosition, map);
                        return;
                    }
                    jobPromiseList.push(this.getJobWindow(job.id, { x: nearestJob.x, y: nearestJob.y }));
                });
            if (!jobPromiseList.length) {
                throw new Error(`Unable to find nearby jobs for item! (itemId: ${itemId})`);
            }
            const jobs = Promise.all(jobPromiseList);
            jobs.then(jobViews => {
                this.logger.log(`found nearby job views for item = ${itemId}`, jobViews);
                this.errorTracker.execute(() => {
                    let bestLuck = -Infinity;
                    let bestJobIndex = -1;
                    // find job with best luck for that item
                    jobViews.forEach((jobView, index) => {
                        const job = JobList.getJobById(jobView.id);
                        if (!job) {
                            throw new Error('Job not found!');
                        }
                        const isPlayerLevelSatisfied = job.level <= this.window.Character.level;
                        const isWorkPointsSatisfied = job.malus <= jobView.jobSkillPoints;
                        if (!(isPlayerLevelSatisfied || isWorkPointsSatisfied)) {
                            this.logger.log(
                                `player does not have enough work points or level to start the job = ${jobView.id}`,
                            );
                            return;
                        }
                        const luck = getJobProductLuck(jobView, itemId);
                        // the item id is not obtainable from the job, this case should not happen
                        if (luck === false) {
                            throw new Error('Item is not obtainable from the job!');
                        }
                        if (luck > bestLuck) {
                            bestLuck = luck;
                            bestJobIndex = index;
                        }
                    });
                    if (bestJobIndex == -1) {
                        return MessageHint(this.language.getTranslation(222)).show();
                    }
                    // finally open the window!
                    const bestJobView = jobViews[bestJobIndex];
                    this.logger.log(`found best job for item = ${itemId}`, bestJobView);
                    this.addTaskOrShowJobWindow(bestJobView.id, { type: 'window' });
                });
            });
        });
    }

    @CatchErrors('NearestJobs.getMinimap')
    getMinimap(callback?: (map: MapAjaxResponse) => void, showUserMessage = false): void {
        // Both cached and pending actions need the same error handling.
        const onMapReady = () => {
            // A game error can resolve the request without supplying a usable map.
            const map = this.map;
            if (!map || !callback) return;

            // If a .done handler throws, jQuery skips the remaining actions on this request.
            try {
                this.errorTracker.execute(() => callback(map));
            } catch (reportError) {
                this.logger.error('Failed to report a minimap callback error', reportError);
            }
        };

        // Once the map is cached, clicks no longer have to wait for the network.
        if (this.map) {
            return onMapReady();
        }

        // jQuery runs handlers on the same request in click order.
        if (this.minimapRequest?.state() === 'pending') {
            this.minimapRequest.done(onMapReady);
            return;
        }

        // Show the loading notification only for the action that starts the request.
        if (showUserMessage) {
            new this.window.UserMessage(this.language.getTranslation(143), 'success').show();
        }

        // Cache a successful response before any waiting job or quest runs.
        const request = this.window.Ajax.get<MapAjaxResponse>('map', 'get_minimap', {}, data => {
            if (data.error) {
                return new this.window.UserMessage(this.language.getTranslation(228)).show();
            }
            this.map = data;
        });

        // Release failed requests so the next click retries without replaying previous actions.
        this.minimapRequest = request;
        request.always(() => {
            this.minimapRequest = undefined;
        });
        request.done(onMapReady);
    }

    @CatchErrors('NearestJobs.startNearestJob')
    startNearestJob(jobId: number): void {
        this.start(jobId, 3600);
    }

    search(jobId: number): void {
        this.addTaskOrShowJobWindow(jobId, {
            type: 'window',
        });
    }

    /**
     * Start a job.
     * @param jobId
     * @param duration in seconds
     */
    start(jobId: number, duration: number): void {
        this.addTaskOrShowJobWindow(jobId, {
            type: 'startJob',
            duration: duration,
        });
    }

    getJobWindow(jobId: number, coordinates: { x: number; y: number }): Promise<JobViewWindowXHRResponse> {
        return new Promise(resolve => {
            this.window.Ajax.remoteCallMode<JobViewWindowXHRResponse>(
                'job',
                'job',
                { jobId, x: coordinates.x, y: coordinates.y },
                jobView => {
                    resolve(jobView);
                },
            );
        });
    }

    addTaskOrShowJobWindow(jobId: number, taskType: { type: 'startJob'; duration: number } | { type: 'window' }): void {
        this.getMinimap(map => {
            const jobPosition = this.find(jobId, map);
            if (!jobPosition) {
                this.logger.error('Unable to find the nearest job!', jobId, map, jobPosition);
                return this.window.MessageError(this.language.getTranslation(229)).show();
            }

            if (taskType && taskType.type === 'startJob') {
                const taskJob = new this.window.TaskJob(jobId, jobPosition.x, jobPosition.y, taskType.duration);
                return this.window.TaskQueue.add(taskJob);
            }

            return this.window.JobWindow.open(jobId, jobPosition.x, jobPosition.y);
        });
    }

    onJobListChange(callback: (jobList: Array<number>) => void): void {
        this.onJobListChangeCallbacks.push(callback);
    }

    reset(): void {
        this.storage.remove(StorageKey.jobList);
        this.onJobListChangeCallbacks.forEach(callback => callback([]));
    }

    isInJobList(jobId: number): boolean {
        return this.getJobList().indexOf(jobId) !== -1;
    }

    getJobList(): Array<number> {
        if (!this.storage.has(StorageKey.jobList)) {
            return [];
        }
        return this.storage
            .getString(StorageKey.jobList)
            .split(',')
            .map(str => str.trim())
            .filter(str => str.length) // if jobList is an empty string, we would end up with an array of [""]
            .map(Number);
    }

    setJobList(jobList: Array<number>): void {
        this.logger.log('saving nearest job list...', jobList);
        if (jobList.length) {
            this.storage.setString(StorageKey.jobList, jobList.join(','));
        } else {
            this.storage.remove(StorageKey.jobList);
        }
        this.onJobListChangeCallbacks.forEach(callback => callback(jobList));
    }

    getJobPopup(jobId: number): string {
        const job = this.window.JobList.getJobById(jobId);
        if (typeof job === 'undefined') {
            throw new Error(`There is no pop up for provided job id! (jobId: ${jobId})`);
        }
        try {
            if (this.window.ItemManager.isLoaded()) {
                return this.window.GameMap.PopupHandler.getJobPopup(job);
            }
        } catch (_) {
            // pass
        }
        return job.name;
    }

    find(jobId: number, map: MapAjaxResponse): { x: number; y: number; distance: number } | null {
        const lastPosition = getPlayerLastPosition(this.window);
        if (!lastPosition) {
            return null;
        }
        this.logger.log(`player's last position is x: ${lastPosition.x}, y: ${lastPosition.y}`);
        const job = this.window.JobList.getJobById(jobId);
        if (typeof job === 'undefined') {
            throw new Error(`Cannot find job by job id! (jobId: ${jobId})`);
        }
        const nearestJob = findNearestJob(job, lastPosition, map, this.logger);
        this.logger.log(`found the nearest job location for job id: ${jobId}`, nearestJob, lastPosition);
        return nearestJob;
    }

    isPosition(position: 'up' | 'down' | 'right'): boolean {
        const settings = this.settings.get(SettingNumber.NearestJobsBar);
        if (position === 'down') {
            return settings === NearestJobsBarPosition.down || settings === NearestJobsBarPosition.downTransparent;
        } else if (position === 'up') {
            return settings === NearestJobsBarPosition.up;
        }
        return settings === NearestJobsBarPosition.right;
    }
}

function getPlayerLastPosition(window: TheWestWindow): { x: number; y: number } | null {
    const { position } = window.Character;
    const { queue } = window.TaskQueue;

    return queue.reduce<{ x: number; y: number } | null>((lastPosition, task) => {
        const wayData = task.wayData;
        if (wayData.x && wayData.y) {
            return { x: wayData.x, y: wayData.y };
        }
        return lastPosition;
    }, position ?? null);
}

function findNearestJob(
    job: Job,
    lastPosition: { x: number; y: number },
    map: MapAjaxResponse,
    logger: Logger,
): { x: number; y: number; distance: number } | null {
    const jobGroup = map.job_groups[job.groupid];
    if (!jobGroup) {
        return null;
    }
    const jobs: Array<{ x: number; y: number; distance: number }> = [];
    logger.log(`found the job group for the job (jobId: ${job.id})`, jobGroup);

    for (let o = 0; o < jobGroup.length; o++) {
        const a = jobGroup[o][0] - lastPosition.x;
        const b = jobGroup[o][1] - lastPosition.y;
        const distance = Math.sqrt(a * a + b * b);
        jobs.push({
            distance,
            x: jobGroup[o][0],
            y: jobGroup[o][1],
        });
    }

    jobs.sort((e, t) => {
        return e.distance > t.distance ? 1 : -1;
    });
    logger.log('jobs were sorted by distance', jobs);

    if (!jobs.length) {
        throw new Error(`There are no jobs in this job group! (groupId: ${job.groupid}, jobId: ${job.id})`);
    }

    return jobs[0];
}

function getJobProductLuck(job: JobViewWindowXHRResponse, productId: number): number | false {
    if (!job.durations.length) {
        // TODO: find out if we should throw an error
        return false; // no job durations (can this even happen?), we are not able to do that job I suppose
    }
    const jobDurations = job.durations[job.durations.length - 1]; // maximum possible job duration
    const jobProduct = jobDurations.items.find(item => item.itemid === productId);
    if (!jobProduct) {
        return false;
    }
    return jobProduct.prop + jobProduct.probBonus;
}
