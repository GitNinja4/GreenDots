/**
 * Platform-related type definitions.
 * Supports extensible platform plugin architecture.
 */

/** Identifiers for supported competitive programming platforms */
export type PlatformId =
  | 'leetcode'
  | 'geeksforgeeks'
  | 'hackerrank'
  | 'codeforces'
  | 'codechef'
  | 'atcoder'
  | 'codingninja'
  | 'interviewbit'
  | 'hackerearth'
  | 'uva'
  | 'spoj';

/** Human-readable platform display names */
export const PLATFORM_NAMES: Record<PlatformId, string> = {
  leetcode: 'LeetCode',
  geeksforgeeks: 'GeeksForGeeks',
  hackerrank: 'HackerRank',
  codeforces: 'Codeforces',
  codechef: 'CodeChef',
  atcoder: 'AtCoder',
  codingninja: 'Coding Ninjas',
  interviewbit: 'InterviewBit',
  hackerearth: 'HackerEarth',
  uva: 'UVa OJ',
  spoj: 'SPOJ',
};

/** Platform brand colors for UI */
export const PLATFORM_COLORS: Record<PlatformId, string> = {
  leetcode: '#FFA116',
  geeksforgeeks: '#2F8D46',
  hackerrank: '#2EC866',
  codeforces: '#1F8ACB',
  codechef: '#5B4638',
  atcoder: '#00C0EF',
  codingninja: '#F28B30',
  interviewbit: '#10A9FF',
  hackerearth: '#2C3E50',
  uva: '#003087',
  spoj: '#1C1C1C',
};

/** Difficulty levels across all platforms */
export type Difficulty = 'easy' | 'medium' | 'hard' | 'unknown';

/** Programming languages */
export type Language =
  | 'cpp'
  | 'c'
  | 'java'
  | 'python'
  | 'python3'
  | 'javascript'
  | 'typescript'
  | 'go'
  | 'rust'
  | 'kotlin'
  | 'swift'
  | 'csharp'
  | 'ruby'
  | 'php'
  | 'scala'
  | 'dart'
  | 'r'
  | 'unknown';

/** Map language id to display name and file extension */
export const LANGUAGE_META: Record<Language, { name: string; ext: string }> = {
  cpp:        { name: 'C++',        ext: 'cpp'  },
  c:          { name: 'C',          ext: 'c'    },
  java:       { name: 'Java',       ext: 'java' },
  python:     { name: 'Python',     ext: 'py'   },
  python3:    { name: 'Python 3',   ext: 'py'   },
  javascript: { name: 'JavaScript', ext: 'js'   },
  typescript: { name: 'TypeScript', ext: 'ts'   },
  go:         { name: 'Go',         ext: 'go'   },
  rust:       { name: 'Rust',       ext: 'rs'   },
  kotlin:     { name: 'Kotlin',     ext: 'kt'   },
  swift:      { name: 'Swift',      ext: 'swift'},
  csharp:     { name: 'C#',         ext: 'cs'   },
  ruby:       { name: 'Ruby',       ext: 'rb'   },
  php:        { name: 'PHP',        ext: 'php'  },
  scala:      { name: 'Scala',      ext: 'scala'},
  dart:       { name: 'Dart',       ext: 'dart' },
  r:          { name: 'R',          ext: 'r'    },
  unknown:    { name: 'Unknown',    ext: 'txt'  },
};

/** Common DSA topics/tags */
export type DsaTopic =
  | 'array'
  | 'string'
  | 'linked-list'
  | 'tree'
  | 'binary-tree'
  | 'bst'
  | 'graph'
  | 'dfs'
  | 'bfs'
  | 'dynamic-programming'
  | 'greedy'
  | 'backtracking'
  | 'recursion'
  | 'binary-search'
  | 'two-pointer'
  | 'sliding-window'
  | 'heap'
  | 'hash-map'
  | 'stack'
  | 'queue'
  | 'trie'
  | 'segment-tree'
  | 'bit-manipulation'
  | 'math'
  | 'sorting'
  | 'divide-and-conquer'
  | 'union-find'
  | 'monotonic-stack'
  | 'prefix-sum'
  | 'number-theory'
  | 'geometry'
  | 'string-matching'
  | string; // Allow custom tags
