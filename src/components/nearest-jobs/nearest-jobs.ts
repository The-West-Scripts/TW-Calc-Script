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
            // Compare all candidate jobs from the same destination in the player's queue.
            this.logger.log(`finding the best nearby job for item = ${itemId}`);
            const { JobList, MessageError } = this.window;
            const lastPosition = getPlayerLastPosition(this.window);
            if (!lastPosition) {
                return MessageError(this.language.getTranslation(227)).show();
            }

            const requests: Array<Promise<JobViewWindowXHRResponse>> = [];
            // Request the nearest location of each job that can produce this item.
            for (const jobId of JobList.getJobsIdsByItemId(itemId)) {
                const job = JobList.getJobById(jobId);
                if (!job) {
                    this.logger.warn(`Job not found (jobId: ${jobId})`);
                    continue;
                }

                // A known job may have no location on this world's map.
                const nearest = findNearestJob(job, lastPosition, map, this.logger);
                if (!nearest) {
                    this.logger.warn(`Could not find a nearest job for (jobId: ${job.id})`, job, lastPosition, map);
                    continue;
                }
                requests.push(this.getJobWindow(job.id, nearest));
            }

            // Missing map data is different from a player not meeting the job requirements.
            if (!requests.length) {
                throw new Error(`Unable to find nearby jobs for item! (itemId: ${itemId})`);
            }

            // Compare in job-list order, not the order in which requests finish.
            Promise.all(requests).then(jobViews => {
                this.errorTracker.execute(() => this.openBestJob(itemId, jobViews));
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

    start(jobId: number, durationSeconds: number): void {
        this.addTaskOrShowJobWindow(jobId, {
            type: 'startJob',
            duration: durationSeconds,
        });
    }

    onJobListChange(callback: (jobList: Array<number>) => void): void {
        this.onJobListChangeCallbacks.push(callback);
    }

    reset(): void {
        this.setJobList([]);
    }

    getJobList(): Array<number> {
        // Ignore empty entries in older comma-separated lists instead of treating them as job zero.
        return this.storage
            .getString(StorageKey.jobList, '')
            .split(',')
            .map(str => str.trim())
            .filter(str => str.length)
            .map(Number);
    }

    setJobList(jobList: Array<number>): void {
        // An empty list represents a reset, not a saved empty job ID.
        this.logger.log('saving nearest job list...', jobList);
        if (jobList.length) {
            this.storage.setString(StorageKey.jobList, jobList.join(','));
        } else {
            this.storage.remove(StorageKey.jobList);
        }

        // Refresh each attached bar after storage reflects the new selection.
        this.onJobListChangeCallbacks.forEach(callback => callback(jobList));
    }

    getJobPopup(job: Job): string {
        // Fall back to the job name while item details are unavailable.
        try {
            if (this.window.ItemManager.isLoaded()) {
                return this.window.GameMap.PopupHandler.getJobPopup(job);
            }
        } catch (error) {
            this.logger.warn('Unable to render the job popup', job.id, error);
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
        // Both bottom-bar styles occupy the same slot.
        const settings = this.settings.get(SettingNumber.NearestJobsBar);
        if (position === 'down') {
            return settings === NearestJobsBarPosition.down || settings === NearestJobsBarPosition.downTransparent;
        }
        if (position === 'up') {
            return settings === NearestJobsBarPosition.up;
        }
        return settings === NearestJobsBarPosition.right;
    }

    private getJobWindow(jobId: number, { x, y }: { x: number; y: number }): Promise<JobViewWindowXHRResponse> {
        // The game returns the player's actual product chances for this location.
        return new Promise(resolve => {
            this.window.Ajax.remoteCallMode<JobViewWindowXHRResponse>('job', 'job', { jobId, x, y }, resolve);
        });
    }

    private openBestJob(itemId: number, jobViews: JobViewWindowXHRResponse[]): void {
        const { JobList, Character, MessageHint } = this.window;
        let bestJob: JobViewWindowXHRResponse | undefined;
        let bestLuck = -Infinity;

        // Each job can qualify through either character level or work points.
        for (const view of jobViews) {
            const job = JobList.getJobById(view.id);
            if (!job) throw new Error(`Job not found (jobId: ${view.id})`);
            const eligible = job.level <= Character.level || job.malus <= view.jobSkillPoints;
            if (!eligible) {
                this.logger.log(`player does not have enough work points or level to start the job = ${view.id}`);
                continue;
            }

            // Zero chance is a valid result; false means the product was not listed.
            const luck = getJobProductLuck(view, itemId);
            if (luck === false) throw new Error('Item is not obtainable from the job!');

            // Keep the first eligible job when multiple jobs have the same chance.
            if (luck > bestLuck) {
                bestLuck = luck;
                bestJob = view;
            }
        }

        // Only open the job window when the player can actually work there.
        if (!bestJob) return MessageHint(this.language.getTranslation(222)).show();
        this.logger.log(`found best job for item = ${itemId}`, bestJob);
        this.search(bestJob.id);
    }

    private addTaskOrShowJobWindow(
        jobId: number,
        taskType: { type: 'startJob'; duration: number } | { type: 'window' },
    ): void {
        // Resolve the destination when the map is ready so earlier queued jobs count.
        this.getMinimap(map => {
            const jobPosition = this.find(jobId, map);
            if (!jobPosition) {
                this.logger.error('Unable to find the nearest job!', jobId, map, jobPosition);
                return this.window.MessageError(this.language.getTranslation(229)).show();
            }

            // Quick-start buttons queue work directly; a normal click opens the job window.
            if (taskType.type === 'startJob') {
                const taskJob = new this.window.TaskJob(jobId, jobPosition.x, jobPosition.y, taskType.duration);
                return this.window.TaskQueue.add(taskJob);
            }

            return this.window.JobWindow.open(jobId, jobPosition.x, jobPosition.y);
        });
    }
}

function getPlayerLastPosition(window: TheWestWindow): { x: number; y: number } | null {
    const { position } = window.Character;
    const { queue } = window.TaskQueue;

    // Tasks without travel leave the previous destination unchanged.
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
    // A missing group has no location to offer for this world.
    const jobGroup = map.job_groups[job.groupid];
    if (!jobGroup) {
        return null;
    }
    let nearest: { x: number; y: number; distance: number } | undefined;
    logger.log(`found the job group for the job (jobId: ${job.id})`, jobGroup);

    // Measure each location from the end of the task queue rather than the current map marker.
    for (const [x, y] of jobGroup) {
        const dx = x - lastPosition.x;
        const dy = y - lastPosition.y;
        const distance = Math.sqrt(dx * dx + dy * dy);

        // Keep the later location on a tie, as the previous distance sort did.
        if (!nearest || distance <= nearest.distance) {
            nearest = { x, y, distance };
        }
    }

    // A present but empty group is inconsistent map data, not an unknown job.
    if (!nearest) {
        throw new Error(`There are no jobs in this job group! (groupId: ${job.groupid}, jobId: ${job.id})`);
    }

    return nearest;
}

function getJobProductLuck(job: JobViewWindowXHRResponse, productId: number): number | false {
    // Compare product chances at the longest available duration for each job.
    const longest = job.durations[job.durations.length - 1];
    const jobProduct = longest?.items.find(item => item.itemid === productId);
    if (!jobProduct) {
        return false;
    }
    return jobProduct.prop + jobProduct.probBonus;
}
