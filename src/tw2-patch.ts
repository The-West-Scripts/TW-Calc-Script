import { TheWestWindow, tw2gui } from './@types/the-west';

export function tw2patch(window: TheWestWindow): void {
    patchPlusminusField(window);
    patchCraftingUpdateResources(window);
}

function patchPlusminusField(window: TheWestWindow): void {
    // Recipe controls read the enabled flag when restoring a quantity after a bag update.
    window.west.gui.Plusminusfield.prototype.setEnabled = function (
        this: tw2gui.Plusminusfield,
        isEnabled: boolean,
    ): tw2gui.Plusminusfield {
        this.enabled = isEnabled;
        return this;
    };
}

function patchCraftingUpdateResources(window: TheWestWindow): void {
    const updateResources = window.Crafting.updateResources;

    window.Crafting.updateResources = function () {
        // Bag updates also run when the game's character window has no crafting controls.
        if (!window.CharacterWindow.window) return;
        updateResources.call(window.Crafting);
    };
}
