import $ from 'jquery';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { Mock } from 'ts-mocks';
import { TheWestWindow } from '../../@types/the-west';
import { WearableView } from './wearable-view';
import { WearableViewConfig } from './wearable-view.types';

describe('WearableView', () => {
    it('shows the missing set ID where the translation places it', () => {
        const MessageError = jasmine.createSpy('MessageError').and.returnValue({ show: () => undefined });
        const view = new WearableView(
            new Mock<WearableViewConfig>({ show: () => null }).Object,
            new Mock<TheWestWindow>({ $, MessageError }).Object,
            new Mock<Logger>({ log: Mock.ANY_FUNC, error: Mock.ANY_FUNC }).Object,
            new Mock<Language>({ getTranslation: id => (id === 255 ? 'Fehlendes Set: {id}' : '') }).Object,
            new Mock<ErrorTracker>({ execute: fn => fn() }).Object,
        );

        view.show(42);

        expect(MessageError).toHaveBeenCalledOnceWith('Fehlendes Set: 42');
    });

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
