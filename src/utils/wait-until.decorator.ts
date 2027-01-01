import { Logger } from '../components/logger/logger';

interface Loggable {
    logger: Logger;
}

export type WaitUntilDecorator<TargetObject> = (
    target: TargetObject,
    propertyKey: string | symbol,
    descriptor: PropertyDescriptor,
) => void;

export function WaitUntil<TargetObject extends Loggable = Loggable>(
    condition: (this: TargetObject) => boolean,
    interval = 100,
    timeout: number | false = 4000,
    w: Window = window,
): WaitUntilDecorator<TargetObject> {
    return function (_: TargetObject, __: string | symbol, descriptor: PropertyDescriptor) {
        const originalMethod = descriptor.value;

        // Each invocation gets its own deadline and keeps its original arguments.
        descriptor.value = function (this: TargetObject, ...args: unknown[]) {
            const start = Date.now();
            const ready = condition.bind(this);
            const handle = w.setInterval(() => {
                // Stop polling before invoking the method so a failure cannot trigger another attempt.
                if (satisfies(ready)) {
                    w.clearInterval(handle);
                    return originalMethod.apply(this, args);
                }

                // A disabled deadline leaves the poll active until the game is ready.
                if (!timeout || timeout <= 0 || Date.now() - start <= timeout) return;
                this.logger.warn('wait until timeout exceeded');
                w.clearInterval(handle);
            }, interval);
        };
    };
}

function satisfies(condition: () => boolean): boolean {
    // Reading a game object before its namespace exists can throw during startup.
    try {
        return condition();
    } catch (_) {
        return false;
    }
}
