import { tw2gui } from '../../@types/the-west';

// Keep the game's two-state checkbox sprite at 20px even when its label wraps.
export function getCheckboxRow($: JQueryStatic, checkbox: tw2gui.Checkbox, label: string): JQuery {
    const control = checkbox.getMainDiv();
    const caption = $('<span></span>')
        .text(label)
        .css('cursor', 'pointer')
        .on('click', () => control.trigger('click'));
    return $('<div></div>').css({ display: 'flex', gap: 5, fontSize: 12, lineHeight: '20px' }).append(control, caption);
}
