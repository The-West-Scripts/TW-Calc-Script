// Arm recovery before evaluating the application and its dependency registrations.
import './components/updater/recovery';
import 'reflect-metadata';

import { bootstrap } from './bootstrap';
import { container } from 'tsyringe';
import { inject } from './inject';
import { tw2patch } from './tw2-patch';
import { TWCalcPublicApi } from './tw-calc.types';

container.register('window', { useValue: window });
container.register('localStorage', { useValue: localStorage });
container.register('tw2patch', { useValue: tw2patch });

inject<TWCalcPublicApi>(bootstrap, window, location);
