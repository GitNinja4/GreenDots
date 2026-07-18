import { describe, it, expect } from 'vitest';
import { GFGParser } from './parser';

describe('GFGParser', () => {
  it('detects accepted submissions from modern GFG result banners', () => {
    const parser = new GFGParser();
    const document = global.document;

    document.body.innerHTML = `
      <div class="problem-statement">
        <h1>Count the Triplets</h1>
      </div>
      <div class="difficulty">Medium</div>
      <div class="result-modal__result">
        <h2>Accepted</h2>
      </div>
      <div class="code-view-tabs">
        <button class="active">C++</button>
      </div>
      <div class="ace_editor" data-lang="cpp"></div>
      <div class="ace_line">int main() {</div>
      <div class="ace_line">return 0;</div>
      <div class="ace_line">}</div>
    `;

    const url = 'https://www.geeksforgeeks.org/problems/count-the-triplets/1';

    expect(parser.isSubmissionPage(url)).toBe(true);
    expect(parser.isAcceptedSubmission(document)).toBe(true);

    const submission = parser.extractSubmission(document, url);
    expect(submission).not.toBeNull();
    expect(submission?.status).toBe('accepted');
    expect(submission?.problemTitle).toBe('Count the Triplets');
    expect(submission?.language).toBe('cpp');
  });

  it('prefers explicit selected language over unrelated page text', () => {
    const parser = new GFGParser();
    const document = global.document;

    document.body.innerHTML = `
      <div class="problem-statement">
        <h1>Sample C++ Problem</h1>
      </div>
      <div class="result-modal__result">
        <h2>Accepted</h2>
      </div>
      <div class="code-view-tabs">
        <button class="active">C++</button>
      </div>
      <div class="ace_editor" data-lang="cpp"></div>
      <div class="ace_line">#include &lt;bits/stdc++.h&gt;</div>
      <div class="ace_line">using namespace std;</div>
      <div class="ace_line">int main() { return 0; }</div>
      <div class="problem-content">
        <p>Example input for Python 3 users: ...</p>
      </div>
    `;

    const url = 'https://www.geeksforgeeks.org/problems/sample-cpp-problem/1';
    const submission = parser.extractSubmission(document, url);

    expect(submission).not.toBeNull();
    expect(submission?.language).toBe('cpp');
  });
});
