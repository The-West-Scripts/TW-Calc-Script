import { tw2gui } from '../../@types/the-west';

export type Setting = SettingBoolean | SettingNumber | SettingString;

export enum SettingBoolean {
    Wardrobe = 'Wardrobe',
    MenuCraftButton = 'MenuCraftButton',
    TransferFeeCalc = 'TransferFeeCalc',
    XpHpEnergyCalc = 'XpHpEnergyCalc',
    WestCalc = 'WestCalc',
}

export enum SettingNumber {
    NearestJobsBar = 'NearestJobsBar', // renamed from topBar
    DuelBar = 'DuelBar', // renamed from duelBar
}

export enum SettingString {
    LanguagePack = 'LanguagePack',
}

export interface SettingValues {
    [SettingBoolean.Wardrobe]: boolean;
    [SettingBoolean.MenuCraftButton]: boolean;
    [SettingBoolean.TransferFeeCalc]: boolean;
    [SettingBoolean.XpHpEnergyCalc]: boolean;
    [SettingBoolean.WestCalc]: boolean;
    [SettingNumber.NearestJobsBar]: number;
    [SettingNumber.DuelBar]: number;
    [SettingString.LanguagePack]: string;
}

export type SettingBehaviour<SettingName extends Setting = Setting> = SettingName extends SettingBoolean
    ? SettingCheckbox
    : SettingCombobox<SettingValues[SettingName]>;

export interface SettingAppearance<SettingName extends Setting = Setting> {
    name: SettingName;
    translation: string;
    behaviour: SettingBehaviour<SettingName>;
}

export interface SettingController {
    name: Setting;
    controller: tw2gui.Checkbox | tw2gui.Combobox<number | string>;
}

export interface SettingCheckbox {
    type: 'checkbox';
}

export interface SettingComboboxOption<T> {
    value: T;
    translation: string;
}

export interface SettingCombobox<T> {
    type: 'combobox';
    options: Array<SettingComboboxOption<T>>;
}
