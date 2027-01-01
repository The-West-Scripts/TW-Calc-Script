export function twCalcLink(url: string, referrer: string): string {
    // Tag player clicks only, preserving existing parameters such as the updater's cache buster.
    const link = new URL(url);
    link.searchParams.set('utm_source', 'userscript');
    link.searchParams.set('utm_referrer', referrer);
    return link.href;
}
