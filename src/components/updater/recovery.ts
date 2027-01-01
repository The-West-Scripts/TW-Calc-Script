import { scheduleUpdateFallback } from './update-check';

// This entry point must run even if a later application import throws.
scheduleUpdateFallback(window);
