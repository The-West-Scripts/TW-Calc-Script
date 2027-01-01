import { asErrorObject } from './catch-errors';
import { Config } from '../config/config';
import { ErrorLogWindow } from './error-log-window';
import { ErrorWindow } from './error-window';
import { inject, registry, singleton } from 'tsyringe';
import { InvisibleError } from './invisible-error';
import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { OnGoingEntry, TheWestWindow } from '../../@types/the-west';
import { wrapError } from './wrap-error';

@singleton()
@registry([{ token: 'onGoingEntry', useValue: onGoingEntry }])
export class ErrorTracker {
    private readonly log: Array<Error> = [];

    private readonly errorWindow: ErrorWindow;
    private readonly errorLogWindow: ErrorLogWindow;

    constructor(
        @inject('window') private readonly window: TheWestWindow,
        @inject('onGoingEntry') private readonly onGoingEntryFunction: typeof onGoingEntry,
        private readonly logger: Logger,
        private readonly config: Config,
        private readonly language: Language,
    ) {
        this.errorWindow = new ErrorWindow(window, this, logger, config, language);
        this.errorLogWindow = new ErrorLogWindow(window, this, logger, language);
    }

    track(error: Error, component?: string): void {
        // Keep all failures in the local log, even those that do not warrant a notification.
        this.logger.debug('tracking error...', error);
        this.log.push(error);
        this.logger.error(error);

        // Background failures should not interrupt the player.
        if (!(error instanceof InvisibleError)) {
            this.window.WestUi.NotiBar.add(
                this.onGoingEntryFunction(this.window, this.language.getTranslation(256), () => {
                    this.errorWindow.show(error, component);
                }),
            );
        }

        // Include game and script versions so reports can be matched to the affected release.
        this.window.$.get(
            this.config.website + '/service/send-error',
            {
                errorCode: component ? `${component} | ${toString(error)}` : toString(error),
                name: this.window.Character.name,
                id: this.window.Character.playerId,
                server: this.window.Game.gameURL,
                locale: this.window.Game.locale,
                WestCalcVersion: this.config.version,
                GameVersion: this.window.Game.version,
            },
            function () {},
            'jsonp',
        );
    }

    catchErrors<F extends Function>(fn: F): F {
        // The game supplies the callback receiver, which may differ from this tracker.
        const errorTracker = this;
        return function (this: any, ...args: any[]) {
            return errorTracker.execute(() => fn.apply(this, args));
        } as any;
    }

    execute<T>(fn: () => T, message?: string): T | undefined {
        // Isolate a failing component without losing its original stack or caller context.
        try {
            return fn();
        } catch (e) {
            let error = asErrorObject(e);
            if (typeof message === 'string') error = wrapError(error, message);
            this.track(error);
            return undefined;
        }
    }

    open(): void {
        this.errorLogWindow.show(this.log);
    }
}

function toString(error: Error): string {
    // Leave room for the other query parameters in the JSONP request URL.
    return `${error.toString()}\n${error.stack}`.slice(0, 1024);
}

function onGoingEntry(window: TheWestWindow, tooltip: string, cb: () => void): OnGoingEntry {
    const entry = new window.OnGoingEntry();
    entry.init('', cb);
    entry.setTooltip(tooltip);
    entry.setImageClass('hint');
    return entry;
}
