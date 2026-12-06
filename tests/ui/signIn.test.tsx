import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SignIn from '../../src/ui/SignIn';

test('shows a message when the client id is missing', () => {
  render(<SignIn clientId="" onSignIn={async () => {}} />);
  expect(screen.getByText('Google client ID not configured')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Sign in with Google' })).toBeNull();
});

test('calls onSignIn', async () => {
  const onSignIn = vi.fn(async () => {});
  render(<SignIn clientId="abc" onSignIn={onSignIn} />);
  await userEvent.click(screen.getByRole('button', { name: 'Sign in with Google' }));
  expect(onSignIn).toHaveBeenCalled();
});

test('shows the error verbatim with the admin hint', async () => {
  render(<SignIn clientId="abc" onSignIn={async () => { throw new Error('admin_policy_enforced: Blocked by admin'); }} />);
  await userEvent.click(screen.getByRole('button', { name: 'Sign in with Google' }));
  expect(await screen.findByText('admin_policy_enforced: Blocked by admin')).toBeInTheDocument();
  expect(screen.getByText(/school's Google admin restricts outside apps/)).toBeInTheDocument();
});
