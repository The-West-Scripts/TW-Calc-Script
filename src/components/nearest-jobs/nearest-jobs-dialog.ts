import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { NearestJobs } from './nearest-jobs';
import { TheWestWindow } from '../../@types/the-west';

export class NearestJobsDialog {
    constructor(
        private readonly nearestJobs: NearestJobs,
        private readonly window: TheWestWindow,
        private readonly language: Language,
        private readonly logger: Logger,
    ) {}

    open(): void {
        this.logger.log('opening nearest jobs dialog...');
        const { $, west, JobList } = this.window;
        const scrollPane = new west.gui.Scrollpane();
        const jobs = scrollPane.getContentPane().css({ display: 'flex', flexWrap: 'wrap', gap: 4 });

        // Read the saved selection once, not once per tile.
        const savedJobs = new Set(this.nearestJobs.getJobList());

        // Each tile toggles a saved job; dim jobs that are not on the player's bar.
        JobList.getSortedJobs('id').forEach(job => {
            const jobDiv = $('<div class="job tw-calc-job"></div>')
                .css({ position: 'relative', opacity: savedJobs.has(job.id) ? 1 : 0.5 })
                .attr('title', this.nearestJobs.getJobPopup(job))
                .attr('data-job-id', job.id)
                .on('click', () => this.toggleJob(job.id, jobDiv))
                .append($('<img class="job_icon">').attr({ alt: job.name, src: `/images/jobs/${job.shortname}.png` }));
            jobs.append(jobDiv);
        });

        // Eleven native 54px tiles per row, with room for the scrollbar.
        const width = 654;
        const search = new west.gui.Textfield()
            .setId('TWCalc_NearestJobDialog_Search')
            .setWidth(width - 20)
            .setPlaceholder(this.language.getTranslation(151));
        search.getMainDiv().on('input', () => {
            this.search(jobs, search.getValue());
            scrollPane.scrollToTop();
        });
        const content = $('<div></div>')
            .css({ display: 'grid', gap: 8 })
            .append(search.getMainDiv(), $(scrollPane.getMainDiv()).height(344));
        const dialog = new west.gui.Dialog(this.language.getTranslation(152), content)
            .setWidth(width)
            .addButton(this.language.getTranslation(149), () => {
                // Reset removes the whole list, not just jobs matching the current search.
                new this.window.west.gui.Dialog(this.language.getTranslation(148), this.language.getTranslation(146))
                    .addButton(this.language.getTranslation(149), () => this.nearestJobs.reset())
                    .addButton(this.language.getTranslation(92), () => undefined)
                    .show();
            })
            .addButton(this.language.getTranslation(147));
        dialog.divMain.find('.tw2gui_dialog_content').css('padding-bottom', 12);
        dialog.divMain
            .find('.tw2gui_dialog_actions')
            .css({ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap' });
        dialog.show();
    }

    private toggleJob(jobId: number, tile: JQuery): void {
        // Use the latest list in case another dialog changed it since rendering.
        const jobs = this.nearestJobs.getJobList();
        const index = jobs.indexOf(jobId);

        // Newly selected jobs appear at the end of the bar.
        if (index !== -1) {
            jobs.splice(index, 1);
            tile.css('opacity', '0.5');
        } else {
            jobs.push(jobId);
            tile.css('opacity', '1');
        }

        this.nearestJobs.setJobList(jobs);
    }

    private search(jobsDiv: JQuery, query: string | undefined): void {
        this.logger.log('filtering by query...', query);
        const jobElements = $('.job', jobsDiv);
        jobElements.hide();

        const jobs = this.window.JobList.getSortedJobs('id');
        const search = query?.toLowerCase();
        // Show each matching tile without changing its saved selection.
        jobs.forEach(job => {
            if (search && !job.name.toLowerCase().includes(search)) {
                return;
            }
            $(`.job[data-job-id=${job.id}]`, jobsDiv).show();
        });
    }
}
