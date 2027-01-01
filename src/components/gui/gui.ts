import { BankFeesCalculator } from './bank-fees-calculator';
import { CatchErrors } from '../error-tracker/catch-errors';
import { Component } from '../component.types';
import { Craft } from '../craft/craft';
import { DuelBar } from '../duel-bar/duel-bar';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { inject, singleton } from 'tsyringe';
import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { NearestJobs } from '../nearest-jobs/nearest-jobs';
import { nearestJobsIcon } from './nearest-jobs.icon';
import { SettingBoolean } from '../settings/settings.types';
import { Settings } from '../settings/settings';
import { TheWestWindow } from '../../@types/the-west';
import { twCalcIcon } from './tw-calc.icon';
import { Wardrobe } from '../wardrobe/wardrobe';
import { wardrobeIcon } from './wardrobe.icon';
import { WestCalc } from '../west-calc/west-calc';
import { XpHpEnergyCalculator } from './xp-hp-energy-calculator';

@singleton()
export class Gui implements Component {
    public readonly uiMenuContainer: JQuery;

    constructor(
        @inject('window') private window: TheWestWindow,
        private readonly settings: Settings,
        private readonly westCalc: WestCalc,
        private readonly wardrobe: Wardrobe,
        private readonly nearestJobs: NearestJobs,
        private readonly duelBar: DuelBar,
        private readonly logger: Logger,
        private readonly language: Language,
        private readonly craft: Craft,
        private readonly xpHpEnergyCalculator: XpHpEnergyCalculator,
        private readonly bankFeesCalculator: BankFeesCalculator,
        public readonly errorTracker: ErrorTracker,
    ) {
        // Group the script's shortcuts in one native menu section.
        this.uiMenuContainer = this.window.$('<div class="ui_menucontainer" id="TWCalc_Buttons"></div>');
    }

    @CatchErrors('Gui.init')
    init(): void {
        this.logger.log('initializing gui...');
        this.initUiMenu();
        this.initBottomBar();
        this.initTopBar();
        this.initCraftButton();
        this.xpHpEnergyCalculator.init();
        this.bankFeesCalculator.init();
    }

    @CatchErrors('Gui.initUiMenu')
    private initUiMenu(): void {
        // The calculator, job picker and wardrobe can be enabled independently.
        if (this.settings.get(SettingBoolean.WestCalc)) {
            const westCalcButton = this.window
                .$(
                    `<div class="menulink" title="The-West Calc" style="background-position: 0 0; background-image: url(${twCalcIcon});"></div>`,
                )
                .on('click', () => {
                    this.westCalc.window.open();
                })
                .on('mouseover', rightMenuButtonLogicMouseOver(this.window.$))
                .on('mouseout', rightMenuButtonLogicMouseOut(this.window.$));

            this.uiMenuContainer.append(westCalcButton);
        }

        // The right-hand position uses a picker instead of a horizontal job bar.
        if (this.nearestJobs.isPosition('right')) {
            const nearestJobsButton = this.window
                .$(
                    `<div class="menulink" title="${this.language.getTranslation(
                        152,
                    )}" style="background-position: 0 0; background-image: url(${nearestJobsIcon});"></div>`,
                )
                .on('click', el => {
                    this.nearestJobs.list.appendTo(el);
                })
                .on('mouseover', rightMenuButtonLogicMouseOver(this.window.$))
                .on('mouseout', rightMenuButtonLogicMouseOut(this.window.$));

            this.uiMenuContainer.append(nearestJobsButton);
        }

        if (this.settings.get(SettingBoolean.Wardrobe)) {
            const wardrobeButton = this.window
                .$(
                    `<div class="menulink" title="${this.language.getTranslation(
                        170,
                    )}" style="background-position: 0 0; background-image: url(${wardrobeIcon});"></div>`,
                )
                .on('click', () => {
                    this.wardrobe.open();
                })
                .on('mouseover', rightMenuButtonLogicMouseOver(this.window.$))
                .on('mouseout', rightMenuButtonLogicMouseOut(this.window.$));

            this.uiMenuContainer.append(wardrobeButton);
        }

        // Close the native menu frame after all enabled shortcuts.
        this.uiMenuContainer.append('<div class="menucontainer_bottom"></div>');
        this.window.$('#ui_menubar').append(this.uiMenuContainer);
    }

    @CatchErrors('Gui.initTopBar')
    private initTopBar(): void {
        const initTopBar = this.nearestJobs.isPosition('up') || this.duelBar.isPosition('up');
        if (!initTopBar) {
            return;
        }
        const { $ } = this.window;

        // The game can reinsert the purchase banner over the top bar.
        setInterval(() => {
            this.window.$('.first-purchase').remove();
        }, 500);

        // Leave room for the event currency counter when present.
        const posTop = $('div.custom_unit_counter').length ? 58 : 44;
        const topBar = $(
            `<div id="TWCalc_TopBar" style="
                    text-align: center;                      
                    left: 50%;
                    margin-top: 10px;
                    width: max-content;
                    position: absolute;
                    top: ${posTop}px;
                    z-index: 19;
                    -webkit-transform: translateX(-50%);
                    -moz-transform: translateX(-50%);
                    -ms-transform: translateX(-50%);
                    -o-transform: translateX(-50%);
                    transform: translateX(-50%);"></div>`,
        );

        // Jobs sit above opponents at the top of the screen.
        $('#user-interface').append(topBar);

        if (this.nearestJobs.isPosition('up')) {
            this.logger.log('add the nearest jobs bar up');
            const nearestJobsDiv = $('<div></div>').appendTo(topBar);
            this.nearestJobs.bar.appendTo(nearestJobsDiv);
        }

        if (this.duelBar.isPosition('up')) {
            this.logger.log('add duel bar up');
            const duelBarDiv = $('<div></div>').appendTo(topBar);
            this.duelBar.appendTo(duelBarDiv);
        }
    }

    @CatchErrors('Gui.initBottomBar')
    private initBottomBar(): void {
        // Only track the dock height when at least one bar uses it.
        const initBottomBar = this.nearestJobs.isPosition('down') || this.duelBar.isPosition('down');
        if (!initBottomBar) {
            return;
        }

        const { $ } = this.window;
        const bottomBar = $(
            `<div id="TWCalc_BottomBar" style="
                    left: 50%;
                    -webkit-transform: translateX(-50%);
                    -moz-transform: translateX(-50%);
                    -ms-transform: translateX(-50%);
                    -o-transform: translateX(-50%);
                    transform: translateX(-50%);
                    text-align: center;
                    width: max-content;
                    position: absolute;
                    bottom: 97px;"></div>`,
        );
        $('#ui_bottombar').append(bottomBar);

        // Replace rather than queue animations when the dock changes during a transition.
        setInterval(() => {
            bottomBar.stop().animate({ bottom: getBottomBarPositionY(this.window) }, 500);
        }, 500);

        // Reverse the top-bar order so jobs stay closest to the screen edge.
        if (this.duelBar.isPosition('down')) {
            this.logger.log('add duel bar down');
            const duelBarDiv = $('<div></div>').appendTo(bottomBar);
            this.duelBar.appendTo(duelBarDiv);
        }

        if (this.nearestJobs.isPosition('down')) {
            this.logger.log('add the nearest jobs bar down');
            const nearestJobsDiv = $('<div></div>').appendTo(bottomBar);
            this.nearestJobs.bar.appendTo(nearestJobsDiv);
        }
    }

    @CatchErrors('Gui.initCraftButton')
    private initCraftButton(): void {
        // Keep the game's default action for players without a profession.
        const hasProfession = this.window.Character.professionId != null;

        if (this.settings.get(SettingBoolean.MenuCraftButton) && hasProfession) {
            this.window
                .$('.button.crafting.background')
                .off('click')
                .on('click', () => {
                    this.craft.open();
                });
        }
    }
}

function getBottomBarPositionY(window: TheWestWindow) {
    // An empty or hidden window dock needs less clearance above the friends bar.
    const { $ } = window;
    const emptyDock = $('#ui_windowdock').css('display') === 'none' || $('.windowbar_frames').html() === '';
    const dockHeight = emptyDock ? 15 : 47;
    return ($('#ui_bottombar').height() || 0) + 5 + 14 + ($('.friendsbar').height() || 0) + dockHeight;
}

function rightMenuButtonLogicMouseOver($: JQueryStatic) {
    return function (this: HTMLElement) {
        $(this).css('background-position', '-25px 0');
    };
}

function rightMenuButtonLogicMouseOut($: JQueryStatic) {
    return function (this: HTMLElement) {
        $(this).css('background-position', '0 0');
    };
}
