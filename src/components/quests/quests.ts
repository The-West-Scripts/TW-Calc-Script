import { CatchErrors } from '../error-tracker/catch-errors';
import {
    Character,
    GameMap,
    TheWestWindow,
    Town,
    TownShopWindowXHRResponse,
    XHRErrorResponse,
} from '../../@types/the-west';
import { Component } from '../component.types';
import { Config } from '../config/config';
import { ErrorTracker } from '../error-tracker/error-tracker';
import { getItemShopType } from '../../utils/items';
import { inject, singleton } from 'tsyringe';
import { Language } from '../language/language';
import { Logger } from '../logger/logger';
import { NearestJobs } from '../nearest-jobs/nearest-jobs';
import { questsMonkeyPatch } from './quests-patch';
import { UserDistanceTown } from './quests.types';

@singleton()
export class Quests implements Component {
    constructor(
        @inject('window') private window: TheWestWindow,
        private readonly nearestJobs: NearestJobs,
        private readonly language: Language,
        private readonly config: Config,
        private readonly logger: Logger,
        public readonly errorTracker: ErrorTracker,
    ) {}

    @CatchErrors('Quests.init')
    init(): void {
        questsMonkeyPatch(this.window, this.language, this.config);
    }

    @CatchErrors('Quests.findQuestEmployer')
    findQuestEmployer(questEmployer: number): void {
        // The minimap may not list an employer for this quest.
        const { GameMap, UserMessage } = this.window;
        this.nearestJobs.getMinimap(map => {
            const questLocation = map.quest_locations[questEmployer];
            if (!questLocation) {
                return new UserMessage(this.language.getTranslation(204), 'hint').show();
            }
            GameMap.center(questLocation[0][0], questLocation[0][1]);
        });
    }

    @CatchErrors('Quests.openShopWindowByItemId')
    openShopWindowByItemId(itemId: number): void {
        // Reuse the jobs minimap to search shops in travel order.
        const { $, GameMap, MessageSuccess, MessageError, ItemManager, Character, Trader } = this.window;
        this.nearestJobs.getMinimap(map => {
            MessageSuccess(this.language.getTranslation(143)).show();
            const towns = getTownsByDistance(map.towns, GameMap, Character);
            const shopType = getItemShopType(ItemManager.get(itemId));
            if (!shopType) {
                return MessageError(this.language.getTranslation(219)).show();
            }
            // Stop requesting inventories as soon as a town has the item.
            findItemShopRecursive(
                itemId,
                shopType,
                towns,
                $,
                this.logger,
                town => {
                    Trader.open(shopType, town.town_id, town.x, town.y);
                },
                () => {
                    return MessageError(this.language.getTranslation(219)).show();
                },
            );
        });
    }
}

function getShop($: JQueryStatic, shopType: string, townId: number): Promise<Array<number>> {
    // A game error and a failed request both mean this town's inventory is unavailable.
    return new Promise<Array<number>>((resolve, reject) => {
        $.get(
            'game.php?window=building_' + shopType + '&town_id=' + townId,
            (json: TownShopWindowXHRResponse | XHRErrorResponse) => {
                if ('error' in json) {
                    return reject();
                }
                resolve(json.trader_inv.map(item => item.item_id));
            },
        ).fail(() => reject());
    });
}

function findItemShopRecursive(
    itemId: number,
    shopType: string,
    towns: Array<UserDistanceTown>,
    $: JQueryStatic,
    logger: Logger,
    success: (town: UserDistanceTown) => void,
    error: () => void,
): void {
    // Report a miss only after every eligible town has been tried.
    const town = towns.shift();
    logger.log('finding item in shops recursively', town, towns);
    if (!town) {
        return error();
    }

    // An unavailable inventory should not prevent trying the next town.
    const next = () => findItemShopRecursive(itemId, shopType, towns, $, logger, success, error);
    getShop($, shopType, town.town_id)
        .then(items => {
            if (items.includes(itemId)) return success(town);
            next();
        })
        .catch(next);
}

function getTownsByDistance(towns: Record<number, Town>, map: GameMap, character: Character): Array<UserDistanceTown> {
    const townsByDistance: Array<UserDistanceTown> = [];
    const homeTown = character.homeTown;

    // Rank each eligible non-home town by travel time rather than straight-line distance.
    for (const town of Object.values(towns)) {
        if (!town.member_count || town.town_points <= 2000 || town.town_id == homeTown?.town_id) continue;
        townsByDistance.push({
            town_id: town.town_id,
            x: town.x,
            y: town.y,
            distance: map.calcWayTime(character.position, town),
        });
    }
    townsByDistance.sort((a, b) => a.distance - b.distance);

    // Check the player's home town first for its lower prices, regardless of distance.
    if (homeTown && homeTown.town_id) {
        const { town_id, x, y } = homeTown;
        townsByDistance.unshift({
            town_id,
            x,
            y,
            distance: 0,
        });
    }
    return townsByDistance;
}
