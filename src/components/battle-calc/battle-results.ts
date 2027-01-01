import { BattleCalcOutput } from './battle-calc.types';
import { Config } from '../config/config';
import { Language } from '../language/language';

export function getBattleResults($: JQueryStatic, config: Config, language: Language): JQuery {
    // Attack and defense use the same stats, so scope their labels and values by side.
    const section = (side: string, title: number, color: string) => {
        const rows = $('<div></div>').css({
            display: 'grid',
            gridTemplateColumns: '20px 1fr auto',
            alignItems: 'center',
            gap: '12px 6px',
        });
        const row = (name: string, label: number, icon: string) => {
            rows.append(
                $(`<img alt="" src="${config.cdn}images/fort/battle/${icon}.png">`).css('justify-self', 'center'),
                $('<span></span>').text(language.getTranslation(label)),
                $('<b></b>').attr('data-stat', name).css('text-align', 'right'),
            );
        };
        row('hit', 14, 'attacker_primary');
        row('dodge', 51, 'defender_secondary');
        row('resistance', 140, 'resistance');

        return $('<div></div>')
            .attr('data-side', side)
            .append($('<h4></h4>').css({ color, marginBottom: 12 }).text(language.getTranslation(title)), rows);
    };

    // Health and damage apply to the character, not to either side.
    const totals = $('<div></div>').css({
        gridColumn: '1 / -1',
        display: 'flex',
        justifyContent: 'space-between',
        gap: 8,
        flexWrap: 'wrap',
    });
    totals.append(
        $('<span></span>')
            .text(`${language.getTranslation(28)}: `)
            .append('<b data-stat="health"></b>'),
        $('<span></span>')
            .text(`${language.getTranslation(141)}: `)
            .append('<b data-stat="damage"></b>'),
    );

    return $('<div></div>')
        .css({
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: '20px 32px',
            fontSize: 14,
            fontVariantNumeric: 'tabular-nums',
        })
        .append(
            section('attack', 31, 'darkred'),
            section('defense', 33, 'darkblue'),
            $('<hr>').css('grid-column', '1 / -1'),
            totals,
        );
}

export function updateBattleResults(root: JQuery, output: BattleCalcOutput, language: Language): void {
    // Update each side inside the active tab without touching the other calculator.
    for (const side of ['attack', 'defense'] as const) {
        const stats = output[side];
        const section = root.find(`[data-side="${side}"]`);
        section.find('[data-stat="hit"]').text(stats.hit);
        section.find('[data-stat="dodge"]').text(stats.dodge);
        section.find('[data-stat="resistance"]').text(`${stats.resistance} (+${stats.resistance_bonus})`);
    }

    // The totals appear once below both sides.
    root.find('[data-stat="health"]').text(`${output.health} ${language.getTranslation(252)}`);
    root.find('[data-stat="damage"]').text(output.damage);
}
