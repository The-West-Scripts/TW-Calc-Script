import { InvisibleError } from './invisible-error';

describe('InvisibleError', () => {
    it('keeps the message and stack of the original error', () => {
        const original = new Error('original');
        original.stack = 'original stack';

        const error = InvisibleError.of(original);

        expect(error instanceof InvisibleError).toBe(true);
        expect(error.message).toBe('original');
        expect(error.stack).toBe('original stack');
    });
});
