import { CatchErrors } from '../error-tracker/catch-errors';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { getIconButton } from '../tw2-window/icon-button';
import { Job, TheWestWindow } from '../../@types/the-west';
import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { NearestJobs } from './nearest-jobs';
import { NearestJobsBarPosition } from './nearest-jobs.types';
import { SettingNumber } from '../settings/settings.types';
import { Settings } from '../settings/settings';

export class NearestJobsBar {
    constructor(
        private readonly nearestJobs: NearestJobs,
        private readonly window: TheWestWindow,
        private readonly settings: Settings,
        private readonly language: Language,
        private readonly logger: Logger,
        public readonly errorTracker: ErrorTracker,
    ) {}

    @CatchErrors('NearestJobsBar.appendTo')
    appendTo(element: JQuery): void {
        let mainDiv = this.getMainDiv();
        element.append(mainDiv);

        this.nearestJobs.onJobListChange(() => {
            // remove old div
            mainDiv.remove();
            // replace it with new one
            mainDiv = this.getMainDiv();
            // append it to content
            element.append(mainDiv);
        });
    }

    private getMainDiv(): JQuery {
        // Align every tile at the top so text baselines can't make a single row scroll.
        const tileSize = 54;
        const tileStyle = { verticalAlign: 'top', marginTop: 5, marginBottom: 2 };

        // Center the jobs independently when the duel bar makes the shared container wider.
        const scrollPane = new this.window.west.gui.Scrollpane();
        scrollPane.verticalBar.hide();
        const bar = this.window.$('<div></div>').css({
            boxSizing: 'content-box',
            height: tileSize + tileStyle.marginTop + tileStyle.marginBottom,
            margin: '4px auto',
            textAlign: 'left',
        });

        // Keep the opaque frame outside the tiles with equal padding on both sides.
        if (this.settings.get(SettingNumber.NearestJobsBar) === NearestJobsBarPosition.down) {
            bar.css({
                background: 'rgba(29, 28, 28, 0.8)',
                border: '1px solid rgb(100, 100, 100)',
                'border-radius': '2px',
                'box-shadow': 'rgb(0, 0, 0) 0px 0px 1px 1px',
                padding: '0 5px',
            });
        }

        // Saved jobs that no longer exist must not take up a slot.
        this.nearestJobs.getJobList().forEach(jobId => {
            const job = this.window.JobList.getJobById(jobId);
            if (!job) {
                return this.logger.warn(`There is a job saved in the job list which does not exist! (jobId: ${jobId})`);
            }

            // Anchor the search overlay and quick-start buttons to their job tile.
            const jobDiv = this.window
                .$(
                    '<div class="job tw-calc-job" style="position: relative !important; display: inline-block !important;"></div>',
                )
                .css(tileStyle);
            const jobOverlay = this.window.$(`<div class="featured"></div>`);
            jobOverlay.attr('title', this.nearestJobs.getJobPopup(jobId));
            jobOverlay.on('click', () => {
                this.nearestJobs.search(jobId);
            });
            jobDiv.append(jobOverlay);

            if (this.window.Premium.hasBonus('automation')) {
                jobDiv.append(this.getJobStartBtn(job, 'short', 15));
                jobDiv.append(this.getJobStartBtn(job, 'middle', 600));
                jobDiv.append(this.getJobStartBtn(job, 'long', 3600));
            }

            jobDiv.append(`<img alt="${job.name}" src="/images/jobs/${job.shortname}.png" class="job_icon" /></div>`);
            scrollPane.appendContent(jobDiv);
        });

        // Reserve a full tile without .job, which would stretch the gear icon.
        const editJobs = getIconButton(this.window, 'gear', this.language.getTranslation(150), () =>
            this.nearestJobs.dialog.open(),
        );
        const slot = this.window.$('<div></div>').css({
            ...tileStyle,
            display: 'inline-grid',
            placeItems: 'center',
            width: tileSize,
            height: tileSize,
        });
        scrollPane.appendContent(slot.append(editJobs));

        // Fit eight jobs plus Settings before the game's scroll pane takes 15px for its scrollbar.
        const maxTilesPerRow = 9;
        const content = scrollPane.getContentPane();
        const tileCount = content.children().length;
        const rowWidth = Math.min(tileCount, maxTilesPerRow) * tileSize;
        const scrollbarWidth = tileCount > maxTilesPerRow ? 15 : 0;
        content.width(rowWidth);
        return bar.width(rowWidth + scrollbarWidth).append(scrollPane.getMainDiv());
    }

    private getJobStartBtn(job: Job, className: string, duration: number): JQuery {
        const jobStartBtn = this.window.$(
            `<div class="instantwork-${className}" title="${formatDuration(duration)} - ${job.name}"></div>`,
        );
        jobStartBtn.on('click', () => {
            this.nearestJobs.start(job.id, duration);
        });
        return jobStartBtn;
    }
}

function formatDuration(duration: number): string {
    if (duration < 60) {
        return `${duration}s`;
    } else if (duration < 3600) {
        if (duration % 60) {
            return `${Math.floor(duration / 60)}m ${formatDuration(duration % 60)}`;
        }
        return `${Math.floor(duration / 60)}m`;
    } else {
        if (duration % 3600) {
            return `${Math.floor(duration / 3600)}h ${formatDuration(duration % 3600)}`;
        }
        return `${Math.floor(duration / 3600)}h`;
    }
}
