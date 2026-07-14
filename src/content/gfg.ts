/**
 * GreenDots – GeeksforGeeks Content Script
 * Injected into all GeeksforGeeks pages.
 * Detects accepted submissions and sends them to the background worker.
 */

import { gfgParser } from '../platforms/gfg/parser';
import { startObserver } from './base-content';

startObserver(gfgParser);
