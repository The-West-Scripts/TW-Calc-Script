import en_us from '../language/en_us';
import { UPDATE_URL, VERSION, WEBSITE } from '../../constants';
import type { TheWestWindow } from '../../@types/the-west';
import type { UpdaterResponse } from './updater.types';

type UpdateHandler = (response: UpdaterResponse, version: string, showPrompt: boolean) => void;

// Keep the handoff on the page's JSONP callback so separate injections share one request.
interface UpdateCallback {
    (response: UpdaterResponse): void;
    attach?(handler: UpdateHandler): void;
}

export type UpdateWindow = TheWestWindow & {
    TWCalc_updaterCallback?: UpdateCallback;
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
 * Normal startup can join a pending recovery request. If recovery already handled the reply,
 * only replay the cache reset, never the prompt. Normal startup gets one retry if the
 * first request failed without a reply, regardless of when it joined the check.
 */
export function checkForUpdates(window: UpdateWindow, installedVersion: string, onResponse?: UpdateHandler): void {
    // The first caller owns the request, but translations may become available while it is in flight.
    if (window.TWCalc_updaterCallback) {
        if (onResponse) window.TWCalc_updaterCallback.attach?.(onResponse);
        return;
    }

    // Compare releases, not the commit suffix added to local development builds.
    const version = installedVersion.split('+')[0];
    let received: UpdaterResponse | undefined;
    let firstAttemptFailed = false;
    const callback: UpdateCallback = response => {
        // Never show the same update twice, even if the service invokes the callback again.
        if (received) return;
        received = response;

        // A player already on the beta should not be prompted to install the stable release.
        const updateAvailable = response.version !== version && response.beta_version !== version;

        // Normal startup handles language cache resets even when no update is available.
        if (onResponse) {
            try {
                onResponse(response, version, updateAvailable);
                return;
            } catch (error) {
                window.console.error('TW-Calc: update dialog failed, showing the download link', error);
            }
        }

        // The standalone link needs neither game UI nor a loaded language pack.
        if (updateAvailable) {
            showUpdateLink(window.document, version, response.version);
        }
    };

    // Late startup needs the reset marker after a reply, or a fresh request after a failure.
    callback.attach = handler => {
        if (onResponse) return;
        onResponse = handler;
        if (received) return handler(received, version, false);
        if (firstAttemptFailed) send();
    };

    // Keep the same JSONP callback and handler across both attempts and duplicate injections.
    window.TWCalc_updaterCallback = callback;
    send();

    function send(): void {
        // Read the current player and world even if recovery started before the game UI.
        let request: JQuery.jqXHR;
        try {
            request = window.$.get(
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
            // Report a thrown retry here: it can run after the initializer has returned.
            if (firstAttemptFailed) {
                window.console.error('TW-Calc: update retry failed', error);
                return;
            }

            // A synchronous failure did not start a request. Leave the fallback free to retry.
            delete window.TWCalc_updaterCallback;
            throw error;
        }

        // jQuery can report parsererror after the service called our fixed JSONP callback.
        request.fail((_xhr, status) => {
            if (received) return;
            window.console.error('TW-Calc: update check failed', status);

            // Retry once with the normal handler, now if it joined or on attachment otherwise.
            if (firstAttemptFailed) return;
            firstAttemptFailed = true;
            if (onResponse) send();
        });
    }
}

export function showUpdateLink(
    document: Document,
    current: string,
    latest: string,
    translate: (id: 77 | 79 | 80 | 111 | 240) => string = id => en_us[`lang_${id}`],
): void {
    // Keep recovery visible even if the game's window manager or menu never starts.
    const notice = document.createElement('aside');
    notice.setAttribute('role', 'status');
    notice.style.cssText =
        'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:2147483647;' +
        'padding:16px;background:#fff5dc;color:#352311;border:2px solid #704624;border-radius:6px;' +
        'text-align:center;font:14px/1.5 sans-serif;white-space:pre-line';
    notice.textContent = `${translate(77)}\n${translate(79)}: ${current} · ${translate(111)}: ${latest}\n`;

    // A click on a real link opens a tab without relying on popup permission after confirm().
    const link = document.createElement('a');
    link.href = getUpdateUrl();
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = translate(240);
    link.style.cssText =
        'display:inline-block;padding:5px 12px;color:#fff;background:#704624;border-radius:4px;margin:8px 12px 0 0';

    // Leave the link available for retries until the player explicitly dismisses it.
    const later = document.createElement('button');
    later.type = 'button';
    later.textContent = translate(80);
    later.onclick = () => notice.remove();
    notice.append(link, later);
    document.body.append(notice);
}

export function getUpdateUrl(): string {
    // Avoid reinstalling a cached copy of the previous release.
    return `${UPDATE_URL}?t=${Date.now()}`;
}
