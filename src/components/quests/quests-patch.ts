import { Config } from '../config/config';
import { escapeHtml } from '../../utils/escape-html';
import { getItemShopType } from '../../utils/items';
import { HiddenTasksWindow } from '../nearest-jobs/hid-tasks';
import { Language } from '../language/language';
import { TheWestWindow } from '../../@types/the-west';
import { twCalcLink } from '../../utils/tw-calc-link';

export function questsMonkeyPatch(window: TheWestWindow, language: Language, config: Config): void {
    // Add shortcuts to individual requirements and a reference link to the quest itself.
    questsGetMinimapLinkPatch(window, language);
    questRenderPatch(window, language, config);
}

function questsGetMinimapLinkPatch(window: HiddenTasksWindow, language: Language): void {
    const { Quest, ItemManager, MinimapWindow } = window;
    const originalFn = Quest.getMinimapLink;

    Quest.getMinimapLink = function (jsRequirement): string {
        let output = '';
        const requirementTypes = ['inventory_changed', 'wear_changed'];

        // Inventory and equipment requirements both refer to an item source.
        if (jsRequirement?.id && requirementTypes.includes(jsRequirement.type)) {
            const item = ItemManager.get(jsRequirement.id);

            // Crafted products open their recipe instead of the game's minimap.
            if (item.spec_type === 'crafting') {
                const title = escapeHtml(language.getTranslation(192));
                return `<span class="quest_craftlink" style="cursor: pointer;" title="${title}" onclick="TW_Calc.openCraftRecipeWindow(${item.item_id})"><img src="/images/items/yield/toolbox.png" alt="${title}" width="16"/></span>&nbsp;`;
            }

            // Other sources add a shortcut alongside the game's own link.
            if (item.spec_type === 'mapdrop') {
                output +=
                    '<span class="tw2gui-iconset tw2gui-icon-hammer" style="display: inline-block; cursor: pointer; vertical-align: middle; margin-right: 2px;" onclick="TW_Calc.openNearestJobWindowByProductId(' +
                    item.item_id +
                    ')"></span>';
            } else if (getItemShopType(item)) {
                output +=
                    '<span class="tw2gui-iconset tw2gui-icon-home" style="display: inline-block; cursor: pointer; vertical-align: middle; margin-right: 2px;" onclick="TW_Calc.openShopWindowByItemId(' +
                    item.item_id +
                    ')"></span>';
            } else if (window.hidTasks?.[item.item_base_id]) {
                output += MinimapWindow.getQuicklink(jsRequirement.id, 'inventory_changed').replace(
                    "class='quest_mmaplink'",
                    "style='cursor: pointer;'",
                );
            }
        } else if (jsRequirement?.type === 'task-finish-walk') {
            // A walk points to the employer rather than an item.
            const title = escapeHtml(language.getTranslation(205));
            return `<span class="quest_employerlink" style="cursor: pointer;" title="${title}" onclick="TW_Calc.findQuestEmployer(${jsRequirement.value})"><img src="/images/map/minimap/icons/miniicon_quests.png" alt="${title}"/></span>&nbsp;`;
        } else if (jsRequirement?.type === 'task-finish-job') {
            // A job requirement already identifies the job, so no product lookup is needed.
            output +=
                '<span class="tw2gui-iconset tw2gui-icon-hammer" style="display: inline-block; cursor: pointer; vertical-align: middle; margin-right: 2px;" onclick="TW_Calc.startNearestJob(' +
                jsRequirement.id +
                ', {})"></span>';
        }

        return output + originalFn(jsRequirement);
    };
}

function questRenderPatch(window: TheWestWindow, language: Language, config: Config): void {
    const { $, Quest } = window;
    const originalFn = Quest.render;
    Quest.render = function (...args) {
        // The game creates the employer header and its optional icons during render.
        originalFn.apply(this, args);
        const title = language.getTranslation(206);
        const href = twCalcLink(`${config.website}/quests/quest/${this.id}`, 'quest-book');

        // Size the link to the image without leaving space for a text baseline.
        const book = $('<a class="quest_calclink" target="_blank"></a>')
            .attr({ href, title })
            .css('display', 'flex')
            .append($('<img src="/images/items/yield/book_plain.png" width="20" height="20">').attr('alt', title));

        // The employer name is plain text. Center the icons together in their original right-float order.
        const header = this.el.find('.quest_description_container > .strong');
        $('<span>')
            .css({ float: 'right', display: 'flex', flexDirection: 'row-reverse', alignItems: 'center' })
            .append(header.children(), book)
            .prependTo(header);
    };
}
