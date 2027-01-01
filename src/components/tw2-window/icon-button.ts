import { TheWestWindow } from '../../@types/the-west';

export function getIconButton(window: TheWestWindow, icon: string, title: string, onClick?: () => void): JQuery {
    // Use the game's button so the icon keeps its native hover state and tooltip.
    const { Icon, Iconbutton } = window.west.gui;
    const button = new Iconbutton(new Icon(icon), onClick).setTitle(title);

    // The game sizes the wrapper to its 16px icon, but the button caps are 36px tall.
    return window.$(button.getMainDiv()).css({ height: 36, margin: 0 });
}
