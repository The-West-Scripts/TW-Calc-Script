import { CatchErrors } from '../error-tracker/catch-errors';
import { Component } from '../component.types';
import { Config } from '../config/config';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { inject, singleton } from 'tsyringe';
import { ItemUseWindowXHRResponse, TheWestWindow, XHRErrorResponse } from '../../@types/the-west';
import { Logger } from '../logger/logger';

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
        // Ajax.remoteCall passes the item ID in the original options, before jQuery serializes the data.
        this.window.$.ajaxPrefilter('json', (_, request: GameRequest, xhr) => {
            if (request.window !== 'itemuse' || request.action !== 'use_item') {
                return;
            }
            const itemId = typeof request.data === 'object' ? Number(request.data?.item_id) : NaN;
            if (!Number.isSafeInteger(itemId) || itemId <= 0) {
                return this.logger.warn('Cannot track an item use without a valid item ID');
            }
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
        this.logger.log('tracking chest...', chestId, resObj);
        const { Game, $ } = this.window;
        if (!resObj.msg || !resObj.msg.effects) {
            return this.logger.log('not tracking chest because there are no effect in response object');
        }
        resObj.msg.effects.forEach(effect => {
            if (effect.type == 'lottery' || effect.type == 'content') {
                const url = this.config.website + '/service/chest-export';
                const data = {
                    chest: chestId,
                    count: 1,
                    content: {} as Record<number, number>,
                    version: Game.version,
                };
                (effect.items || []).forEach(item => {
                    data.content[item.item_id] = item.count;
                });
                this.logger.log('sending a request to ' + url + ' with data', data);
                $.get(
                    url,
                    data,
                    () => {
                        this.logger.log('chest successfully tracked');
                    },
                    'jsonp',
                );
            }
        });
    }
}
