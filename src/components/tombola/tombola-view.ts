import { AllTombolaInfo, Tombola, TombolaInfo } from './tombola-exporter.types';
import { Config } from '../config/config';
import { inject, singleton } from 'tsyringe';
import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { TheWestWindow, tw2gui } from '../../@types/the-west';
import { TombolaExporter } from './tombola-exporter';
import { twCalcLink } from '../../utils/tw-calc-link';

@singleton()
export class TombolaView {
    private readonly scrollpane: tw2gui.Scrollpane;
    private readonly navigation: JQuery;
    private readonly tombolaName: JQuery;
    private readonly actions: JQuery;

    constructor(
        @inject('window') private readonly window: TheWestWindow,
        private logger: Logger,
        private config: Config,
        private language: Language,
        private tombolaExporter: TombolaExporter,
    ) {
        const { west, $ } = this.window;
        this.actions = $('<div></div>');
        this.tombolaName = $('<h4></h4>');
        this.navigation = $(
            '<div style="display: flex; justify-content: space-between; align-items: center; gap: 12px"></div>',
        );
        this.navigation.append(this.actions).append(this.tombolaName);
        this.scrollpane = new west.gui.Scrollpane();
    }

    static of(
        window: TheWestWindow,
        logger: Logger,
        config: Config,
        language: Language,
        tombolaExporter: TombolaExporter,
    ): TombolaView {
        return new TombolaView(window, logger, config, language, tombolaExporter);
    }

    show(loadCallback: () => void): void {
        const { west, $ } = this.window;
        this.tombolaExporter.getTombolaInfo(tombolaInfo => {
            // The hosted list also includes events the player has never entered.
            this.actions.empty();
            const tombolaUserList = this.tombolaExporter.getFromStorage();
            const tombolaList = Object.values(tombolaInfo).filter(tombola =>
                tombolaUserList.hasOwnProperty(tombola.id),
            );
            // Sort oldest first, with yearless wheels such as the travelling fair at the beginning.
            tombolaList.sort((a, b) => Number(a.year || 0) - Number(b.year || 0));
            const combobox = new west.gui.Combobox<number>('TW_Calc_Tombola_list')
                .addListener(value => this.apply(tombolaInfo, value))
                .setWidth(185);
            // Include the year so repeated events can be distinguished in the picker.
            tombolaList.forEach(tombola => {
                const tombolaName = getTombolaHeader(this.tombolaExporter, tombola);
                combobox.addItem(tombola.id, tombolaName);
            });

            // Open the newest saved event, or replace the picker with the empty state.
            if (tombolaList.length) {
                this.actions.append(combobox.getMainDiv());
                const tombolaId = tombolaList[tombolaList.length - 1].id;
                combobox.select(tombolaId);
                this.apply(tombolaInfo, tombolaId);
            } else {
                this.scrollpane.appendContent(
                    $(
                        '<div style="text-align: center; padding: 24px; font-weight: bold">' +
                            this.language.getTranslation(221) +
                            '...</div>',
                    ),
                );
                this.navigation.remove();
            }

            // Both the empty state and a populated event finish the tab's loading phase.
            loadCallback();
        });
    }

    getMainDiv(): JQuery {
        const { $ } = this.window;
        const scrollpane = $(this.scrollpane.getMainDiv()).css({ flex: 1, minHeight: 0 });
        return $('<div></div>')
            .css({ display: 'flex', flexDirection: 'column', height: '100%', gap: 12 })
            .append(this.navigation, scrollpane);
    }

    private apply(allTombolaInfo: AllTombolaInfo, tombolaId: number): void {
        const { $ } = this.window;
        const tombolaInfo = allTombolaInfo[tombolaId];
        const tombola = this.tombolaExporter.getFromStorage()[tombolaInfo.id];
        this.logger.log('showing tombola id = ' + tombolaId, tombolaInfo);

        // The website uses the event's public identifier rather than its storage key.
        const href = twCalcLink(`${this.config.website}/tombola/${tombolaInfo.tombolaId}`, 'tombola');
        const link = $('<a target="_blank"></a>')
            .attr('href', href)
            .text(getTombolaHeader(this.tombolaExporter, tombolaInfo));
        this.tombolaName.empty().append(link);

        // A new selection replaces the previous wheel and starts at the first category.
        this.scrollpane.getContentPane().empty();
        this.scrollpane.appendContent(this.getContent(tombolaInfo, tombola));
        this.scrollpane.scrollToTop();
    }

    private getContent(tombolaInfo: TombolaInfo, tombola: Tombola): JQuery {
        const { $ } = this.window;
        const content = $('<div></div>').css({ display: 'grid', gap: 10 });
        const { spins, levels } = tombola;

        // Only the Valentine view displays the breakdown of free and paid spins.
        if (tombolaInfo.type === 'valentine') {
            content.append(
                '<b>' + this.language.getTranslation(248) + ': ' + spins.free + ' / ' + spins.total + '</b>',
            );
        }

        // Group prizes by category, omitting empty levels left by older saves.
        Object.entries(levels).forEach(([levelId, level]) => {
            const entries = Object.entries(level);
            if (!entries.length) {
                return;
            }

            const container = getContainer(this.window, Number(levelId));
            // Show each distinct prize once with its accumulated count for this level.
            entries.forEach(([itemId, itemCount]) => container.append(getItem(this.window, Number(itemId), itemCount)));
            content.append(container);
        });

        return content;
    }
}

function getItem(window: TheWestWindow, id: number, count: number): JQuery {
    const { ItemManager, tw2widget } = window;
    const itemObj = ItemManager.get(id);
    return new tw2widget.InventoryItem(itemObj).setCount(count).setShowcompare(false).getMainDiv();
}

function getContainer(window: TheWestWindow, level: number): JQuery {
    let bg = 'rgba(128, 128, 128, 0.4)';
    switch (level) {
        case 1:
            bg = 'rgba(0, 128, 0, 0.4)';
            break;
        case 2:
            bg = 'rgba(0, 0, 255, 0.4)';
            break;
        case 3:
            bg = 'rgba(255, 215, 0, 0.4)';
            break;
        case 4:
            bg = 'rgba(255, 0, 0, 0.4)';
            break;
    }
    return window.$('<div></div>').css({
        display: 'flex',
        flexWrap: 'wrap',
        gap: 4,
        padding: 8,
        background: bg,
        border: '3px solid #a49e97',
        borderRadius: 8,
        boxShadow: '0 0 20px inset',
        opacity: 0.9,
    });
}

function getTombolaHeader(tombolaExporter: TombolaExporter, tombolaInfo: TombolaInfo): string {
    const tombolaName = tombolaExporter.getEventTranslation(tombolaInfo.type);
    return tombolaInfo.year ? `${tombolaInfo.year} - ${tombolaName}` : tombolaName;
}
