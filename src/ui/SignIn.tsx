import { useState } from 'react';

export default function SignIn({ clientId, onSignIn }: { clientId: string; onSignIn: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!clientId) return <p role="alert">Google client ID not configured</p>;

  async function signIn() {
    setBusy(true);
    setError('');
    try {
      await onSignIn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="sign-in">
      <p>Topo saves your plans to a folder called ‘Topo’ in your Google Drive. It can only see files it creates.</p>
      <button type="button" className="primary" onClick={signIn} disabled={busy}>
        Sign in with Google
      </button>
      {error && (
        <div role="alert" className="error">
          <p>{error}</p>
          <p>If this says the app is blocked by your organisation, your school's Google admin restricts outside apps.</p>
        </div>
      )}
    </section>
  );
}
