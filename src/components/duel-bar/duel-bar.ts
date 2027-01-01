import { CatchErrors } from '../error-tracker/catch-errors';
import { Component } from '../component.types';
import { DuelBarPosition, DuelSearchResponse, DuelWindowPlayer, OnNearbyPlayersChangeCallback } from './duel-bar.types';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { getIconButton } from '../tw2-window/icon-button';
import { inject, singleton } from 'tsyringe';
import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { SettingNumber } from '../settings/settings.types';
import { Settings } from '../settings/settings';
import { TheWestWindow, XHRErrorResponse } from '../../@types/the-west';
import { WaitUntil } from '../../utils/wait-until.decorator';
import { WestCalc } from '../west-calc/west-calc';

@singleton()
export class DuelBar implements Component {
    private readonly updateInterval = 1000;
    private readonly lastPosition: { x: number; y: number } = { x: -1, y: -1 };
    private readonly onNearbyPlayersChangeCallbacks: Array<OnNearbyPlayersChangeCallback> = [];
    private nearbyPlayers: Array<DuelWindowPlayer> = [];

    constructor(
        @inject('window') private window: TheWestWindow,
        private readonly settings: Settings,
        private readonly language: Language,
        private readonly westCalc: WestCalc,
        public readonly logger: Logger,
        public readonly errorTracker: ErrorTracker,
    ) {}

    @WaitUntil<DuelBar>(function (this: DuelBar) {
        const map = this.window.GameMap;
        return typeof map === 'object' && typeof map['calcWayTime'] === 'function';
    })
    @CatchErrors('DuelBar.init')
    init(): void {
        if (this.isEnabled()) {
            // periodically update the duel bar
            this.window.setInterval(() => this.update(), this.updateInterval);
        }
    }

    @CatchErrors('DuelBar.update')
    private update(): void {
        if (
            // if player position changed, update the duel bar
            this.lastPosition.x !== this.window.Character.position.x ||
            this.lastPosition.y !== this.window.Character.position.y
        ) {
            this.logger.log('updating duel bar...');
            // set before the request, so a failed one is neither repeated every second nor blocks later updates
            this.lastPosition.x = this.window.Character.position.x;
            this.lastPosition.y = this.window.Character.position.y;
            this.loadNearbyPlayers(
                this.errorTracker.catchErrors(players => {
                    this.logger.log('duel bar updated', this.lastPosition, players);
                }),
            );
        }
    }

    appendTo(element: JQuery): void {
        let mainDiv: JQuery | undefined;

        this.onNearbyPlayersChange(players => {
            this.logger.log('nearby players list has changed', players);
            if (mainDiv != undefined) {
                // remove old div
                mainDiv.remove();
            }
            // do not show a duel bar when there are no nearby players
            if (players.length === 0) {
                return;
            }
            // replace it with new one
            mainDiv = this.getMainDiv(players);
            // append it to content
            element.append(mainDiv);
        });
    }

    isEnabled(): boolean {
        return this.settings.get(SettingNumber.DuelBar) != DuelBarPosition.hidden;
    }

    isPosition(position: 'up' | 'down'): boolean {
        const settings = this.settings.get(SettingNumber.DuelBar);
        if (position === 'down') {
            return settings === DuelBarPosition.down;
        }
        return settings === DuelBarPosition.up;
    }

    private getMainDiv(players: Array<DuelWindowPlayer>): JQuery {
        // Center just the portraits, even when the jobs bar makes the shared container wider.
        const gap = 5;
        const bar = this.window.$('<div></div>').css({
            display: 'flex',
            position: 'relative',
            width: 'max-content',
            alignItems: 'flex-start',
            gap,
            height: 88,
            margin: '4px auto',
        });

        // Keep each player's duel and profile actions anchored to their portrait.
        players.forEach(player => {
            const wayTime = this.window.GameMap.calcWayTime(this.window.Character.position, {
                x: player.character_x,
                y: player.character_y,
            });

            const title = `${this.language.getTranslation(246)} ${player.player_name} (${wayTime.formatDuration()})`;
            const avatar = this.window.$(`
                <div style="cursor: pointer; position: relative;">
                    <div class="duel-bar-avatar">${player.avatar}</div>
                    <div style="color: #F8C57C; top: 5px; position: absolute; text-align: center; width: 100%; font-weight: bold; text-shadow: 1px 1px 1px black; font-size: 11px;">
                        ${player.duellevel}                    
                    </div>
                    <img alt="${title}" onclick="SaloonWindow.startDuel(${player.player_id}, ${player.alliance_id})" title="${title}" style="position: absolute; bottom: -22px; left: 11px; width: 50px;" src="/images/window/duels/charclass_${player.class}.png">
                    <div class="open_profile" title="${player.player_name}" onclick="PlayerProfileWindow.open(${player.player_id})" style="z-index: 3; width: 20px; height: 20px; display: none; cursor: pointer; position: absolute; left: -10px; top: 20px; background-image: url(/images/map/icons/instant-work-1.png);"></div>
                </div>`);

            avatar.on('mouseover', function () {
                $(this).find('.open_profile').show();
            });

            avatar.on('mouseout', function () {
                $(this).find('.open_profile').hide();
            });

            avatar
                .find('.duel-bar-avatar')
                .attr('title', title)
                .on('click', e => {
                    e.stopPropagation();
                    this.window.SaloonWindow.startDuel(player.player_id, player.alliance_id);
                });

            avatar
                .find('.open_profile')
                .on('mouseover', function () {
                    $(this).css({
                        'background-image': 'url(/images/map/icons/instant-work-1_hover.png)',
                        'margin-top': '-2px',
                        'margin-left': '-2px',
                        width: '24px',
                        height: '25px',
                    });
                })
                .on('mouseout', function () {
                    $(this).css({
                        'background-image': 'url(/images/map/icons/instant-work-1.png)',
                        'margin-top': '0px',
                        'margin-left': '0px',
                        width: '20px',
                        height: '20px',
                    });
                });

            bar.append(avatar);
        });

        // Keep the gear at the top right without counting it in the width of the row.
        const settings = getIconButton(this.window, 'gear', this.language.getTranslation(191), () =>
            this.westCalc.window.openSettings(SettingNumber.DuelBar),
        );
        return bar.append(settings.css({ position: 'absolute', top: 0, left: '100%', marginLeft: gap }));
    }

    private onNearbyPlayersChange(callback: OnNearbyPlayersChangeCallback): void {
        callback(this.nearbyPlayers);
        this.onNearbyPlayersChangeCallbacks.push(callback);
    }

    private loadNearbyPlayers(callback: (players: Array<DuelWindowPlayer>) => void): void {
        // Collect enough opponents to fill one bar before replacing the previous list.
        this.logger.log('loading nearby players...');

        loadNearbyPlayers(
            this.errorTracker,
            this.logger,
            this.window,
            8,
            this.errorTracker.catchErrors(players => {
                // Keep newly opened bars and existing bars on the same search result.
                this.nearbyPlayers = players;

                // Refresh each attached bar before notifying the caller.
                this.onNearbyPlayersChangeCallbacks.forEach(onChange => onChange(players));
                callback(players);
            }),
        );
    }
}

function loadNearbyPlayers(
    errorTracker: ErrorTracker,
    logger: Logger,
    w: TheWestWindow,
    maxPlayers: number,
    callback: (players: Array<DuelWindowPlayer>) => void,
): void {
    // Each search starts on page zero and shares its results across pages.
    const output: DuelWindowPlayer[] = [];
    loadPage(0);

    function loadPage(page: number): void {
        // Search one page at a time so a full bar stops further requests.
        w.$.post(
            '/game.php?window=duel&action=search_op&h=' + w.Player.h,
            { page },
            errorTracker.catchErrors((response: DuelSearchResponse | XHRErrorResponse | null) => {
                // A failed search is not an empty list. Keep the previous opponents visible.
                if (response?.error) {
                    return logger.warn('Unable to load nearby players:', response.msg);
                }

                // Some game responses omit the list without setting the error flag.
                if (!response || !Array.isArray(response.oplist?.pclist)) {
                    return logger.warn('Invalid duel search response: expected an opponent list');
                }

                const { pclist: players, next } = response.oplist;

                // Opponents can repeat across pages; only unique players take a slot.
                for (const player of players) {
                    if (output.some(other => other.player_id === player.player_id)) continue;
                    output.push(player);
                    if (output.length >= maxPlayers) break;
                }

                // Follow the game's next-page flag, but never continue past an empty page.
                if (output.length < maxPlayers && players.length && next) {
                    return loadPage(page + 1);
                }

                // Rank the complete bar by travel time, not by page.
                sortPlayersByDistance(w, output);
                callback(output);
            }),
            'json',
        );
    }
}

function sortPlayersByDistance(w: TheWestWindow, players: Array<DuelWindowPlayer>) {
    players.sort((a, b) => {
        const way_time_1 = w.GameMap.calcWayTime(w.Character.position, {
            x: a.character_x,
            y: a.character_y,
        });
        const way_time_2 = w.GameMap.calcWayTime(w.Character.position, {
            x: b.character_x,
            y: b.character_y,
        });

        return way_time_1 - way_time_2;
    });
}
