import { Item } from '../@types/the-west';

const itemTypeToShopType: Record<string, string> = {
    head: 'tailor',
    body: 'tailor',
    foot: 'tailor',
    pants: 'tailor',
    right_arm: 'gunsmith',
    left_arm: 'gunsmith',
    neck: 'general',
    animal: 'general',
    belt: 'general',
};

export function getItemShopType(item: Item): string | null {
    // Even a supported equipment type needs a trader level within the game's shop range.
    if (!itemTypeToShopType.hasOwnProperty(item.type) || !item.traderlevel || item.traderlevel > 30) {
        return null;
    }
    return itemTypeToShopType[item.type];
}
