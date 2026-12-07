// Every stage word the server reads after "move X to" is read as a stage here too (the list is copied from the server; see its fixture note).
import { readLeadCommand } from '../src/leadCommand';
import { words } from './fixtures/leadStageWords.json';

test.each(words)("'move X to %s' is a stage move", (word) => {
  expect(readLeadCommand(`move L-1 to ${word}`)?.stage).toBeDefined();
});
