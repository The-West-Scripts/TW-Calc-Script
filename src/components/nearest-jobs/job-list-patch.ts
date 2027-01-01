import { HiddenTasksWindow, hidTasks } from './hid-tasks';
import { Logger } from '../logger/logger';
import { TheWestWindow } from '../../@types/the-west';

export function jobListMonkeyPatch(logger: Logger, window: TheWestWindow): void {
    // Both job lookups must agree about products missing from the game's public list.
    hidTasks(logger, window);
    jobListDropsItemPatch(window);
    jobListGetJobsIdsByItemIdPatch(window);
    logger.log('jobList monkey patch is finished!');
}

function jobListDropsItemPatch(window: HiddenTasksWindow): void {
    const { JobList } = window;
    const originalFn = JobList.dropsItem;
    JobList.dropsItem = function (itemId: number) {
        // Hidden products are indexed by base ID rather than the full item ID.
        return !!window.hidTasks?.[itemId / 1000] || originalFn.call(this, itemId);
    };
}

function jobListGetJobsIdsByItemIdPatch(window: HiddenTasksWindow): void {
    const { JobList, ItemManager } = window;
    const originalFn = JobList.getJobsIdsByItemId;
    JobList.getJobsIdsByItemId = function (itemId: number) {
        // The game's own lookup still handles ordinary products and map drops.
        const hidden = window.hidTasks?.[itemId / 1000];
        if (!hidden || ItemManager.get(itemId).spec_type === 'mapdrop') {
            return originalFn.call(this, itemId);
        }

        // Keep the legacy job ID range and exclude nonnumeric requirement keys such as inv and eq.
        return Object.keys(hidden)
            .map(Number)
            .filter(jobId => jobId <= 205);
    };
}
