import { AlarmClock } from './components/notepad/alarm-clock';
import { BattleCalc } from './components/battle-calc/battle-calc';
import { Birthday } from './components/birthday/birthday';
import { CatchErrors } from './components/error-tracker/catch-errors';
import { Chests } from './components/chests/chests';
import { Config } from './components/config/config';
import { Craft } from './components/craft/craft';
import { DuelBar } from './components/duel-bar/duel-bar';
import { ErrorTracker } from './components/error-tracker/error-tracker';
import { escapeHtml } from './utils/escape-html';
import { GameScript, TheWestWindow } from './@types/the-west';
import { Gui } from './components/gui/gui';
import { Importer } from './components/importer/importer';
import { inject, singleton } from 'tsyringe';
import { Language } from './components/language/language';
import { Logger } from './components/logger/logger';
import { NearestJobs } from './components/nearest-jobs/nearest-jobs';
import { Quests } from './components/quests/quests';
import { Settings } from './components/settings/settings';
import { SettingString } from './components/settings/settings.types';
import { TombolaExporter } from './components/tombola/tombola-exporter';
import { tw2patch } from './tw2-patch';
import { twCalcLink } from './utils/tw-calc-link';
import { Updater } from './components/updater/updater';
import { WestCalc } from './components/west-calc/west-calc';

@singleton()
export class Initializer {
    constructor(
        public readonly language: Language,
        public readonly config: Config,
        public readonly importer: Importer,
        public readonly updater: Updater,
        public readonly settings: Settings,
        public readonly gui: Gui,
        public readonly westCalc: WestCalc,
        public readonly logger: Logger,
        public readonly birthday: Birthday,
        public readonly nearestJobs: NearestJobs,
        public readonly tombolaExporter: TombolaExporter,
        public readonly errorTracker: ErrorTracker,
        public readonly duelBar: DuelBar,
        public readonly battleCalc: BattleCalc,
        public readonly alarmClock: AlarmClock,
        public readonly chests: Chests,
        public readonly quests: Quests,
        public readonly craft: Craft,
        @inject('window') public readonly window: TheWestWindow,
        @inject('tw2patch') public readonly patch: typeof tw2patch,
    ) {
        // Resolving Initializer during bootstrap starts registration and patching synchronously.
        this.errorTracker.execute(() => {
            this.logger.log('initializing tw-calc...');
            const api = this.registerApi();
            this.patch(this.window);

            // Language schedules this callback once, using a cached or hosted pack, or bundled
            // English if the fetch times out. Recovery does not depend on this callback running.
            this.language.init(this.settings.get(SettingString.LanguagePack), () => {
                // Only the game's scripts panel needs a successful API registration.
                if (api) {
                    this.setGui(api);
                }

                // Normal startup can now use the player's translations for both UI and update prompts.
                this.gui.init();
                this.updater.init();

                // Features start even when recovery has already handled the update check.
                this.birthday.init();
                this.nearestJobs.init();
                this.duelBar.init();
                this.tombolaExporter.init();
                this.battleCalc.init();
                this.alarmClock.init();
                this.chests.init();
                this.quests.init();
                this.craft.init();
            });
        });
    }

    @CatchErrors('Initializer.registerApi')
    registerApi(): GameScript | undefined {
        // Advertise compatibility up to the version of the game currently running.
        const gameMin = '1.36';
        const gameMax = this.window.Game.version.toString();
        const { scriptShortName, scriptName, website, author, contributors } = this.config;
        const authors = `${author}, ${contributors.join(', ')}`;

        // The game supplies its own website button outside our script info panel.
        const homepage = twCalcLink(website, 'scripts-panel');
        return this.window.TheWestApi.register(scriptShortName, scriptName, gameMin, gameMax, authors, homepage);
    }

    @CatchErrors('Initializer.setGui')
    private setGui(api: GameScript): void {
        // The scripts panel can open settings through the public API after bootstrap.
        const { website, githubUrl, discordUrl } = this.config;
        const homepage = escapeHtml(twCalcLink(website, 'script-info'));
        const links = this.window
            .$(
                `<div style="font-size: 20px; font-family: Georgia, 'Times New Roman', serif; text-align: center; margin: 15px; text-shadow: 1px 1px 0 #FFCC66, 1px 1px 2px #000000;"></div>`,
            )
            .append(`<div style="margin-bottom: 8px"><a href="${homepage}" target="_blank">${website}</a></div>`)
            .append(`<div style="margin-bottom: 8px"><a href="${discordUrl}" target="_blank">Discord</a></div>`)
            .append(`<div style="margin-bottom: 32px"><a href="${githubUrl}" target="_blank">GitHub</a></div>`)
            .append(
                `<div><a href="javascript: TW_Calc._window.open({ tab: 'settings' }); void(0)">${escapeHtml(this.language.getTranslation(3))}</a></div>`,
            );

        const content = this.window.$(`<div></div>`).append(links);

        // Keep the payment form out of builds where donations are disabled.
        if (this.config.donations) {
            content.append(`<div style="font-size: 16px; text-align: center; margin-bottom: 15px">
                    ${escapeHtml(this.language.getTranslation(261))}
                    <div style="font-weight: bold; font-size: 20px; font-family: Georgia, 'Times New Roman'; margin: 4px;">${escapeHtml(this.language.getTranslation(262))}</div>
                </div>
                <div style="text-align: center"><form action="https://www.paypal.com/cgi-bin/webscr" method="post" target="_top"><input type="hidden" name="cmd" value="_s-xclick"><input type="hidden" name="hosted_button_id" value="LRG4X3PGMYHZY"><input type="image" src="https://www.paypalobjects.com/en_US/i/btn/btn_donateCC_LG.gif" border="0" name="submit" alt="${escapeHtml(this.language.getTranslation(263))}"><img alt="" border="0" src="https://www.paypalobjects.com/en_US/i/scr/pixel.gif" width="1" height="1"></form></div>`);
        }

        api.setGui(content);
    }
}
