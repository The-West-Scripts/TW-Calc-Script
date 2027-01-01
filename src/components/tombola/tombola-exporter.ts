import {
    AllTombolaInfo,
    Spin,
    TombolaKey,
    TombolaLevel,
    TombolaStorage,
    TWCalcEventName,
} from './tombola-exporter.types';
import { CatchErrors } from '../error-tracker/catch-errors';
import { Component } from '../component.types';
import { Config } from '../config/config';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { inject, singleton } from 'tsyringe';
import { InvisibleError } from '../error-tracker/invisible-error';
import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { StorageKey } from '../storage/storage.types';
import { TheWestWindow, WheelofFortuneGambleXHRResponse, WofData } from '../../@types/the-west';
import { Storage as TWCalcStorage } from '../storage/storage';
import { wofPatch } from './wof-patch';

// Legacy storage keys use the array index as the event ID. Preserve this order.
const events = ['Hearts', 'Easter', 'Independence', 'Octoberfest', 'DayOfDead'];

const translations: Record<TWCalcEventName, number> = {
    easter: 195,
    independence: 196,
    valentine: 194,
    octoberfest: 197,
    dotd: 198,
    fair: 174,
};

@singleton()
export class TombolaExporter implements Component {
    private tombolaInfo: AllTombolaInfo | undefined;
    private callbackList: Array<(tombolaInfo: AllTombolaInfo) => void> = [];

    constructor(
        @inject('window') private window: TheWestWindow,
        @inject('localStorage') private readonly localStorage: WindowLocalStorage['localStorage'],
        private readonly storage: TWCalcStorage,
        private readonly logger: Logger,
        private readonly config: Config,
        private readonly language: Language,
        public readonly errorTracker: ErrorTracker,
    ) {}

    @CatchErrors('TombolaExporter.init')
    init(): void {
        // Bring saved statistics up to date before recording new spins.
        this.migrate();
        wofPatch(this.window, (action, wofid, data, response) =>
            this.errorTracker.execute(() => this.onWheelOfFortuneSpin({ ...data, action, wofid }, response)),
        );
    }

    @CatchErrors('TombolaExporter.onWheelOfFortuneSpin')
    private onWheelOfFortuneSpin(data: WofData, response: WheelofFortuneGambleXHRResponse): void {
        this.logger.log('new tombola spin', data, response);
        const eventType = this.getCurrentEvent();
        const tombolaId = data.wofid;

        // The travelling fair reports the item and category as a pair.
        if (tombolaId === 1) {
            if (!response.picked) {
                throw new Error('Invalid tombola! (wofId = 1)');
            }
            // Numeric 1 is free; the string '1' means bonds and '2' means nuggets.
            const isFree = response.payid === 1;
            return this.save(
                {
                    tombolaId,
                    prize: response.picked[0],
                    category: response.picked[1],
                },
                isFree,
            );
        }

        // The Valentine wheel keeps its free-spin flag on the game model.
        if (response.prize) {
            const prize = response.prize.itemId;
            const isFree = !!this.window.west.wof.WofManager.wofs.heartswof.mode.free;
            return this.save(
                {
                    tombolaId,
                    prize,
                    category: 0,
                },
                isFree,
            );
        }

        // Day of the Dead reports the current reward on the last stage, not in outcome.
        if (response.cost && response.stages) {
            const category = response.stages.length - 1;
            const prize = response.stages[category].rewards.item;

            // The game numbers cards from right to left, starting at zero.
            if (data.action === 'gamble') {
                const card = Number(data.card || response.card);
                let level = 'Right_card';
                if (card === 1) level = 'Middle_card';
                if (card === 2) level = 'Left_card';
                return this.save({ tombolaId, prize, category, level }, true);
            }

            // Only paid changes award another prize. Ending the round is not a new spin.
            if (data.action === 'bribe' || data.action === 'change') {
                this.save({ tombolaId, prize, category, level: 'After_bribe' }, false);
            }
            return;
        }

        // Only successful seasonal spins have a prize to record.
        if (!eventType) {
            return this.logger.warn('Unknown event type!', eventType);
        }
        if (response.failed || (!response.itemId && !response.outcome)) {
            return this.logger.warn('Unable to process WoF response!', response);
        }

        // Octoberfest reports ordinary prizes directly and upgrades under outcome.
        const enhancement = response.itemEnhance || response.outcome?.itemEnhance;
        const prize = response.itemId || response.outcome?.itemId || 0;
        let category = 0;
        if (enhancement === 25) category = 1;
        if (enhancement === 150) category = 2;
        if (enhancement === 800) category = 3;

        // Zero is a real stake. Bribes can report it only on the response; construction_id is unrelated.
        const level = data.enhance ?? response.enhance ?? undefined;
        const spin = { tombolaId, prize, category, level };

        // Local totals need only the category, but the export service rejects a missing level.
        if (level === undefined) {
            this.addSpinToStorage(spin, true);
            throw InvisibleError.of(
                new Error(
                    `Unable to resolve the tombola level! event=${eventType} ` +
                        `data=${JSON.stringify(data)} response=[${Object.keys(response).join(', ')}]`,
                ),
            );
        }

        // Preserve the existing free-spin count for events without a payment distinction here.
        this.save(spin, true);
    }

    getEventTranslation(type: TWCalcEventName): string {
        return this.language.getTranslation(translations[type]);
    }

    addTombolaInfo(tombola: AllTombolaInfo): void {
        this.tombolaInfo = tombola;

        // Each view waiting on the hosted list needs the same event metadata once.
        this.callbackList.forEach(callback => callback(tombola));
        this.callbackList = [];
    }

    getFromStorage(): TombolaStorage {
        return this.storage.getObject<TombolaStorage>(StorageKey.tombola, {});
    }

    getTombolaInfo(callback: (tombolaInfo: AllTombolaInfo) => void): void {
        // Reuse the hosted list when the player reopens the tab.
        if (this.tombolaInfo) {
            return callback(this.tombolaInfo);
        }

        // The response calls TW_Calc.addTombolaInfo rather than a jQuery success handler.
        this.callbackList.push(callback);
        this.logger.log('loading tombola list...');
        this.window.$.get(this.config.website + '/service/tombola-list', () => undefined, 'jsonp');
    }

    private save(spin: Spin, isFree: boolean): void {
        this.logger.log('saving tombola...', spin, { isFree });
        this.exportSpin(spin);
        this.addSpinToStorage(spin, isFree);
    }

    private getCurrentEvent(): string | null {
        const eventIndex = events.findIndex(event => this.window.Game.sesData.hasOwnProperty(event));
        return eventIndex ? events[eventIndex] : null;
    }

    private exportSpin(spin: Spin): void {
        const { $ } = this.window;
        $.get(this.config.website + '/service/tombola-export', spin, null, 'jsonp')
            .done(resp => {
                this.logger.log('tombola exported', resp);
            })
            .fail((_jqXHR, textStatus: string, error: unknown) => {
                // Accepted exports return a script instead of jQuery's JSONP callback.
                // Rejected exports report an HTTP error rather than a parsererror.
                if (textStatus === 'parsererror') {
                    this.logger.log('tombola exported', spin);
                    return;
                }

                this.logger.warn('unable to export the tombola spin', spin, textStatus, error);
            });
    }

    private addSpinToStorage(spin: Spin, isFree: boolean): void {
        // Keep separate totals for each wheel, including wheels not yet seen on this device.
        const { category, prize, tombolaId } = spin;
        const tombolas = this.getFromStorage();
        tombolas[tombolaId] ??= {
            key: tombolaId,
            spins: { free: 0, total: 0 },
            levels: {},
        };
        const { spins, levels } = tombolas[tombolaId];
        spins.total++;
        if (isFree) {
            spins.free++;
        }

        // The same prize can occur in multiple categories on a single wheel.
        levels[category] ??= {};

        // Imported backups can store prize counts as strings, so add numerically.
        levels[category][prize] = Number(levels[category][prize] ?? 0) + 1;
        this.storage.setObject(StorageKey.tombola, tombolas);
    }

    private migrate(): void {
        // Never overwrite newer statistics with legacy entries left in local storage.
        if (this.storage.has(StorageKey.tombola)) {
            return;
        }
        this.logger.log('migrating from tombola v1...');
        const data: TombolaStorage = {};
        const localStorage = this.localStorage;

        // Each legacy prize key represents one wheel; spin counts live under separate keys.
        for (const key in localStorage) {
            if (!localStorage.hasOwnProperty(key)) {
                continue;
            }

            const match = key.match(/^TWCalc_Tombola_(\d+_\d+_\d+|\d+)$/);
            if (!match) {
                continue;
            }
            const rawKey = match[1];
            const tombolaKey = parseKey(rawKey);
            if (!tombolaKey) {
                this.logger.log(`could not parse tombola key ${rawKey}...`);
                continue;
            }

            // Skip an unreadable wheel without losing statistics from other events.
            let tombola: TombolaLevel[];
            try {
                tombola = JSON.parse(localStorage.getItem(key) || '[]');
            } catch (e) {
                this.logger.warn('Invalid tombola data', key, e);
                continue;
            }
            if (!Array.isArray(tombola)) {
                this.logger.warn('Expected a list of tombola levels', key);
                continue;
            }

            // The travelling fair never stored spin totals. Other wheels may have only prizes.
            let tombolaSpins = { total: 0, free: 0 };
            if (typeof tombolaKey !== 'number') {
                try {
                    const spins = localStorage.getItem(`TWCalc_Tombola_Spins_${tombolaKey.id}_${tombolaKey.year}`);
                    if (spins) tombolaSpins = JSON.parse(spins);
                } catch (e) {
                    this.logger.warn('Invalid tombola spin counts', key, e);
                }
            }

            const levels: Record<number, TombolaLevel> = {};
            // Preserve each array index as the category ID in the new prize table.
            tombola.forEach((items, level) => {
                levels[level] = items;
            });

            const id = typeof tombolaKey === 'number' ? tombolaKey : tombolaKey.id;
            data[id] = {
                key: tombolaKey,
                spins: tombolaSpins,
                levels,
            };
        }

        // Publish the combined table only after all legacy keys have been read.
        this.storage.setObject(StorageKey.tombola, data);
        this.logger.log('migration finished!', data);
    }
}

function parseKey(key: string): number | TombolaKey | undefined {
    // Only the travelling fair omits the year and event index.
    if (key === '1') {
        return 1;
    }
    const match = key.match(/^(\d+)_(\d+)_(\d+)$/);
    if (!match) {
        return;
    }
    return {
        id: Number(match[1]),
        year: Number(match[2]),
        type: events[Number(match[3])],
    };
}
