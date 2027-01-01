import { CatchErrors } from '../error-tracker/catch-errors';
import { Component } from '../component.types';
import { Config } from '../config/config';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { inject, singleton } from 'tsyringe';
import { ItemUseWindowXHRResponse, TheWestWindow, XHRErrorResponse } from '../../@types/the-west';
import { Logger } from '../logger/logger';

// Ajax.remoteCall passes the game route separately from jQuery's serialized request data.
interface GameRequest extends JQuery.AjaxSettings {
    window?: string;
    action?: string;
}

@singleton()
export class Chests implements Component {
    constructor(
        @inject('window') private window: TheWestWindow,
        private readonly logger: Logger,
        private readonly config: Config,
        public readonly errorTracker: ErrorTracker,
    ) {}

    @CatchErrors('Chests.init')
    init(): void {
        // Observe item use without replacing the game's handler or other add-ons' wrappers.
        this.window.$.ajaxPrefilter('json', (_, request: GameRequest, xhr) => {
            // The prefilter also sees unrelated game requests.
            if (request.window !== 'itemuse' || request.action !== 'use_item') {
                return;
            }

            // Keep each response paired with its own item ID from the original, unserialized options.
            const itemId = typeof request.data === 'object' ? Number(request.data?.item_id) : NaN;
            if (!Number.isSafeInteger(itemId) || itemId <= 0) {
                return this.logger.warn('Cannot track an item use without a valid item ID');
            }

            // Only successful uses can award chest contents.
            xhr.done((response: ItemUseWindowXHRResponse | XHRErrorResponse | null) => {
                if (!response || response.error) {
                    return;
                }

                // The game registers its inventory callback after this prefilter. Let it finish first.
                queueMicrotask(() => {
                    try {
                        this.trackChest(itemId, response);
                    } catch (error) {
                        // Error reporting uses the same JSONP transport as the export.
                        this.logger.error('Failed to report a chest tracking error', error);
                    }
                });
            });
        });
    }

    @CatchErrors('Chests.trackChest')
    trackChest(chestId: number, resObj: ItemUseWindowXHRResponse): void {
        // Ordinary item uses may not have any rewards to export.
        this.logger.log('tracking chest...', chestId, resObj);
        const effects = resObj.msg?.effects;
        if (!effects) {
            return this.logger.log('not tracking chest because the response has no effects');
        }

        const url = this.config.website + '/service/chest-export';

        // Each chest effect represents a separate draw, even when several arrive together.
        for (const effect of effects) {
            // Other effects, such as learning a recipe, do not contain chest rewards.
            if (effect.type !== 'lottery' && effect.type !== 'content') continue;

            const content: Record<number, number> = {};

            // Index the rewards by item ID for the chest export service.
            for (const item of effect.items ?? []) {
                content[item.item_id] = item.count;
            }

            // Keep the game's version with the draw so rewards can be compared across releases.
            const data = { chest: chestId, count: 1, content, version: this.window.Game.version };
            this.logger.log('sending a request to ' + url + ' with data', data);
            this.window.$.get(url, data, () => this.logger.log('chest successfully tracked'), 'jsonp');
        }
    }
}
