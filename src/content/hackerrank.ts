/**
 * GreenDots – HackerRank Content Script
 * Injected into all HackerRank pages.
 * Detects accepted submissions and sends them to the background worker.
 */

import { hackerRankParser } from '../platforms/hackerrank/parser';
import { startObserver } from './base-content';

startObserver(hackerRankParser);
