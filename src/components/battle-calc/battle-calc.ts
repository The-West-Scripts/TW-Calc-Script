import { BattleCalcWindow, BattleCoreCalc } from './battle-calc.types';
import { CatchErrors } from '../error-tracker/catch-errors';
import { Component } from '../component.types';
import { Config } from '../config/config';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { inject, singleton } from 'tsyringe';
import { Logger } from '../logger/logger';
import { MarkRequired } from 'ts-essentials';

const MAX_LOAD_ATTEMPTS = 3;

@singleton()
export class BattleCalc implements Component {
    private loading = false;

    constructor(
        @inject('window') private window: BattleCalcWindow,
        private config: Config,
        private readonly logger: Logger,
        public readonly errorTracker: ErrorTracker,
    ) {}

    @CatchErrors('BattleCalc.init')
    init(): void {
        this.load();
    }

    load(): void {
        // Both calculator tabs can request the same core during startup or a retry.
        if (this.isAvailable() || this.loading) {
            return;
        }

        // Keep the load in progress across the delays between attempts.
        this.loading = true;
        this.attemptLoad(1);
    }

    isAvailable(): boolean {
        return isAvailable(this.window);
    }

    getInstance(): BattleCoreCalc {
        // An open tab can outlive a failed script request.
        const window = this.window;
        if (!isAvailable(window)) {
            throw new Error(`Battle calc core is not loaded yet!`);
        }
        return window.BattleCalc;
    }

    private attemptLoad(attempt: number): void {
        this.window.$.getScript(this.config.website + '/js/battle-calculator-core.js')
            .done(() => {
                this.loading = false;
            })
            .fail(() => {
                this.logger.error(`failed to load battle calc core (attempt ${attempt}/${MAX_LOAD_ATTEMPTS})`);

                // Once retries run out, reopening a tab can start a fresh load.
                if (attempt >= MAX_LOAD_ATTEMPTS) {
                    this.loading = false;
                    return;
                }

                // Space out retries after a failed or cancelled script request.
                this.window.setTimeout(() => this.attemptLoad(attempt + 1), attempt * 2000);
            });
    }
}

function isAvailable(window: BattleCalcWindow): window is MarkRequired<BattleCalcWindow, 'BattleCalc'> {
    return window.hasOwnProperty('BattleCalc') && window.BattleCalc !== undefined;
}
