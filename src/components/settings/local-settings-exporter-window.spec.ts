import { ErrorTracker } from '../error-tracker/error-tracker';
import { Language } from '../language/language';
import { LocalSettingsExporter } from './local-settings-exporter';
import { LocalSettingsExporterWindow } from './local-settings-exporter-window';
import { Logger } from '../logger/logger';
import { Mock } from 'ts-mocks';
import { TheWestWindow, tw2gui } from '../../@types/the-west';

describe('LocalSettingsExporterWindow', () => {
    it('overwrites the settings only after the user confirms', () => {
        // assemble
        const buttons: Record<string, (() => void) | undefined> = {};
        const dialog = {
            addButton: (text: string, callback?: () => void) => {
                buttons[text] = callback;
                return dialog;
            },
            show: () => dialog,
        };
        const setSettings = jasmine.createSpy('setSettings').and.returnValue(false);
        const exporterWindow = new LocalSettingsExporterWindow(
            {
                west: {
                    gui: {
                        Dialog: function () {
                            return dialog;
                        },
                    },
                },
            } as unknown as TheWestWindow,
            new Mock<Language>({ getTranslation: () => '' }).Object,
            new Mock<Logger>().Object,
            new Mock<ErrorTracker>().Object,
            new Mock<LocalSettingsExporter>({ setSettings }).Object,
        );

        const textarea = new Mock<tw2gui.Textarea>({ getContent: () => '[]' }).Object;

        // act
        exporterWindow['importSettings'](textarea);

        // assert
        expect(setSettings).not.toHaveBeenCalled();
        expect(Object.keys(buttons)).toEqual(['ok', 'cancel']);

        // act
        buttons['ok']?.();

        // assert
        expect(setSettings).toHaveBeenCalledOnceWith('[]');
    });
});
