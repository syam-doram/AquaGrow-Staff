import React, { useEffect, useRef, useState } from 'react';
import { initializeApp, getApps } from 'firebase/app';
import { getAuth, inMemoryPersistence, setPersistence, RecaptchaVerifier, signInWithPhoneNumber, signOut, type ConfirmationResult } from 'firebase/auth';

export interface ErpOtpChallenge {
  otp_required: true;
  challenge_id: string;
  phone_number: string;
  challenge_expires_at: string;
}

function getErpFirebaseAuth() {
  const env = import.meta.env;
  const config = {
    apiKey: env.VITE_FIREBASE_API_KEY,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: env.VITE_FIREBASE_PROJECT_ID,
    appId: env.VITE_FIREBASE_APP_ID,
  };
  if (Object.values(config).some(v => !v)) throw new Error('Firebase OTP configuration is incomplete. Contact the administrator.');
  const app = getApps().find(a => a.name === 'erp-phone-otp') || initializeApp(config, 'erp-phone-otp');
  return getAuth(app);
}

export default function FirebaseOtpPanel({ challenge, verify, cancel }: {
  challenge: ErpOtpChallenge;
  verify: (challengeId: string, firebaseToken: string) => Promise<void>;
  cancel: () => void;
}) {
  const captchaContainer = useRef<HTMLDivElement>(null);
  const verifier = useRef<RecaptchaVerifier | null>(null);
  const confirmation = useRef<ConfirmationResult | null>(null);
  const alive = useRef(true);
  const busyRef = useRef(false);
  const sentAt = useRef(0);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [seconds, setSeconds] = useState(() => Math.max(0, Math.ceil((Date.parse(challenge.challenge_expires_at) - Date.now()) / 1000)));
  useEffect(() => {
    alive.current = true;
    const timer = window.setInterval(() => setSeconds(Math.max(0, Math.ceil((Date.parse(challenge.challenge_expires_at) - Date.now()) / 1000))), 1000);
    return () => { alive.current = false; window.clearInterval(timer); verifier.current?.clear(); verifier.current = null; };
  }, [challenge.challenge_expires_at]);

  const send = async () => {
    if (busyRef.current || seconds === 0 || !captchaContainer.current || Date.now() - sentAt.current < 60_000) return;
    busyRef.current = true; setBusy(true); setError('');
    try {
      const auth = getErpFirebaseAuth();
      await setPersistence(auth, inMemoryPersistence);
      if (auth.currentUser) await signOut(auth);
      if (!alive.current) return;
      verifier.current?.clear();
      verifier.current = new RecaptchaVerifier(auth, captchaContainer.current, { size: 'invisible' });
      confirmation.current = await signInWithPhoneNumber(auth, challenge.phone_number, verifier.current);
      if (alive.current) { sentAt.current = Date.now(); setSent(true); setCode(''); }
    } catch {
      if (alive.current) setError('Unable to send SMS. Check Firebase setup, mobile number and network, then try again.');
    } finally {
      busyRef.current = false; if (alive.current) setBusy(false);
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busyRef.current || !confirmation.current || seconds === 0 || !/^\d{6}$/.test(code)) return;
    busyRef.current = true; setBusy(true); setError('');
    let auth: ReturnType<typeof getErpFirebaseAuth> | undefined;
    try {
      auth = getErpFirebaseAuth();
      const credential = await confirmation.current.confirm(code);
      const token = await credential.user.getIdToken();
      if (alive.current) await verify(challenge.challenge_id, token);
    } catch (e: any) {
      if (alive.current) setError(e?.response?.data?.error || (e?.code === 'auth/invalid-verification-code' ? 'Incorrect OTP. Try again.' : e?.code?.startsWith('auth/') ? 'Firebase verification failed. Try again.' : e?.message || 'Login verification failed.'));
    } finally {
      if (auth) await signOut(auth).catch(() => {});
      busyRef.current = false; if (alive.current) setBusy(false);
    }
  };
  const masked = '+91 ••••••' + challenge.phone_number.slice(-4);
  const canResend = Date.now() - sentAt.current >= 60_000;
  return (
    <div className="space-y-4 rounded-xl border border-emerald-500/25 p-4 text-sm">
      <h3 className="text-lg font-bold text-white">Verify your mobile</h3>
      <p className="text-zinc-300">Firebase will send a verification SMS to your registered number {masked}.</p>
      <p className="text-xs text-zinc-400">Login verification expires in {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}.</p>
      <div ref={captchaContainer} />
      {error && <p role="alert" className="rounded-lg bg-red-500/10 p-3 text-red-300">{error}</p>}
      {sent && <form onSubmit={submit} className="space-y-3">
        <label htmlFor="erp-otp" className="text-zinc-300">6-digit SMS code</label>
        <input id="erp-otp" autoComplete="one-time-code" inputMode="numeric" maxLength={6} value={code}
          onChange={e => setCode(e.target.value.replace(/\D/g, ''))} className="w-full rounded-lg border border-white/20 bg-zinc-950 px-4 py-3 text-white tracking-widest" />
        <button type="submit" disabled={busy || seconds === 0 || code.length !== 6} className="w-full rounded-lg bg-emerald-600 px-4 py-3 font-semibold text-white disabled:opacity-50">Verify &amp; sign in</button>
      </form>}
      <button type="button" onClick={send} disabled={busy || seconds === 0 || (sent && !canResend)}
        className="w-full rounded-lg border border-white/20 px-4 py-3 text-white disabled:opacity-50">{busy ? 'Please wait…' : sent ? 'Resend SMS' : 'Send OTP'}</button>
      <button type="button" onClick={cancel} disabled={busy} className="w-full text-xs text-zinc-300 underline">Back to password login</button>
    </div>
  );
}
