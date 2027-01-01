import DependencyContainer from 'tsyringe/dist/typings/types/dependency-container';
import { AllTombolaInfo } from './components/tombola/tombola-exporter.types';
import { Initializer } from './initializer';
import { TWCalcPublicApi } from './tw-calc.types';

export function bootstrap(dependencyContainer: DependencyContainer): TWCalcPublicApi {
    const initializer = dependencyContainer.resolve(Initializer);
    const { importer, config, language } = initializer;

    const { version, website } = config;

    return {
        version,
        website,
        doImport: () => {
            importer.start();
        },
        loadPack: languagePack => {
            language.loadPack(languagePack);
        },
        trackChest: (...args) => initializer.chests.trackChest(...args),
        openCraftRecipeWindow: (itemId: number) => initializer.craft.openCraftRecipeWindow(itemId),
        openNearestJobWindowByProductId: (itemId: number) =>
            initializer.nearestJobs.openNearestJobWindowByProductId(itemId),
        openShopWindowByItemId: (itemId: number) => initializer.quests.openShopWindowByItemId(itemId),
        findQuestEmployer: (questEmployer: number) => initializer.quests.findQuestEmployer(questEmployer),
        startNearestJob: (jobId: number) => initializer.nearestJobs.startNearestJob(jobId),
        addTombolaInfo: (tombola: AllTombolaInfo) => initializer.tombolaExporter.addTombolaInfo(tombola),
        _window: initializer.westCalc.window,
        _initializer: initializer,
    };
}
