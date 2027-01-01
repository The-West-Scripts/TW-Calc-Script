import { bootstrap } from './bootstrap';
import { Config } from './components/config/config';
import { container } from 'tsyringe';
import { Initializer } from './initializer';
import { Mock } from 'ts-mocks';
import { WestCalc } from './components/west-calc/west-calc';

describe('bootstrap', () => {
    it('exposes the installed version on the public API', () => {
        // assemble
        const dependencyContainer = container.createChildContainer();
        const config = new Config();
        const initializer = new Mock<Initializer>({ config, westCalc: new Mock<WestCalc>().Object });
        dependencyContainer.register(Initializer, { useValue: initializer.Object });

        // act
        const twCalcObject = bootstrap(dependencyContainer);

        // assert
        expect(twCalcObject.version).toBe(config.version);
        expect(twCalcObject._initializer).toBe(initializer.Object);
    });
});
