import React, { useEffect, useRef, useState } from 'react';
import { initializeApp, getApps } from 'firebase/app';
import { getAuth, inMemoryPersistence, setPersistence, RecaptchaVerifier, signInWithPhoneNumber, signOut, type ConfirmationResult } from 'firebase/auth';

export interface ErpOtpChallenge {
  otp_required: true;
  challenge_id: string;
  phone_number?: string | null;
  email_masked?: string;
  challenge_expires_at: string;
}

function getErpFirebaseAuth() {
  const env = import.meta.env;
  const config = {
    apiKey: String(env.VITE_FIREBASE_API_KEY || '').trim(),
    authDomain: String(env.VITE_FIREBASE_AUTH_DOMAIN || '').trim(),
    projectId: String(env.VITE_FIREBASE_PROJECT_ID || '').trim(),
    appId: String(env.VITE_FIREBASE_APP_ID || '').trim(),
  };
  if (Object.values(config).some(v => !v)) throw new Error('Firebase OTP configuration is incomplete. Contact the administrator.');
  const app = getApps().find(a => a.name === 'erp-phone-otp') || initializeApp(config, 'erp-phone-otp');
  return getAuth(app);
}

// Display diagnostic codes without logging credentials, phone numbers or CAPTCHA tokens.
function smsErrorMessage(error: unknown): string {
  const rawCode = (error as { code?: unknown } | null)?.code;
  const code = typeof rawCode === 'string' && /^auth\/[a-z0-9-]+$/.test(rawCode) ? rawCode : '';
  switch (code) {
    case 'auth/invalid-app-credential':
    case 'auth/captcha-check-failed':
      return 'Firebase rejected the security check (' + code + '). Try a fresh CAPTCHA. If it repeats, check the authorized domain and Firebase reCAPTCHA configuration.';
    case 'auth/unauthorized-domain':
    case 'auth/app-not-authorized':
      return 'This website is not authorized for Firebase authentication (' + code + '). Contact the administrator.';
    case 'auth/invalid-phone-number':
      return 'The registered mobile number is invalid (' + code + '). Contact the administrator.';
    case 'auth/too-many-requests':
    case 'auth/quota-exceeded':
      return 'Firebase has limited SMS verification requests (' + code + '). Wait before trying again.';
    case 'auth/operation-not-allowed':
    case 'auth/billing-not-enabled':
      return 'Firebase phone authentication or SMS billing is not available (' + code + '). Contact the administrator.';
    case 'auth/network-request-failed':
      return 'Network error while sending SMS (' + code + '). Check your connection and retry.';
    default:
      return 'Unable to send SMS. Check Firebase setup, mobile number and network, then try again.' + (code ? ' (' + code + ')' : '');
  }
}

function SmsOtpPanel({ challenge, verify, cancel }: {
  challenge: ErpOtpChallenge & { phone_number: string };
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
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [seconds, setSeconds] = useState(() => Math.max(0, Math.ceil((Date.parse(challenge.challenge_expires_at) - Date.now()) / 1000)));
  const clearVerifier = () => {
    const current = verifier.current;
    verifier.current = null;
    if (current) {
      try { current.clear(); } catch { /* Unmounted or already cleared. */ }
    }
  };
  useEffect(() => {
    alive.current = true;
    const timer = window.setInterval(() => setSeconds(Math.max(0, Math.ceil((Date.parse(challenge.challenge_expires_at) - Date.now()) / 1000))), 1000);
    return () => { alive.current = false; window.clearInterval(timer); clearVerifier(); };
  }, [challenge.challenge_expires_at]);

  const send = async () => {
    if (busyRef.current || seconds === 0 || !captchaContainer.current || Date.now() - sentAt.current < 60_000) return;
    busyRef.current = true; setBusy(true); setSending(true); setError('');
    // Resending replaces the previous challenge. Never reuse a CAPTCHA token.
    confirmation.current = null; setSent(false); setCode('');
    try {
      const auth = getErpFirebaseAuth();
      await setPersistence(auth, inMemoryPersistence);
      if (auth.currentUser) await signOut(auth);
      if (!alive.current || !captchaContainer.current) return;
      clearVerifier();
      const appVerifier = new RecaptchaVerifier(auth, captchaContainer.current, {
        size: 'normal',
        theme: 'dark',
      });
      verifier.current = appVerifier;
      // Render a visible checkbox before SMS verification. The Firebase SDK still
      // performs Enterprise verification when configured and handles the v2 fallback.
      await appVerifier.render();
      if (!alive.current || verifier.current !== appVerifier) return;
      const result = await signInWithPhoneNumber(auth, challenge.phone_number, appVerifier);
      if (alive.current) {
        sentAt.current = Date.now();
        if (Date.now() >= Date.parse(challenge.challenge_expires_at)) {
          setError('Login verification expired. Go back and sign in again.');
          return;
        }
        confirmation.current = result;
        setSent(true);
      }
    } catch (e: unknown) {
      if (alive.current) setError(smsErrorMessage(e));
    } finally {
      clearVerifier();
      busyRef.current = false;
      if (alive.current) { setBusy(false); setSending(false); }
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
      {sending && <p role="status" className="text-xs text-zinc-300">Complete the security checkbox or image challenge below if prompted. The SMS will be sent automatically.</p>}
      <div ref={captchaContainer} className="min-w-0 overflow-x-auto" />
      {error && <p role="alert" className="rounded-lg bg-red-500/10 p-3 text-red-300">{error}</p>}
      {sent && <form onSubmit={submit} className="space-y-3">
        <label htmlFor="erp-otp" className="text-zinc-300">6-digit SMS code</label>
        <input id="erp-otp" autoComplete="one-time-code" inputMode="numeric" maxLength={6} value={code}
          onChange={e => setCode(e.target.value.replace(/\D/g, ''))} className="w-full rounded-lg border border-white/20 bg-zinc-950 px-4 py-3 text-white tracking-widest" />
        <button type="submit" disabled={busy || seconds === 0 || code.length !== 6} className="w-full rounded-lg bg-emerald-600 px-4 py-3 font-semibold text-white disabled:opacity-50">Verify &amp; sign in</button>
      </form>}
      <button type="button" onClick={send} disabled={busy || seconds === 0 || !canResend}
        className="w-full rounded-lg border border-white/20 px-4 py-3 text-white disabled:opacity-50">{sending ? 'Waiting for security check…' : busy ? 'Please wait…' : sent ? 'Resend SMS' : 'Send OTP'}</button>
      <button type="button" onClick={cancel} disabled={busy && !sending} className="w-full text-xs text-zinc-300 underline">Back to password login</button>
    </div>
  );
}

type OtpMethod = 'sms' | 'email';
type EmailSend = (challengeId: string) => Promise<void>;
type OtpVerify = (challengeId: string, proof: string, method?: OtpMethod) => Promise<void>;

function EmailOtpPanel({ challenge, verify, sendEmail, cancel }: {
  challenge: ErpOtpChallenge;
  verify: OtpVerify;
  sendEmail: EmailSend;
  cancel: () => void;
}) {
  const alive = useRef(true);
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [clock, setClock] = useState(Date.now());
  const [nextSend, setNextSend] = useState(0);
  useEffect(() => {
    alive.current = true;
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => { alive.current = false; window.clearInterval(timer); };
  }, []);
  const seconds = Math.max(0, Math.ceil((Date.parse(challenge.challenge_expires_at) - clock) / 1000));
  const cooldown = Math.max(0, Math.ceil((nextSend - clock) / 1000));

  const send = async () => {
    if (pending.current || !seconds || cooldown) return;
    pending.current = true; setBusy(true); setError('');
    setNextSend(Date.now() + 60_000);
    try {
      await sendEmail(challenge.challenge_id);
      if (alive.current) { setSent(true); setCode(''); }
    } catch (e: any) {
      if (alive.current) setError(e?.response?.data?.error || e?.message || 'Email could not be sent. Try SMS or retry later.');
    } finally {
      pending.current = false; if (alive.current) setBusy(false);
    }
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pending.current || !seconds || !/^\d{6}$/.test(code)) return;
    pending.current = true; setBusy(true); setError('');
    try { await verify(challenge.challenge_id, code, 'email'); }
    catch (e: any) {
      if (alive.current) setError(e?.response?.data?.error || e?.message || 'Email verification failed.');
    } finally {
      pending.current = false; if (alive.current) setBusy(false);
    }
  };
  return (
    <div className="space-y-4 rounded-xl border border-emerald-500/25 p-4 text-sm">
      <h3 className="text-lg font-bold text-white">Verify your email</h3>
      <p className="text-zinc-300">Receive a 6-digit code at your registered email {challenge.email_masked}.</p>
      <p className="text-xs text-zinc-400">Login verification expires in {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}.</p>
      {sent && <p role="status" className="rounded-lg bg-emerald-500/10 p-3 text-emerald-300">Code requested. Check your inbox and spam folder.</p>}
      {error && <p role="alert" className="rounded-lg bg-red-500/10 p-3 text-red-300">{error}</p>}
      {seconds === 0 && <p role="alert" className="text-amber-300">Login expired. Go back and sign in again.</p>}
      <button type="button" onClick={send} disabled={busy || !seconds || cooldown > 0}
        className="w-full rounded-lg border border-white/20 px-4 py-3 text-white disabled:opacity-50">{busy ? 'Please wait…' : cooldown ? 'Resend available in ' + cooldown + 's' : sent ? 'Resend email OTP' : 'Send email OTP'}</button>
      <form onSubmit={submit} className="space-y-3">
        <label htmlFor="erp-email-otp" className="text-zinc-300">6-digit email code</label>
        <input id="erp-email-otp" autoComplete="one-time-code" inputMode="numeric" maxLength={6} value={code}
          onChange={e => setCode(e.target.value.replace(/\D/g, ''))} className="w-full rounded-lg border border-white/20 bg-zinc-950 px-4 py-3 text-white tracking-widest" />
        <button type="submit" disabled={busy || seconds === 0 || code.length !== 6} className="w-full rounded-lg bg-emerald-600 px-4 py-3 font-semibold text-white disabled:opacity-50">Verify &amp; sign in</button>
      </form>
      <button type="button" onClick={cancel} disabled={busy} className="w-full text-xs text-zinc-300 underline">Back to password login</button>
    </div>
  );
}

export default function FirebaseOtpPanel({ challenge, verify, sendEmail, cancel }: {
  challenge: ErpOtpChallenge;
  verify: OtpVerify;
  sendEmail: EmailSend;
  cancel: () => void;
}) {
  const hasEmail = Boolean(challenge.email_masked);
  const hasPhone = Boolean(challenge.phone_number);
  const [method, setMethod] = useState<OtpMethod>(() => hasEmail ? 'email' : 'sms');
  const selected = method === 'email' && hasEmail ? 'email' : hasPhone ? 'sms' : 'email';
  return <div className="space-y-3">
    {hasEmail && hasPhone && <div role="group" aria-label="OTP delivery method" className="grid grid-cols-2 gap-2">
      {(['email', 'sms'] as const).map(m => <button key={m} type="button" aria-pressed={selected === m}
        onClick={() => setMethod(m)} className={'rounded-lg border px-3 py-3 text-sm font-semibold ' +
          (selected === m ? 'border-emerald-400 bg-emerald-600 text-white' : 'border-white/25 text-zinc-300')}>
        {m === 'email' ? 'Email OTP' : 'SMS OTP'}
      </button>)}
    </div>}
    {selected === 'email' && hasEmail ? <EmailOtpPanel key={challenge.challenge_id} challenge={challenge} verify={verify} sendEmail={sendEmail} cancel={cancel} /> :
      hasPhone ? <SmsOtpPanel key={challenge.challenge_id} challenge={{ ...challenge, phone_number: challenge.phone_number! }} verify={verify} cancel={cancel} /> :
        <div className="space-y-3 text-white"><p>No registered verification method. Contact the owner.</p>
          <button type="button" onClick={cancel} className="underline">Back to password login</button></div>}
  </div>;
}
