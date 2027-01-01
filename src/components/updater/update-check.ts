import en_us from '../language/en_us';
import { UPDATE_URL, VERSION, WEBSITE } from '../../constants';
import type { TheWestWindow } from '../../@types/the-west';
import type { UpdaterResponse } from './updater.types';

// Both paths share the callback name expected by the update service.
export type UpdateWindow = TheWestWindow & {
    TWCalc_updaterCallback?: (response: UpdaterResponse) => void;
};

/**
 * Poll every five seconds from script evaluation, independently of the app's 250 ms readiness poll.
 * The first tick gives the normal four-second language fetch a head start. If game data is late,
 * keep waiting for the request fields and jQuery, not Game.loaded, the menu or TW_Calc.
 * Stop when another caller owns the check or after making one recovery attempt.
 */
export function scheduleUpdateFallback(window: Window): void {
    // Read the live game globals on each tick because the page may still be loading.
    const game = window as UpdateWindow;
    const timer = setInterval(() => {
        // Normal startup or another injection may already own the check.
        if (game.TWCalc_updaterCallback) {
            clearInterval(timer);
            return;
        }

        // The service needs a real player and world even when the game UI never loads.
        if (
            !game.Game?.gameURL ||
            !game.Game.locale ||
            (game.Character?.playerId ?? 0) <= 0 ||
            typeof game.$?.get !== 'function'
        ) {
            return;
        }

        // Try recovery once and report failures without relying on the app's error tracker.
        clearInterval(timer);
        try {
            checkForUpdates(game, VERSION);
        } catch (error) {
            game.console.error('TW-Calc: recovery update check failed', error);
        }
    }, 5000);
}

/**
 * TWCalc_updaterCallback is both the JSONP entry point and the page's duplicate-request guard.
 * Normal startup supplies a translated response handler. Recovery omits it and uses the same
 * browser confirmation that handles a broken game dialog. Only a synchronous send failure
 * releases the callback; the timer is not a retry loop for slow or failed network responses.
 */
export function checkForUpdates(
    window: UpdateWindow,
    installedVersion: string,
    onResponse?: (response: UpdaterResponse, version: string, updateAvailable: boolean) => void,
): void {
    // The first caller owns the service's fixed callback for the rest of the page.
    if (window.TWCalc_updaterCallback) return;

    // Compare releases, not the commit suffix added to local development builds.
    const version = installedVersion.split('+')[0];
    window.TWCalc_updaterCallback = response => {
        // A player already on the beta should not be prompted to install the stable release.
        const updateAvailable = response.version !== version && response.beta_version !== version;

        // Normal startup handles language cache resets even when no update is available.
        if (onResponse) {
            try {
                onResponse(response, version, updateAvailable);
                return;
            } catch (error) {
                window.console.error('TW-Calc: update dialog failed, using browser confirmation', error);
            }
        }

        // Bundled English and the browser dialog remain usable if game UI or translations fail.
        if (updateAvailable) {
            confirmUpdate(window, version, response.version);
        }
    };

    // Send only after registration: the service invokes the callback directly from the JSONP response.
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
    // Keep the browser prompt usable without the game's HTML dialog.
    const message = `${translate(77)}\n\n${translate(79)}: ${current}\n${translate(111)}: ${latest}`;
    if (window.confirm(message)) downloadUpdate(window);
}

export function downloadUpdate(window: Window): void {
    // Avoid reinstalling a cached copy of the previous release.
    window.open(`${UPDATE_URL}?t=${Date.now()}`);
}
