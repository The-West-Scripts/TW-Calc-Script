import { ErrorTracker } from './error-tracker';

interface Component {
    errorTracker: ErrorTracker;
}

export type CatchErrors<TargetObject extends Component = Component> = (
    target: TargetObject,
    propertyKey: string | symbol,
    descriptor: PropertyDescriptor,
) => void;

export interface CatchErrorsOptions<TargetObject extends Component> {
    component?: string;
    callback?: (object: TargetObject) => void;
}

export function CatchErrors(): CatchErrors;
export function CatchErrors(component: string): CatchErrors;
export function CatchErrors<TargetObject extends Component = Component>(
    options: CatchErrorsOptions<TargetObject>,
): CatchErrors<TargetObject>;
export function CatchErrors<TargetObject extends Component = Component>(
    parameter?: string | CatchErrorsOptions<TargetObject>,
): CatchErrors<TargetObject> {
    // The short form names the component without a recovery callback.
    const { component, callback } = typeof parameter === 'string' ? { component: parameter } : (parameter ?? {});

    return function (_: TargetObject, __: string | symbol, descriptor: PropertyDescriptor) {
        const originalMethod = descriptor.value;

        // Preserve the method's receiver and return value on the normal path.
        descriptor.value = function (this: TargetObject, ...args: unknown[]) {
            try {
                return originalMethod.apply(this, args);
            } catch (error) {
                this.errorTracker.track(asErrorObject(error), component);
            }

            // Report a failure in recovery separately from the original error.
            if (!callback) return;
            try {
                callback(this);
            } catch (error) {
                const componentCallback = component ? `${component}.errorCallback` : 'errorCallback';
                this.errorTracker.track(asErrorObject(error), componentCallback);
            }
        };

        return descriptor;
    };
}

export function asErrorObject(error: unknown): Error {
    // Preserve the original stack and subclasses such as InvisibleError.
    if (error instanceof Error) {
        return error;
    }

    // Game callbacks can throw plain objects with useful message fields.
    if (typeof error === 'object') {
        try {
            return new Error(JSON.stringify(error));
        } catch {
            // Circular objects cannot be serialized; report their string representation instead.
            return new Error(String(error));
        }
    }
    return new Error(String(error));
}
