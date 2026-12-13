import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreAnswer, buildInterviewQuestion } from './interviewService.js';

test('strong answers score higher than weak answers', () => {
  const strong = scoreAnswer('I used STAR framework, aligned with business goals, and measured impact with clear metrics.', 'behavioral');
  const weak = scoreAnswer('I did some work and it was fine.', 'behavioral');

  assert.ok(strong.communicationScore > weak.communicationScore);
  assert.ok(strong.confidenceScore > weak.confidenceScore);
});

test('question builder includes the target role and difficulty', () => {
  const question = buildInterviewQuestion('Software Engineer', 'medium');
  assert.match(question, /Software Engineer/i);
  assert.match(question, /medium/i);
});
