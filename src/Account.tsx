import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Check, Eye, EyeOff, Mail, ShieldCheck } from 'lucide-react';
import type { Provider, User } from '@supabase/supabase-js';
import { messages, type Language } from './i18n';
import { interfaceText } from './interfaceText';
import { accountText } from './accountText';
import { sharingText } from './communityText';
import { authRedirect, getAuthProviders, supabase, type AuthProviderAvailability } from './supabase';

const providers = [
  { id: 'google', name: 'Google', mark: 'G' },
  { id: 'azure', name: 'Microsoft', mark: '', scopes: 'email' },
  { id: 'custom:yahoo', name: 'Yahoo', mark: 'y!', scopes: 'openid email profile' }
] as const satisfies readonly { id: Provider; name: string; mark: string; scopes?: string }[];
type SocialProvider = typeof providers[number];
type AuthStatus = '' | 'verifyEmail' | 'authFailed' | 'invalidCredentials' | 'confirmationLinkInvalid'
  | 'emailNotConfirmed' | 'emailRateLimited' | 'emailDeliveryFailed' | 'confirmed' | 'providerUnavailable'
  | 'weakPassword' | 'existingAccount' | 'cancelled' | 'authConnection' | 'resetSent' | 'passwordUpdated';

const labels = {
  en: ['or use email', 'Show password', 'Hide password', 'Confirm email', 'Email confirmed.', 'This provider is currently unavailable. You can use email instead.', 'Choose a stronger password.', 'This email is already registered. Try signing in.', 'Sign-in was cancelled.'],
  es: ['o usá tu correo', 'Mostrar contraseña', 'Ocultar contraseña', 'Confirmar correo', 'Correo confirmado.', 'Este proveedor no está disponible. Podés usar tu correo.', 'Elegí una contraseña más segura.', 'Este correo ya está registrado. Probá iniciar sesión.', 'Se canceló el inicio de sesión.'],
  fr: ['ou par e-mail', 'Afficher le mot de passe', 'Masquer le mot de passe', 'Confirmer l’e-mail', 'Adresse confirmée.', 'Ce fournisseur est indisponible. Utilisez votre e-mail.', 'Choisissez un mot de passe plus sûr.', 'Cette adresse est déjà enregistrée. Connectez-vous.', 'La connexion a été annulée.'],
  pt: ['ou use seu e-mail', 'Mostrar senha', 'Ocultar senha', 'Confirmar e-mail', 'E-mail confirmado.', 'Este provedor está indisponível. Use seu e-mail.', 'Escolha uma senha mais forte.', 'Este e-mail já está cadastrado. Tente entrar.', 'O login foi cancelado.'],
  it: ['o usa l’email', 'Mostra password', 'Nascondi password', 'Conferma email', 'Email confermata.', 'Questo provider non è disponibile. Usa la tua email.', 'Scegli una password più sicura.', 'Questa email è già registrata. Prova ad accedere.', 'Accesso annullato.'],
  de: ['oder per E-Mail', 'Passwort anzeigen', 'Passwort ausblenden', 'E-Mail bestätigen', 'E-Mail bestätigt.', 'Dieser Anbieter ist derzeit nicht verfügbar. Nutze deine E-Mail.', 'Wähle ein stärkeres Passwort.', 'Diese E-Mail ist bereits registriert. Melde dich an.', 'Anmeldung abgebrochen.'],
  ru: ['или по почте', 'Показать пароль', 'Скрыть пароль', 'Подтвердить почту', 'Почта подтверждена.', 'Этот провайдер недоступен. Войдите по почте.', 'Выберите более надёжный пароль.', 'Этот адрес уже зарегистрирован. Попробуйте войти.', 'Вход отменён.'],
  'zh-Hans': ['或使用邮箱', '显示密码', '隐藏密码', '确认邮箱', '邮箱已确认。', '此登录方式暂不可用。请使用邮箱。', '请选择更强的密码。', '该邮箱已注册，请尝试登录。', '登录已取消。'],
  ja: ['またはメールで続ける', 'パスワードを表示', 'パスワードを非表示', 'メールを確認', 'メールを確認しました。', 'このプロバイダーは利用できません。メールをご利用ください。', 'より強力なパスワードを選択してください。', 'このメールは登録済みです。ログインしてください。', 'ログインがキャンセルされました。']
} satisfies Record<Language, string[]>;

function authError(error: unknown): AuthStatus {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : error;
  switch (code) {
    case 'invalid_credentials': return 'invalidCredentials';
    case 'email_not_confirmed': return 'emailNotConfirmed';
    case 'otp_expired':
    case 'bad_code_verifier':
    case 'bad_oauth_state':
    case 'pkce_code_verifier_not_found':
    case 'flow_state_expired':
    case 'flow_state_not_found': return 'confirmationLinkInvalid';
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit': return 'emailRateLimited';
    case 'email_address_not_authorized': return 'emailDeliveryFailed';
    case 'unexpected_failure': return 'authFailed';
    case 'provider_disabled':
    case 'oauth_provider_not_supported': return 'providerUnavailable';
    case 'access_denied': return 'cancelled';
    case 'weak_password': return 'weakPassword';
    case 'email_exists':
    case 'user_already_exists': return 'existingAccount';
    default: return 'authFailed';
  }
}

function readCallback() {
  const query = new URLSearchParams(location.search);
  const fragment = new URLSearchParams(location.hash.slice(1));
  const flow = query.get('auth');
  const recovering = flow === 'recovery' || query.get('type') === 'recovery' || fragment.get('type') === 'recovery';
  const code = query.get('code');
  const legacySession = flow !== 'callback' && fragment.has('access_token');
  const token = query.get('type') === 'email' || query.get('type') === 'recovery' ? query.get('token_hash') ?? '' : '';
  const errorName = query.get('error') ?? fragment.get('error');
  const errorCode = query.get('error_code') ?? fragment.get('error_code');
  const failure = errorName || errorCode ? authError(errorName === 'access_denied' ? errorName : errorCode ?? errorName) : '';
  const error = flow === 'callback' && (failure === 'confirmationLinkInvalid' || !code && !failure) ? 'authFailed' : failure;
  return { token, error, code, flowId: query.get('sb_flow_id') ?? undefined, hasSession: Boolean(code || legacySession), emailFlow: flow === 'email', recovering,
    marked: flow === 'email' || flow === 'callback' || recovering };
}

let callback = readCallback();
export const hasAccountCallback = () => Boolean(callback.marked || callback.hasSession || callback.token || callback.error);

let callbackSession: Promise<void> | undefined;

function clearCallback() {
  history.replaceState(history.state, '', location.pathname + '#sign-in/');
  callback = readCallback();
}

export function Account({ language, signUp, user, onHome, onSwitch, onSignOut }: {
  language: Language;
  signUp: boolean;
  user: User | null;
  onHome: () => void;
  onSwitch: () => void;
  onSignOut: () => void;
}) {
  const t = messages[language];
  const text = interfaceText[language];
  const [orEmail, show, hide, confirmEmail, confirmed, providerUnavailable, weakPassword, existingAccount, cancelled] = labels[language];
  const [resetLabel, sendReset, resetSent, newPassword, passwordUpdated, codeLabel, verifyCodeLabel, authConnection] = accountText[language];
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [{ token, error: callbackError, code: callbackCode, flowId, hasSession: hasSessionCallback, emailFlow, recovering }] = useState(() => callback);
  const [sendRecovery, setSendRecovery] = useState(recovering && !token && !hasSessionCallback);
  const [changePassword, setChangePassword] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(hasSessionCallback && !callbackError && !!supabase);
  const [checkingCallback, setCheckingCallback] = useState(busy);
  const [availability, setAvailability] = useState<AuthProviderAvailability>();
  const [status, setStatus] = useState<AuthStatus>(callbackError);
  const [confirmToken, setConfirmToken] = useState(token);
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(
    callbackError === 'confirmationLinkInvalid' && (emailFlow || !hasSessionCallback)
  );
  const heading = signUp ? t.signUp : t.signIn;
  const statusMessage = status ? { ...text, confirmed, providerUnavailable, weakPassword, existingAccount, cancelled,
    authConnection, resetSent, passwordUpdated }[status] : '';
  const visibleProviders = providers.filter(provider => provider.id === 'custom:yahoo'
    ? availability?.yahoo === true : availability?.[provider.id] !== false);

  useEffect(() => {
    if (callbackError || hasSessionCallback && !supabase) clearCallback();
    if (!supabase || !hasSessionCallback || callbackError) return;
    const auth = supabase.auth;
    let active = true;
    callbackSession ??= (async () => {
      if (callbackCode) {
        const { data, error } = await auth.exchangeCodeForSession(callbackCode, { flowId });
        if (error) throw error;
        if (!data.session) throw new Error('Missing session');
      } else {
        const { error } = await auth.initialize();
        if (error) throw error;
        const { data } = await auth.getSession();
        if (!data.session) throw new Error('Missing session');
      }
    })();
    void callbackSession.then(() => {
      if (!active) return;
      clearCallback();
      if (recovering) setChangePassword(true);
      else onHome();
    }, error => {
      if (!active) return;
      clearCallback();
      const next = authError(error);
      setStatus(!emailFlow && next === 'confirmationLinkInvalid' ? 'authFailed' : next);
      setAwaitingConfirmation(next === 'confirmationLinkInvalid' && emailFlow);
      if (recovering) setSendRecovery(true);
    }).finally(() => {
      if (!active) return;
      setBusy(false);
      setCheckingCallback(false);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!supabase || user || checkingCallback) return;
    let active = true;
    void getAuthProviders().then(settings => {
      if (active) setAvailability(settings);
    }, () => {});
    return () => { active = false; };
  }, [user?.id, checkingCallback]);

  useEffect(() => {
    function restore(event: PageTransitionEvent) {
      if (event.persisted) setBusy(false);
    }
    window.addEventListener('pageshow', restore);
    return () => window.removeEventListener('pageshow', restore);
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || busy) return;
    const address = email.trim();
    setBusy(true);
    setStatus('');
    try {
      if (signUp) {
        const { data, error } = await supabase.auth.signUp({
          email: address, password, options: { emailRedirectTo: authRedirect('email') }
        });
        if (error) throw error;
        if (data.session) onHome();
        else {
          setAwaitingConfirmation(true);
          setStatus('verifyEmail');
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: address, password });
        if (error) throw error;
        onHome();
      }
      setPassword('');
    } catch (error) {
      const next = authError(error);
      if (next === 'emailNotConfirmed') setAwaitingConfirmation(true);
      setStatus(next);
    } finally {
      setBusy(false);
    }
  }

  async function resend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || busy) return;
    setBusy(true);
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup', email: email.trim(), options: { emailRedirectTo: authRedirect('email') }
      });
      if (error) throw error;
      setStatus('verifyEmail');
    } catch (error) {
      setStatus(authError(error));
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    if (!supabase || busy || !confirmToken) return;
    setBusy(true);
    try {
      const { error } = await supabase.auth.verifyOtp({ type: recovering ? 'recovery' : 'email', token_hash: confirmToken });
      if (error) throw error;
      setStatus(recovering ? '' : 'confirmed');
      if (recovering) setChangePassword(true);
      clearCallback();
      setConfirmToken('');
    } catch (error) {
      const next = authError(error);
      setStatus(next);
      if (next === 'confirmationLinkInvalid') {
        clearCallback();
        setConfirmToken('');
        if (recovering) setSendRecovery(true);
        else setAwaitingConfirmation(true);
      }
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || busy || !event.currentTarget.reportValidity()) return;
    setBusy(true);
    try {
      const { error } = await supabase.auth.verifyOtp({ type: 'email', email: email.trim(), token: code.trim() });
      if (error) throw error;
      setStatus('confirmed');
      setAwaitingConfirmation(false);
      setCode('');
    } catch (error) {
      setStatus(authError(error));
    } finally {
      setBusy(false);
    }
  }

  async function recovery(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || busy) return;
    setBusy(true);
    try {
      if (changePassword) {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        setPassword('');
        setChangePassword(false);
        setStatus('passwordUpdated');
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: authRedirect('recovery') });
        if (error) throw error;
        setStatus('resetSent');
      }
    } catch (error) {
      setStatus(authError(error));
    } finally {
      setBusy(false);
    }
  }

  async function social(provider: SocialProvider) {
    if (!supabase || busy) return;
    setStatus('');
    setBusy(true);
    try {
      const providerKey = provider.id === 'custom:yahoo' ? 'yahoo' : provider.id;
      let enabled = availability?.[providerKey];
      if (enabled == null) {
        const settings = await getAuthProviders();
        setAvailability(settings);
        enabled = settings[providerKey];
      }
      if (enabled !== true) {
        setStatus(enabled === false ? 'providerUnavailable' : 'authConnection');
        setBusy(false);
        return;
      }
      const { error } = await supabase.auth.signInWithOAuth({
        provider: provider.id,
        options: {
          redirectTo: authRedirect('callback'),
          scopes: 'scopes' in provider ? provider.scopes : undefined,
          queryParams: provider.id === 'azure' ? { prompt: 'select_account' } : undefined
        }
      });
      if (error) throw error;
    } catch (error) {
      const next = authError(error);
      setStatus(next === 'authFailed' ? 'authConnection' : next);
      setBusy(false);
    }
  }

  return <section className="account-page" aria-labelledby="account-heading">
    <div className="auth-panel">
      <div className="auth-mark"><ShieldCheck size={22} /></div>
      <h1 id="account-heading">{changePassword ? newPassword : sendRecovery || recovering && confirmToken ? resetLabel
        : confirmToken || awaitingConfirmation ? confirmEmail : heading}</h1>
      {checkingCallback ? <p role="status" className="account-notice">{text.busy}</p>
        : confirmToken ? <>
          {!!statusMessage && <p role="status" className="account-notice">{statusMessage}</p>}
          <button className="primary auth-submit" disabled={!supabase || busy} onClick={verify}><Mail size={17} />{busy ? text.busy : recovering ? resetLabel : confirmEmail}</button>
        </> : sendRecovery || changePassword ? <>
          <form className="account-fields" onSubmit={recovery}>
            {changePassword ? <label className="settings-field">{newPassword}<input className="field" type="password" autoComplete="new-password"
              value={password} minLength={6} required onChange={event => setPassword(event.target.value)} /></label>
              : <label className="settings-field">{t.email}<input className="field" type="email" autoComplete="email"
                value={email} required onChange={event => setEmail(event.target.value)} /></label>}
            {!!statusMessage && <p role="status" className="account-notice">{statusMessage}</p>}
            <button className="primary auth-submit" disabled={!supabase || busy}>{busy ? text.busy : changePassword ? t.saveChanges : sendReset}</button>
          </form>
          {!changePassword && <button type="button" className="auth-switch" disabled={busy} onClick={() => {
            setSendRecovery(false);
            setStatus('');
            clearCallback();
          }}>{t.signIn}<ArrowRight size={15} /></button>}
        </> : user ? <>
          {!!statusMessage && <p role="status" className={'account-notice ' + (status === 'confirmed' ? 'success' : '')}>
            {status === 'confirmed' && <Check size={16} />}{statusMessage}
          </p>}
          <p className="account-address">{user.email}</p>
          <button className="primary auth-submit" onClick={onHome}>{text.start}<ArrowRight size={16} /></button>
          <button className="auth-switch" onClick={onSignOut}>{text.signOut}</button>
        </> : awaitingConfirmation ? <>
          {!!statusMessage && <p role="status" className={'account-notice ' + (status === 'verifyEmail' ? 'success' : '')}>{statusMessage}</p>}
          <form className="account-fields" onSubmit={resend}>
            <label className="settings-field">
              {t.email}<input className="field" type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} />
            </label>
            <button type="submit" className="primary auth-submit" disabled={!supabase || busy}>{busy ? text.busy : text.resendConfirmation}</button>
          </form>
          {!!email && <form className="account-fields" onSubmit={verifyCode}>
            <label className="settings-field">{codeLabel}<input className="field" inputMode="numeric" autoComplete="one-time-code"
              pattern="[0-9]{6,10}" value={code} required onChange={event => setCode(event.target.value)} /></label>
            <button type="submit" className="lightbtn" disabled={!supabase || busy}>{verifyCodeLabel}</button>
          </form>}
          <button type="button" className="auth-switch" disabled={busy} onClick={() => {
            setAwaitingConfirmation(false);
            setStatus('');
            setPassword('');
            setVisible(false);
            if (signUp) onSwitch();
          }}>{t.signIn}<ArrowRight size={15} /></button>
        </> : <>
          <p className="auth-benefit">{sharingText[language][12]}</p>
          {!!visibleProviders.length && <>
            <div className="social-options">
              {visibleProviders.map(provider => <button type="button" key={provider.id} disabled={!supabase || busy} onClick={() => social(provider)}>
                <span aria-hidden="true" className={'provider-mark ' + (provider.id === 'azure' ? 'microsoft' : provider.id === 'google' ? 'google' : 'yahoo')}>{provider.mark}</span>{provider.name}
              </button>)}
            </div>
            <div className="auth-divider">{orEmail}</div>
          </>}
          <form className="account-fields" onSubmit={submit}>
            <label className="settings-field">
              {t.email}<input id="account-email" className="field" type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} />
            </label>
            <div className="settings-field">
              <label htmlFor="account-password">{t.password}</label><span className="password-field"><input id="account-password" className="field" type={visible ? 'text' : 'password'}
                autoComplete={signUp ? 'new-password' : 'current-password'} minLength={signUp ? 6 : undefined} required value={password} onChange={event => setPassword(event.target.value)} />
                <button type="button" className="iconbutton" aria-label={visible ? hide : show} onClick={() => setVisible(value => !value)}>{visible ? <EyeOff size={17} /> : <Eye size={17} />}</button></span>
            </div>
            {(!supabase || statusMessage) && <p role="status" className={'account-notice ' + (status === 'verifyEmail' ? 'success' : '')}>{supabase ? statusMessage : text.configMissing}</p>}
            <button type="submit" className="primary auth-submit" disabled={!supabase || busy}>{busy ? text.busy : heading}</button>
          </form>
          {!signUp && <button type="button" className="auth-switch" disabled={busy || !supabase} onClick={() => {
            setStatus('');
            setPassword('');
            setSendRecovery(true);
          }}>{resetLabel}</button>}
          <button className="auth-switch auth-mode" disabled={busy} onClick={() => {
            setStatus('');
            setVisible(false);
            setPassword('');
            onSwitch();
          }}>{signUp ? t.signIn : t.signUp}<ArrowRight size={15} /></button>
        </>}
    </div>
  </section>;
}
