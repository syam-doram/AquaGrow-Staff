import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Mail, Lock, Eye, EyeOff, Loader2, AlertCircle, Languages, ArrowRight, ShieldCheck } from 'lucide-react';
import { useStaffI18n } from '../i18n/staffLabels';
import FirebaseOtpPanel, { type ErpOtpChallenge } from '../components/FirebaseOtpPanel';
import './login-aqua.css';

const Login: React.FC = () => {
  const { login, verifyOtp, sendEmailOtp } = useAuth();
  const [challenge, setChallenge] = useState<ErpOtpChallenge | null>(null);
  const { lang, setLang, t } = useStaffI18n();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) { setError('Email and password are required'); return; }
    setError('');
    setLoading(true);
    try {
      const next = await login(email.trim().toLowerCase(), password);
      setPassword('');
      if (next) setChallenge(next); else navigate('/');
    } catch (err: any) {
      const msg = err.response?.data?.error || err.message || 'Login failed';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };


  const te = lang === 'te';

  return (
    <main className="aquagrow-login">
      <section className="login-hero" aria-label={t('brandName')}>
        <div className="login-brand">
          <div className="login-brand-mark" aria-hidden="true" />
          <div>
            <div className="login-brand-name">{t('brandName')}</div>
            <div className="login-brand-sub">AquaGrow ERP</div>
          </div>
        </div>
        <div className="login-hero-copy">
          <p className="login-hero-title">{te ? <>చెరువు నుంచి<br /><span>హార్వెస్ట్ వరకు.</span></> : <>From pond<br />to <span>harvest.</span></>}</p>
          <p className="login-hero-services">{te ? 'ఫీడ్ · మినరల్స్ · మందులు · హార్వెస్ట్' : 'Feed · Minerals · Medicines · Harvest'}</p>
        </div>
      </section>

      <section className="login-panel" aria-labelledby="staff-login-title">
        <div className="login-content">
          <div className="login-heading-row">
            <span className="login-portal-label"><ShieldCheck size={18} /> {t('brandSub')}</span>
            <button type="button" className="login-language" onClick={() => setLang(lang === 'en' ? 'te' : 'en')}
              aria-label={te ? 'Switch to English' : 'Switch to Telugu'}>
              <Languages size={15} /> {lang === 'en' ? 'తెలుగు' : 'English'}
            </button>
          </div>
          <h1 id="staff-login-title" className="login-title">
            {challenge ? (te ? 'లాగిన్ ధృవీకరణ' : 'Verify your sign-in') : (te ? 'స్వాగతం' : 'Welcome back')}
          </h1>
          <p className="login-description">
            {challenge ? (te ? 'కొనసాగడానికి మొబైల్ ధృవీకరణ పూర్తి చేయండి.' : 'Complete mobile verification to continue.') :
              (te ? 'మీ రిజిస్టర్డ్ స్టాఫ్ ఇమెయిల్ మరియు పాస్‌వర్డ్‌తో లాగిన్ అవ్వండి.' : 'Sign in with your registered staff email and password.')}
          </p>

          {error && <div className="login-error" role="alert"><AlertCircle size={16} /><span>{error}</span></div>}

          {challenge ? <div className="login-otp"><FirebaseOtpPanel challenge={challenge} cancel={() => setChallenge(null)}
            sendEmail={sendEmailOtp} verify={async (id, token, method) => { await verifyOtp(id, token, method); navigate('/'); }} /></div> :
            <form onSubmit={handleSubmit} className="login-form">
              <div>
                <label className="login-label" htmlFor="staff-email">{te ? 'ఇమెయిల్' : 'Email address'}</label>
                <div className="login-field">
                  <Mail size={19} className="login-field-icon" aria-hidden="true" />
                  <input id="staff-email" type="email" value={email} onChange={e => setEmail(e.target.value)}
                    placeholder={te ? 'మీ ఇమెయిల్ నమోదు చేయండి' : 'Enter registered email'} autoComplete="email" required />
                </div>
              </div>
              <div>
                <label className="login-label" htmlFor="staff-password">{te ? 'పాస్‌వర్డ్' : 'Password'}</label>
                <div className="login-field login-field-password">
                  <Lock size={19} className="login-field-icon" aria-hidden="true" />
                  <input id="staff-password" type={showPassword ? 'text' : 'password'} value={password}
                    onChange={e => setPassword(e.target.value)} placeholder={te ? 'మీ పాస్‌వర్డ్ నమోదు చేయండి' : 'Enter your password'}
                    autoComplete="current-password" required />
                  <button type="button" className="login-password-toggle" onClick={() => setShowPassword(p => !p)}
                    aria-label={showPassword ? (te ? 'పాస్‌వర్డ్ దాచండి' : 'Hide password') : (te ? 'పాస్‌వర్డ్ చూపించండి' : 'Show password')} aria-pressed={showPassword}>
                    {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                  </button>
                </div>
              </div>
              <button type="submit" disabled={loading} className="login-submit">
                {loading ? <><Loader2 size={19} className="animate-spin" /> {te ? 'లాగిన్ అవుతోంది…' : 'Signing in…'}</> :
                  <>{te ? 'లాగిన్ అవ్వండి' : 'Sign in'} <ArrowRight size={19} /></>}
              </button>
            </form>
          }

          <div className="login-help"><ShieldCheck size={16} /><span>{te ? 'యాక్సెస్ అవసరమైతే మీ మేనేజర్‌ను సంప్రదించండి.' : 'Authorized staff only. Contact your manager if you need access.'}</span></div>
        </div>
      </section>
    </main>
  );
};

export default Login;
