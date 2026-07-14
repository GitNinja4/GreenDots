/**
 * GreenDots – LeetCode Content Script
 * Injected into all LeetCode pages.
 * Detects accepted submissions and sends them to the background worker.
 */

import { leetCodeParser } from '../platforms/leetcode/parser';
import { startObserver } from './base-content';

startObserver(leetCodeParser);
