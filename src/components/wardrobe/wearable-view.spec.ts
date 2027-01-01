import $ from 'jquery';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { Mock } from 'ts-mocks';
import { renameSet, WearableView } from './wearable-view';
import { TheWestWindow } from '../../@types/the-west';
import { WearableViewConfig } from './wearable-view.types';

describe('WearableView', () => {
    it('renames by ID without replacing saved items or skill weights, even for duplicate names', () => {
        // assemble
        const outfits = [
            { id: 8, name: 'Battle', items: [21, 34] },
            { id: 0, name: 'Battle', items: [55] },
        ];
        const skills = [{ id: 0, name: 'Battle', config: { aim: 5, dodge: 2 } }];

        // act
        const renamedOutfits = renameSet(outfits, 0, 'Defense');
        const renamedSkills = renameSet(skills, 0, 'Attack');

        // assert
        expect(renamedOutfits).toEqual([
            { id: 8, name: 'Battle', items: [21, 34] },
            { id: 0, name: 'Defense', items: [55] },
        ]);
        expect(renamedSkills).toEqual([{ id: 0, name: 'Attack', config: { aim: 5, dodge: 2 } }]);
    });

    it('shows the missing set ID where the translation places it', () => {
        // assemble
        const MessageError = jasmine.createSpy('MessageError').and.returnValue({ show: () => undefined });
        const view = new WearableView(
            new Mock<WearableViewConfig>({ show: () => null }).Object,
            new Mock<TheWestWindow>({ $, MessageError }).Object,
            new Mock<Logger>({ log: Mock.ANY_FUNC, error: Mock.ANY_FUNC }).Object,
            new Mock<Language>({ getTranslation: id => (id === 255 ? 'Fehlendes Set: {id}' : '') }).Object,
            new Mock<ErrorTracker>({ execute: fn => fn() }).Object,
        );

        // act
        view.show(42);

        // assert
        expect(MessageError).toHaveBeenCalledOnceWith('Fehlendes Set: 42');
    });

    it('removes a set only after the user confirms', () => {
        // assemble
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
        // Isolate the confirmation dialog from the native wardrobe layout.
        const view = Object.assign(Object.create(WearableView.prototype), {
            window: { west: { gui: { Dialog } }, MessageSuccess: () => ({ show: () => undefined }) },
            config: { remove },
            language: new Mock<Language>({ getTranslation: () => '' }).Object,
            errorTracker: new Mock<ErrorTracker>({ execute: fn => fn() }).Object,
            wearable: { id: 7, name: '<i>duel</i>' },
            show: () => undefined,
        });

        // act
        view.remove();

        // assert
        expect(remove).not.toHaveBeenCalled();
        expect(Dialog.calls.mostRecent().args[1]).toContain('&lt;i&gt;duel&lt;/i&gt;');

        // act
        buttons['ok']?.();

        // assert
        expect(remove).toHaveBeenCalledOnceWith(7);
    });
});
