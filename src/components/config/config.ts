import { ENV, UPDATE_URL, VERSION, WEBSITE } from '../../constants';
import { singleton } from 'tsyringe';

export type Environment = 'prod' | 'dev' | 'test';

@singleton()
export class Config {
    // Keep the game registration and public API aligned with the standalone updater.
    public readonly scriptName = 'The-West Calc';
    public readonly scriptShortName = 'tw-calc';
    public readonly updateUrl = UPDATE_URL;
    public readonly githubUrl = 'https://github.com/The-West-Scripts/TW-Calc-Script';
    public readonly discordUrl = 'https://discord.gg/vhNSGhvkwk';
    public readonly version: string = VERSION;
    public readonly author = '<@AUTHOR@>';
    public readonly contributors = '<@CONTRIBUTORS@>'.split(', ');
    public readonly website = WEBSITE;
    public readonly showUntranslated = false;
    public readonly logPrefix = 'TW-Calc';
    public readonly birthday = {
        enabled: false,
        date: '2012/12/16',
    };
    public readonly donations = false;
    public readonly cdn = '//westzz.innogamescdn.com/';
    public readonly languages = new Map([
        ['cs_CZ', 'Čeština'],
        ['da_DK', 'Dansk'],
        ['de_DE', 'Deutsch'],
        ['en_US', 'English'],
        ['es_ES', 'Español'],
        ['fr_FR', 'Français'],
        ['hr_HR', 'Hrvatski'],
        ['it_IT', 'Italiano'],
        ['hu_HU', 'Magyar'],
        ['nl_NL', 'Nederlands'],
        ['nn_NO', 'Norsk nynorsk'],
        ['pl_PL', 'Polski'],
        ['pt_BR', 'Português (Brasil)'],
        ['pt_PT', 'Português (Portugal)'],
        ['ro_RO', 'Română'],
        ['sk_SK', 'Slovenčina'],
        ['sv_SE', 'Svenska'],
        ['tr_TR', 'Türkçe'],
        ['el_GR', 'Ελληνικά'],
        ['ru_RU', 'Русский'],
    ]);
    public readonly env: Environment = ENV as Environment;
}
