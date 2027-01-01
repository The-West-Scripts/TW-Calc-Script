import { InvisibleError } from './invisible-error';

describe('InvisibleError', () => {
    it('keeps the message and stack of the original error', () => {
        // assemble
        const original = new Error('original');
        original.stack = 'original stack';

        // act
        const error = InvisibleError.of(original);

        // assert
        expect(error).toBeInstanceOf(InvisibleError);
        expect(error.message).toBe('original');
        expect(error.stack).toBe('original stack');
    });
});
