import $ from 'jquery';
import { bootstrap } from './bootstrap';
import { container } from 'tsyringe';
import { Game, GameScript, TheWestWindow } from './@types/the-west';
import { Initializer } from './initializer';
import { Language } from './components/language/language';
import { Mock } from 'ts-mocks';
import { VERSION } from './constants';

describe('bootstrap', () => {
    // Child containers share singleton instances with the initializer specs.
    afterEach(() => container.clearInstances());

    it('resolves the application and exposes its initializer and version on the public API', () => {
        // assemble
        const dependencyContainer = container.createChildContainer();
        const game = new Mock<TheWestWindow>({
            $,
            console,
            Game: new Mock<Game>({ version: 2.266 }).Object,
            TheWestApi: { register: () => new Mock<GameScript>().Object },
        }).Object;
        dependencyContainer.register('window', { useValue: game });
        dependencyContainer.register('localStorage', { useValue: { getItem: () => null } });
        dependencyContainer.register('tw2patch', { useValue: Mock.ANY_FUNC });

        // clearInstances also removes the values registered by the component decorators.
        dependencyContainer.register('onGoingEntry', { useValue: Mock.ANY_FUNC });
        dependencyContainer.register('timeout', { useValue: 1000 });

        // Resolve the real component graph but stop before fetching translations or starting timers.
        const initLanguage = spyOn(Language.prototype, 'init');

        // act
        const twCalcObject = bootstrap(dependencyContainer);

        // assert
        expect(initLanguage).toHaveBeenCalledTimes(1);
        expect(twCalcObject._initializer).toBe(dependencyContainer.resolve(Initializer));
        expect(twCalcObject.version).toBe(VERSION);
    });
});
