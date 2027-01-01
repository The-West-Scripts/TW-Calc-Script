import { TheWestWindow, tw2gui, WheelofFortuneGambleXHRResponse, WofContext, WofData } from '../../@types/the-west';

export type WofSpinCallback = (
    action: string,
    wofid: number,
    data: WofData,
    response: WheelofFortuneGambleXHRResponse,
) => void;

export function wofPatch(window: TheWestWindow, spinCallback: WofSpinCallback): void {
    // The standard wheel and Day of the Dead card game load independently.
    wofWheelofFortunePatch(window, spinCallback);
    wofDotdCardgameWindowPatch(window, spinCallback);
}

function wofWheelofFortunePatch(window: TheWestWindow, spinCallback: WofSpinCallback) {
    const { west } = window;
    // Wait for the wheel class before wrapping its shared request method.
    whenAvailable(
        window,
        () => west.wof?.WheelofFortune?.prototype?.process,
        originalFn => {
            west.wof.WheelofFortune.prototype.process = function (
                action: string,
                data: WofData,
                callback: (this: WofContext, response: WheelofFortuneGambleXHRResponse) => unknown,
                context: WofContext,
                window: tw2gui.Window,
                errorCallback: () => void,
            ) {
                // Capture the wheel ID before the game changes the callback receiver.
                const id = this.id;
                const newCallback = function (this: WofContext, response: WheelofFortuneGambleXHRResponse) {
                    spinCallback(action, id, data, response);
                    callback.call(this, response);
                };
                originalFn.call(this, action, data, newCallback, context, window, errorCallback);
            };
        },
    );
}

function wofDotdCardgameWindowPatch(window: TheWestWindow, spinCallback: WofSpinCallback) {
    const { west } = window;
    // Card draws bypass the standard wheel and report their ID through the model.
    whenAvailable(
        window,
        () => west.wof?.WofDotdCardgameWindow?.requestData,
        originalFn => {
            west.wof.WofDotdCardgameWindow.requestData = function (
                action: string,
                data: WofData,
                callback?: (response: WheelofFortuneGambleXHRResponse) => void,
            ) {
                const wofId = this.model.getWofId();
                const newCallback = function (response: WheelofFortuneGambleXHRResponse) {
                    // A draw can have a reward even when the caller supplied no callback.
                    spinCallback(action, wofId, data, response);
                    if (typeof callback === 'function') {
                        callback(response);
                    }
                };
                originalFn.call(this, action, data, newCallback);
            };
        },
    );
}

function whenAvailable<T>(window: Window, getter: () => T | undefined, callback: (value: T) => void): void {
    // The game may not have created the event namespace when the script starts.
    const interval = window.setInterval(() => {
        const value = getter();
        if (typeof value !== 'function') return;

        // Install the wrapper only once and do not hide errors in the patch itself.
        window.clearInterval(interval);
        callback(value);
    }, 500);
}
