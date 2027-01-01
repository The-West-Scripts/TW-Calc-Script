/**
 * Keep recovery as the first import. Its timer must survive failures in later imports,
 * dependency registration or bootstrap. It checks for updates only; it never starts the app.
 *
 * Normal startup: inject waits for the game, bootstrap resolves Initializer, and the
 * language callback starts the UI, updater and features. Normal startup joins a pending
 * recovery check or applies its completed cache reset without prompting twice.
 *
 * If the userscript cannot execute at all, only the manager can check @updateURL in banner.js.
 */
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
