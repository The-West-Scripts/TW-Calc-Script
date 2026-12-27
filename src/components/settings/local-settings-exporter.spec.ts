import { Language } from '../language/language';
import { LocalSettingsExporter } from './local-settings-exporter';
import { Logger } from '../logger/logger';
import { Mock } from 'ts-mocks';
import { Storage } from '../storage/storage';
import { StorageKey } from '../storage/storage.types';
import { TheWestWindow } from '../../@types/the-west';

describe('LocalSettingsExporter', () => {
    it('imports valid items and skips the ones that would corrupt the storage', () => {
        const setString = jasmine.createSpy('setString');
        const MessageHint = jasmine.createSpy('MessageHint').and.returnValue({ show: () => undefined });
        const exporter = new LocalSettingsExporter(
            { MessageHint } as unknown as TheWestWindow,
            new Mock<Storage>({ setString }).Object,
            new Mock<Logger>({ warn: Mock.ANY_FUNC }).Object,
            new Mock<Language>({ getTranslation: () => '' }).Object,
        );

        const imported = exporter.setSettings(
            JSON.stringify([null, { key: StorageKey.wardrobe }, { key: StorageKey.notepad, value: 'note' }]),
        );

        expect(imported).toBe(true);
        expect(setString).toHaveBeenCalledOnceWith(StorageKey.notepad, 'note');
        expect(MessageHint).toHaveBeenCalledWith(jasmine.stringMatching(/\(2\)/));
    });
});
