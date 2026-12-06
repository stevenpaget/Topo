import { render, screen } from '@testing-library/react';
import App from '../src/ui/App';
import { yearFileName, backupFileName } from '../src/config';

test('app renders title', () => {
  render(<App />);
  expect(screen.getByRole('heading', { name: 'Topo' })).toBeInTheDocument();
});
test('file names use en dash', () => {
  expect(yearFileName('2027-28')).toBe('Topo – 2027-28.json');
  expect(backupFileName('2027-28', '2027-09-14')).toBe('Topo – 2027-28 – 2027-09-14.json');
});
