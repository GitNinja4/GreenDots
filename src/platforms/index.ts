/**
 * Platform parsers registry.
 * Import and register all platform parsers here.
 */

import { platformRegistry } from './base';
import { leetCodeParser } from './leetcode/parser';
import { gfgParser } from './gfg/parser';
import { hackerRankParser } from './hackerrank/parser';

// Register all parsers
platformRegistry.register(leetCodeParser);
platformRegistry.register(gfgParser);
platformRegistry.register(hackerRankParser);

export { platformRegistry };
export * from './base';
