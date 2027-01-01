import DependencyContainer from 'tsyringe/dist/typings/types/dependency-container';
import { container } from 'tsyringe';
import { TheWestWindow } from './@types/the-west';

export function isGameReady(window: Window): boolean {
    // Configuration can finish before the character and the menu that hosts our buttons are ready.
    const { $, Game, Character } = window as Partial<TheWestWindow>;
    return (
        typeof $ === 'function' &&
        Game?.loaded === true &&
        (Character?.playerId ?? 0) > 0 &&
        window.document.getElementById('ui_menubar') !== null
    );
}

export function isAlreadyInjected(window: Window): boolean {
    // A previous injection owns the game API registration for this page.
    return 'TW_Calc' in window && window.TW_Calc !== undefined;
}

export function inject<T>(
    bootstrapper: (dependencyContainer: DependencyContainer) => T,
    window: Window,
    location: Location,
): ReturnType<typeof setInterval> {
    // Wait for the actual game state rather than assuming a fixed page load time.
    const injectInterval = setInterval(() => {
        if (!isGameReady(window)) {
            return;
        }

        // Stop every ready poller, but let only the first one register the script.
        clearInterval(injectInterval);
        if (isAlreadyInjected(window)) {
            return;
        }

        // Publish the API only after bootstrap succeeds.
        (window as Window & { TW_Calc?: T }).TW_Calc = injectScript(bootstrapper, location);
    }, 250);
    return injectInterval;
}

export function injectScript<T>(bootstrapper: (dependencyContainer: DependencyContainer) => T, location: Location): T {
    const { href } = location;
    if ((href.indexOf('.the-west.') != -1 || href.indexOf('.tw.innogames.') != -1) && href.indexOf('game.php') != -1) {
        return bootstrapper(container);
    }
    throw new Error('TW-Calc must be loaded in the game!');
}
