/**
 * Invisible error is tracked by the error tracked, but the error notification is not shown.
 */
export class InvisibleError extends Error {
    constructor(fromError: Error) {
        super(fromError.message);
        // Error sets its own `stack` on the instance, so a getter on the prototype would never be used
        this.stack = fromError.stack;
    }

    static of(fromError: Error): InvisibleError {
        return new InvisibleError(fromError);
    }
}
