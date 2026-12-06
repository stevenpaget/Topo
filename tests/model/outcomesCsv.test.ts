import { outcomesToCsv, parseOutcomesCsv, OUTCOMES_HEADER } from '../../src/model/outcomesCsv';

const HEADER = 'subject,strand,learning_outcome,code,description';

test('header constant matches the classroom tool format', () => {
  expect(OUTCOMES_HEADER).toBe(HEADER);
});

test('parses rows, quoted commas, doubled quotes, CRLF and a byte-order mark', () => {
  const text = '﻿' + HEADER + '\r\n' +
    'Math 7,Number,Analyzes positive and negative numbers,M7.N1.1,Relates absolute value.\r\n' +
    'Math 7,Number,Analyzes positive and negative numbers,M7.N1.2,"Converts between fractions and decimals, including ""negative"" numbers."\r\n' +
    '\r\n';
  const { outcomes, errors } = parseOutcomesCsv(text);
  expect(errors).toEqual([]);
  expect(outcomes).toEqual([
    { subject: 'Math 7', strand: 'Number', learningOutcome: 'Analyzes positive and negative numbers', code: 'M7.N1.1', description: 'Relates absolute value.' },
    { subject: 'Math 7', strand: 'Number', learningOutcome: 'Analyzes positive and negative numbers', code: 'M7.N1.2', description: 'Converts between fractions and decimals, including "negative" numbers.' },
  ]);
});

test('a quoted cell may span lines', () => {
  const { outcomes } = parseOutcomesCsv(`${HEADER}\nScience 7,Skills,,SC7.SK.1,"Line one\nline two"\n`);
  expect(outcomes[0].description).toBe('Line one\nline two');
  expect(outcomes[0].learningOutcome).toBe('');
});

test('rejects a file whose first row is not the expected header', () => {
  const { outcomes, errors } = parseOutcomesCsv('code,description\nM7.N1.1,x\n');
  expect(outcomes).toEqual([]);
  expect(errors).toEqual([`The first row must be: ${HEADER}`]);
});

test('skips rows with no code or a repeated code, and says which', () => {
  const text = `${HEADER}\nMath 7,Number,,M7.N1.1,a\nMath 7,Number,,,b\nMath 7,Number,,M7.N1.1,c\n`;
  const { outcomes, errors } = parseOutcomesCsv(text);
  expect(outcomes.map((o) => o.description)).toEqual(['a']);
  expect(errors).toEqual(['Row 3: no code — skipped', 'Row 4: code M7.N1.1 appears twice — skipped']);
});

test('export writes the header and quotes only where needed, and reads back the same', () => {
  const outcomes = [
    { subject: 'Math 7', strand: 'Number', learningOutcome: 'Applies operations', code: 'M7.N2.1', description: 'Uses −, ×, and "÷".' },
    { subject: 'Peaks Outcomes', strand: 'Peaks Outcomes', learningOutcome: '', code: 'P.OE.1', description: 'Navigates toward supports' },
  ];
  const csv = outcomesToCsv(outcomes);
  expect(csv.split('\r\n')[0]).toBe(HEADER);
  expect(csv).toContain('"Uses −, ×, and ""÷""."');
  expect(csv).toContain('Peaks Outcomes,Peaks Outcomes,,P.OE.1,Navigates toward supports');
  expect(parseOutcomesCsv(csv).outcomes).toEqual(outcomes);
});
