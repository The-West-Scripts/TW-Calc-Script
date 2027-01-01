// Arm recovery before evaluating the application and its dependency registrations.
import './components/updater/recovery';
import 'reflect-metadata';

import { bootstrap } from './bootstrap';
import { container } from 'tsyringe';
import { inject } from './inject';
import { tw2patch } from './tw2-patch';
import { TWCalcPublicApi } from './tw-calc.types';

// Supply the page's game objects to components without making recovery depend on them.
container.register('window', { useValue: window });
container.register('localStorage', { useValue: localStorage });
container.register('tw2patch', { useValue: tw2patch });

// Only normal startup requires a usable game menu.
inject<TWCalcPublicApi>(bootstrap, window, location);
