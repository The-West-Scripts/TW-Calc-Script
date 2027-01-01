import { CatchErrors } from '../error-tracker/catch-errors';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { MarkOptional, MarkRequired } from 'ts-essentials';
import { TheWestWindow, tw2gui } from '../../@types/the-west';
import {
    TW2WindowOpenOptions,
    TW2WindowOptions,
    TW2WindowPlainText,
    TW2WindowPosition,
    TW2WindowTranslation,
    TW2WindowView,
} from './tw2-window.types';

const defaultOptions: MarkOptional<TW2WindowOptions, 'title'> = {
    reloadable: false,
    fitContent: false,
    size: null,
    content: { marginLeft: 12, marginBottom: 12, marginTop: 12, marginRight: 12 },
};

export class TW2Window<Tab extends string | number = string, TabInitOptions = undefined> {
    protected readonly $: JQueryStatic;
    protected options: Required<TW2WindowOptions>;
    protected readonly views: Record<Tab, TW2WindowView<Tab, TabInitOptions>> = {} as Record<
        Tab,
        TW2WindowView<Tab, TabInitOptions>
    >;

    private win?: tw2gui.Window;

    constructor(
        public readonly id: string,
        public readonly errorTracker: ErrorTracker,
        protected window: TheWestWindow,
        protected readonly language: Language,
        protected logger: Logger,
        options: MarkRequired<Partial<TW2WindowOptions>, 'title'>,
    ) {
        this.options = Object.assign({}, defaultOptions, options);
        this.$ = window.$;
    }

    get tw2win(): tw2gui.Window {
        if (!this.win) {
            throw new Error('Window manipulation before initialization!');
        }
        return this.win;
    }

    @CatchErrors('TW2Window.open')
    public open(options?: Partial<TW2WindowOpenOptions<Tab, TabInitOptions>>): void {
        this.logger.log(`open window "${this.id}"...`, this.options, this.views);

        // Script windows have no game reload action unless a view explicitly enables it.
        const additionalClasses = this.options.reloadable ? '' : 'noreload';
        const title = getTitle(this.language, this.options.title) || '';
        this.win = this.window.wman.open(this.id, title, additionalClasses).setMiniTitle(title);

        // Leave unsized windows at the game's default dimensions.
        if (this.options.size) {
            const { width, height } = this.options.size;
            this.win.setSize(width, height);
        }

        const tabs = Object.values<TW2WindowView<Tab, TabInitOptions>>(this.views);
        // Give each tab a hidden pane so it can be populated only when selected.
        tabs.forEach(tab => {
            const tabTitle = getTitle(this.language, tab.title) || '';

            const { marginLeft, marginRight, marginTop, marginBottom } = this.options.content;
            const pane = this.$(`<div id="tab_${tab.key}"></div>`).css({
                display: 'none',
                overflow: 'hidden',
                margin: `${marginTop}px ${marginRight}px ${marginBottom}px ${marginLeft}px`,
            });
            // Fitted panes fill the window while keeping their configured margins.
            if (this.options.fitContent) {
                pane.css({ position: 'absolute', inset: 0 });
            }
            this.tw2win
                .addTab(tabTitle, tab.key.toString(), () => this.setTab(tab.key, 'tabSwitch'))
                .appendToContentPane(pane);
        });

        // Inactive tabs may still own subscriptions when the window closes.
        this.win.addEventListener('WINDOW_DESTROY', () => {
            // Isolate each cleanup so one failure cannot prevent the remaining tabs from closing.
            tabs.forEach(tab => {
                this.errorTracker.execute(() => tab.destroy?.());
            });
        });

        // Direct links choose a tab; ordinary opens use the first registered view.
        if (options?.tab) {
            this.setTab(options.tab, 'windowOpen', options.tabInitOptions);
        } else if (tabs.length) {
            this.setTab(tabs[0].key, 'windowOpen');
        }

        // Let the game position windows that are not anchored to another window.
        if (options?.position) {
            this.move(options.position);
        }
    }

    @CatchErrors('TW2Window.moveTo')
    public move(position: TW2WindowPosition): void {
        $('.tw2gui_window.tw2gui_win2.' + this.id)
            .css('left', position.x)
            .css('top', position.y);
    }

    @CatchErrors('TW2Window.setOptions')
    public setOptions(options: Partial<TW2WindowOptions>): void {
        Object.assign(this.options, options);
    }

    @CatchErrors('TW2Window.getMainDiv')
    public getMainDiv(): JQuery {
        return this.$(`.${this.id}`);
    }

    @CatchErrors('TW2Window.setTab')
    public setTab(tab: Tab, trigger: 'windowOpen' | 'tabSwitch', tabInitOptions?: TabInitOptions): void {
        // Reject unknown tabs before changing the active tab or showing a loader.
        const tabOptions = this.views[tab];
        this.logger.log(`set tab = ${tab}`, tab, tabOptions, tabInitOptions);
        if (!tabOptions) {
            throw new Error(`Tab "${tab}" does not exist!`);
        }

        // Lightweight tabs render immediately without waiting for a paint.
        if (!tabOptions.loader) {
            this.showTab(tab, tabOptions, () => undefined, tabInitOptions);
            return;
        }

        // Highlight the selection while the game paints the loader. A new window takes longer.
        this.tw2win.showLoader();
        this.tw2win.activateTab(tab.toString());
        const timeout = trigger === 'tabSwitch' ? 50 : 500;
        setTimeout(() => {
            this.showTab(tab, tabOptions, () => this.tw2win.hideLoader(), tabInitOptions);
        }, timeout);
    }

    protected addView(view: TW2WindowView<Tab, TabInitOptions>): void {
        this.views[view.key] = view;
    }

    private getTabMainDiv(tab: Tab): JQuery {
        return this.$(`.tw2gui_window_content_pane > #tab_${tab}`, this.getMainDiv());
    }

    private showTab(
        tab: Tab,
        tabOptions: TW2WindowView<Tab, TabInitOptions>,
        loadCallback: () => void,
        tabInitOptions?: TabInitOptions,
    ): void {
        // Build a fresh view on each visit so it reflects current game state.
        this.tw2win.activateTab(tab.toString());
        const mainDiv = this.errorTracker.execute(() => tabOptions.getMainDiv());
        const pane = this.getTabMainDiv(tabOptions.key);
        pane.empty().append(mainDiv || '');

        // Let the tab initialize its attached controls before revealing the pane.
        this.$('div.tw2gui_window_content_pane > *', this.getMainDiv()).hide();
        this.errorTracker.execute(() => {
            tabOptions.init?.({ loadCallback, options: tabInitOptions });
        });
        pane.fadeIn();
    }
}

function getTitle(language: Language, title?: TW2WindowPlainText | TW2WindowTranslation): string | undefined {
    if (typeof title != 'object') {
        return title;
    }
    return language.getTranslation(title.translation);
}
