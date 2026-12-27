import { ErrorTracker } from '../error-tracker/error-tracker';
import { Language } from '../language/language';
import { Mock } from 'ts-mocks';
import { WearableView } from './wearable-view';

describe('WearableView', () => {
    it('removes a set only after the user confirms', () => {
        const buttons: Record<string, (() => void) | undefined> = {};
        const dialog = {
            addButton: (text: string, callback?: () => void) => {
                buttons[text] = callback;
                return dialog;
            },
            show: () => dialog,
        };
        const Dialog = jasmine.createSpy('Dialog').and.returnValue(dialog);
        const remove = jasmine.createSpy('remove');
        // skip the constructor, it only builds the DOM
        const view = Object.assign(Object.create(WearableView.prototype), {
            window: { west: { gui: { Dialog } }, MessageSuccess: () => ({ show: () => undefined }) },
            config: { remove },
            language: new Mock<Language>({ getTranslation: () => '' }).Object,
            errorTracker: new Mock<ErrorTracker>({ execute: fn => fn() }).Object,
            wearable: { config: { id: 7, name: '<i>duel</i>', items: [] }, itemsDOM: [] },
            show: () => undefined,
        });

        view.remove();
        expect(remove).not.toHaveBeenCalled();
        expect(Dialog.calls.mostRecent().args[1]).toContain('&lt;i&gt;duel&lt;/i&gt;');

        buttons['ok']?.();
        expect(remove).toHaveBeenCalledOnceWith(7);
    });
});
