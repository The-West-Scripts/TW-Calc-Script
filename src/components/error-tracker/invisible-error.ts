// Keep the error in reports and the local log without showing a game notification.
export class InvisibleError extends Error {
    constructor(fromError: Error) {
        super(fromError.message);
        // Point to the original failure rather than the creation of this wrapper.
        this.stack = fromError.stack;
    }

    static of(fromError: Error): InvisibleError {
        return new InvisibleError(fromError);
    }
}
