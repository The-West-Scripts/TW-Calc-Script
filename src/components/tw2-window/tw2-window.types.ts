export interface TW2WindowOptions {
    reloadable: boolean;
    fitContent: boolean;
    title: TW2WindowPlainText | TW2WindowTranslation;
    size: { width: number; height: number } | null;
    content: { marginTop: number; marginLeft: number; marginBottom: number; marginRight: number };
}

export type TW2WindowPlainText = string;

export interface TW2WindowTranslation {
    type: 'translation';
    translation: number;
}

export interface TW2WindowTabInitOptions<InitOptions> {
    // Asynchronous views signal when their content is ready to replace the loader.
    loadCallback: () => void;
    options?: InitOptions;
}

export interface TW2WindowView<Tab, InitOptions = undefined> {
    key: Tab;
    title: TW2WindowPlainText | TW2WindowTranslation | undefined;
    // A loader gives the game time to paint before the tab builds expensive controls.
    loader?: boolean;
    // Each visit replaces the previous content.
    getMainDiv(): JQuery;
    // Controls are attached to the pane before initialization.
    init?(initOptions: TW2WindowTabInitOptions<InitOptions>): void;
    // Release subscriptions when the entire window closes, not on a tab switch.
    destroy?(): void;
}

export interface TW2WindowFactoryView {
    getMainDiv(): JQuery;
}

export interface TW2WindowPosition {
    x: number;
    y: number;
}

export interface TW2WindowOpenOptions<Tab, TabInitOptions = undefined> {
    tab: Tab;
    position: TW2WindowPosition;
    tabInitOptions?: TabInitOptions;
}
