export function zip<A, B>(a: Array<A>, b: Array<B>, callback: (a: A, b: B) => void): void {
    // Reject an incomplete pairing before any callback can change the UI.
    if (a.length !== b.length) {
        throw new Error('Cannot zip two arrays of different length!');
    }

    // Pair entries by position so repeated values still reach their own counterpart.
    for (let i = 0; i < a.length; i++) {
        callback(a[i], b[i]);
    }
}
