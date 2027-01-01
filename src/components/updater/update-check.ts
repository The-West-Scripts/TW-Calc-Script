import en_us from '../language/en_us';
import { UPDATE_URL, VERSION, WEBSITE } from '../../constants';
import type { TheWestWindow } from '../../@types/the-west';
import type { UpdaterResponse } from './updater.types';

export type UpdateWindow = TheWestWindow & {
    TWCalc_updaterCallback?: (response: UpdaterResponse) => void;
};

// Give the normal language fetch (4s) time to finish. Recovery needs neither the menu nor the app container.
export function scheduleUpdateFallback(window: Window): void {
    const game = window as UpdateWindow;
    const timer = setInterval(() => {
        if (game.TWCalc_updaterCallback) {
            clearInterval(timer);
            return;
        }
        if (
            !game.Game?.gameURL ||
            !game.Game.locale ||
            (game.Character?.playerId ?? 0) <= 0 ||
            typeof game.$?.get !== 'function'
        ) {
            return;
        }
        clearInterval(timer);
        try {
            checkForUpdates(game, VERSION);
        } catch (error) {
            game.console.error('TW-Calc: recovery update check failed', error);
        }
    }, 5000);
}

export function checkForUpdates(
    window: UpdateWindow,
    installedVersion: string,
    onResponse?: (response: UpdaterResponse, version: string, updateAvailable: boolean) => void,
): void {
    // The service calls this fixed global. Claim it before sending, including across duplicate injections.
    if (window.TWCalc_updaterCallback) return;
    const version = installedVersion.split('+')[0];
    window.TWCalc_updaterCallback = response => {
        const updateAvailable = response.version !== version && response.beta_version !== version;
        if (onResponse) {
            try {
                onResponse(response, version, updateAvailable);
                return;
            } catch (error) {
                window.console.error('TW-Calc: update dialog failed, using browser confirmation', error);
            }
        }
        if (updateAvailable) {
            confirmUpdate(window, version, response.version);
        }
    };
    try {
        window.$.get(
            WEBSITE + '/service/updater',
            {
                name: window.Character.name,
                id: window.Character.playerId,
                world: window.Game.gameURL,
                locale: window.Game.locale,
                TWCalc: version,
            },
            () => undefined,
            'jsonp',
        );
    } catch (error) {
        // A synchronous failure did not start a request. Leave the fallback free to retry.
        delete window.TWCalc_updaterCallback;
        throw error;
    }
}

export function confirmUpdate(
    window: Window,
    current: string,
    latest: string,
    translate: (id: 77 | 79 | 111) => string = id => en_us[`lang_${id}`],
): void {
    const message = `${translate(77)}\n\n${translate(79)}: ${current}\n${translate(111)}: ${latest}`;
    if (window.confirm(message)) downloadUpdate(window);
}

export function downloadUpdate(window: Window): void {
    window.open(`${UPDATE_URL}?t=${Date.now()}`);
}
