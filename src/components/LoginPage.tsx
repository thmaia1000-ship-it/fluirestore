import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Lock,
  Mail,
  User,
} from 'lucide-react';
import React, { useState } from 'react';
import defaultFluireLogo from '../assets/fluire-logo.png';
import { ApiError, saveAuthToken, type DatabaseBackend } from '../lib/apiClient';
import {
  authenticateUser,
  buildPasswordRecoveryMailto,
  createResetRequest,
  createSessionFromUser,
  loginWithServer,
  PASSWORD_RECOVERY_EMAIL,
  saveAuthSession,
  submitResetRequestOnServer,
  type AuthSession,
  type PasswordResetRequest,
  type RecoveryMailData,
  type UserAccount,
} from '../lib/auth';

export interface LoginPageProps {
  users: readonly UserAccount[];
  onLoginSuccess: (session: AuthSession, backend: DatabaseBackend) => void;
  onCreateResetRequest: (request: PasswordResetRequest) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({
  users,
  onLoginSuccess,
  onCreateResetRequest,
}) => {
  const [mode, setMode] = useState<'login' | 'forgot' | 'sent'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Forgot password state
  const [recUsername, setRecUsername] = useState('');
  const [recContact, setRecContact] = useState('');
  const [recNote, setRecNote] = useState('');
  const [recError, setRecError] = useState<string | null>(null);
  const [mailData, setMailData] = useState<RecoveryMailData | null>(null);
  const [copied, setCopied] = useState(false);

  const handleSubmitLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError('Informe o usuário e a senha.');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      const response = await loginWithServer(username, password);
      saveAuthToken(response.token);
      saveAuthSession(response.session);
      onLoginSuccess(response.session, response.backend);
    } catch (err) {
      // Never fallback on explicit server auth rejection (401/403/400)
      if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
        setError(err.message);
        return;
      }
      // Graceful offline fallback only if backend is unreachable
      const localResult = authenticateUser(username, password, users);
      if (!localResult.ok || !localResult.user) {
        setError(
          localResult.error ??
            'Usuário ou senha inválidos. Verifique os dados e tente novamente.',
        );
        return;
      }
      const session = createSessionFromUser(localResult.user);
      saveAuthToken(null);
      saveAuthSession(session);
      onLoginSuccess(session, 'local');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenForgot = () => {
    setRecUsername(username.trim());
    setRecError(null);
    setCopied(false);
    setMode('forgot');
  };

  const handleSubmitRecovery = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!recUsername.trim()) {
      setRecError('Informe o usuário que precisa recuperar a senha.');
      return;
    }

    setRecError(null);
    setIsSubmitting(true);
    try {
      let savedRequest: PasswordResetRequest;
      try {
        const res = await submitResetRequestOnServer({
          username: recUsername,
          contact: recContact,
          note: recNote,
        });
        savedRequest = res.request;
      } catch {
        savedRequest = createResetRequest({
          username: recUsername,
          contact: recContact,
          note: recNote,
        });
      }
      onCreateResetRequest(savedRequest);

      const generated = buildPasswordRecoveryMailto({
        username: savedRequest.username,
        contact: savedRequest.contact,
        note: savedRequest.note,
        requestedAt: savedRequest.createdAt,
      });
      setMailData(generated);
      setCopied(false);
      setMode('sent');

      try {
        window.location.href = generated.mailtoUrl;
      } catch {
        // Fallback buttons are shown in the confirmation view
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyDetails = async () => {
    if (!mailData) return;
    const text = `Para: ${mailData.to}\nAssunto: ${mailData.subject}\n\n${mailData.body}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#faf7f4] px-4 py-10 text-[#3a2e2b]">
      <div className="w-full max-w-md rounded-3xl border border-[#ebe0d7] bg-white p-7 shadow-[0_18px_50px_rgba(74,52,46,0.08)] sm:p-8">
        <div className="flex flex-col items-center text-center">
          <img
            src={defaultFluireLogo}
            alt="Logo Fluire"
            className="h-24 w-24 object-contain"
          />
          <h1 className="font-display mt-3 text-3xl font-bold tracking-tight text-[#3a2e2b]">
            FluireStore | Moldes para Foto-Ímã
          </h1>
          <p className="mt-1 text-xs text-[#7c6660]">
            {mode === 'login'
              ? 'Área de produção · Faça login para continuar'
              : 'Recuperação de senha · Envio para suporte'}
          </p>
        </div>

        {mode === 'login' && (
          <form
            onSubmit={(e) => void handleSubmitLogin(e)}
            className="mt-7 space-y-4"
            noValidate
          >
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-2xl border border-[#ebd0c7] bg-[#fdf3f0] px-3.5 py-2.5 text-xs font-medium text-[#94473e]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="login-username"
                className="mb-1.5 block text-xs font-semibold text-[#523f3a]"
              >
                Usuário
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#a08881]" />
                <input
                  id="login-username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Digite seu usuário"
                  className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] py-2.5 pl-10 pr-3.5 text-sm text-[#3a2e2b] placeholder-[#b5a19a] outline-none transition focus:border-[#b86b77] focus:bg-white focus:ring-2 focus:ring-[#b86b77]/15"
                  required
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold text-[#523f3a]"
                >
                  Senha
                </label>
                <button
                  type="button"
                  onClick={handleOpenForgot}
                  className="text-[11px] font-semibold text-[#b86b77] underline-offset-2 transition hover:underline"
                >
                  Esqueci a senha
                </button>
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#a08881]" />
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Digite sua senha"
                  className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] py-2.5 pl-10 pr-10 text-sm text-[#3a2e2b] placeholder-[#b5a19a] outline-none transition focus:border-[#b86b77] focus:bg-white focus:ring-2 focus:ring-[#b86b77]/15"
                  required
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[#8f756d] transition hover:bg-[#f2e8e2] hover:text-[#5a4540]"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="mt-2 inline-flex w-full items-center justify-center rounded-xl bg-[#b86b77] px-4 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-[#a35a66] focus:outline-none focus:ring-2 focus:ring-[#b86b77]/40 disabled:opacity-60"
            >
              {isSubmitting ? 'Entrando...' : 'Entrar'}
            </button>
          </form>
        )}

        {mode === 'forgot' && (
          <form
            onSubmit={(e) => void handleSubmitRecovery(e)}
            className="mt-7 space-y-4"
            noValidate
          >
            <div className="rounded-2xl border border-[#efe4dc] bg-[#fcf8f5] p-3 text-xs leading-relaxed text-[#6c554f]">
              Preencha os dados abaixo. A solicitação será registrada e preparada para
              envio ao e-mail{' '}
              <span className="font-semibold text-[#3a2e2b]">
                {PASSWORD_RECOVERY_EMAIL}
              </span>
              .
            </div>

            {recError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-2xl border border-[#ebd0c7] bg-[#fdf3f0] px-3.5 py-2.5 text-xs font-medium text-[#94473e]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{recError}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="rec-username"
                className="mb-1.5 block text-xs font-semibold text-[#523f3a]"
              >
                Usuário cadastrado
              </label>
              <input
                id="rec-username"
                type="text"
                value={recUsername}
                onChange={(e) => {
                  setRecUsername(e.target.value);
                  if (recError) setRecError(null);
                }}
                placeholder="Ex.: fluire"
                className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3.5 py-2.5 text-sm text-[#3a2e2b] placeholder-[#b5a19a] outline-none transition focus:border-[#b86b77] focus:bg-white focus:ring-2 focus:ring-[#b86b77]/15"
                required
              />
            </div>

            <div>
              <label
                htmlFor="rec-contact"
                className="mb-1.5 block text-xs font-semibold text-[#523f3a]"
              >
                Nome ou e-mail para retorno (opcional)
              </label>
              <input
                id="rec-contact"
                type="text"
                value={recContact}
                onChange={(e) => setRecContact(e.target.value)}
                placeholder="Seu e-mail ou WhatsApp"
                className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3.5 py-2.5 text-sm text-[#3a2e2b] placeholder-[#b5a19a] outline-none transition focus:border-[#b86b77] focus:bg-white focus:ring-2 focus:ring-[#b86b77]/15"
              />
            </div>

            <div>
              <label
                htmlFor="rec-note"
                className="mb-1.5 block text-xs font-semibold text-[#523f3a]"
              >
                Observação (opcional)
              </label>
              <textarea
                id="rec-note"
                rows={2}
                value={recNote}
                onChange={(e) => setRecNote(e.target.value)}
                placeholder="Alguma informação adicional"
                className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3.5 py-2 text-sm text-[#3a2e2b] placeholder-[#b5a19a] outline-none transition focus:border-[#b86b77] focus:bg-white focus:ring-2 focus:ring-[#b86b77]/15"
              />
            </div>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#b86b77] px-4 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-[#a35a66]"
            >
              <Mail className="h-4 w-4" />
              Enviar solicitação
            </button>

            <button
              type="button"
              onClick={() => setMode('login')}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-4 py-2.5 text-xs font-semibold text-[#5a4540] transition hover:bg-[#f4ece6]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Voltar para o login
            </button>
          </form>
        )}

        {mode === 'sent' && mailData && (
          <div className="mt-7 space-y-4">
            <div className="rounded-2xl border border-[#d2e2d8] bg-[#f2f8f4] p-4 text-xs leading-relaxed text-[#3d644f]">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-semibold">Solicitação preparada com sucesso!</p>
                  <p className="mt-1">
                    Seu aplicativo de e-mail foi acionado para enviar o pedido para{' '}
                    <strong>{PASSWORD_RECOVERY_EMAIL}</strong>. Ela também ficou
                    registrada no Painel Administrativo.
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <a
                href={mailData.mailtoUrl}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#7e9a8b] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#6d8879]"
              >
                <Mail className="h-4 w-4" />
                Abrir aplicativo de e-mail novamente
              </a>

              <button
                type="button"
                onClick={() => void handleCopyDetails()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-4 py-2.5 text-xs font-semibold text-[#5a4540] transition hover:bg-[#f4ece6]"
              >
                <Copy className="h-3.5 w-3.5" />
                {copied ? 'Dados copiados!' : 'Copiar dados da solicitação'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#e4d7ce] bg-white px-4 py-2.5 text-xs font-semibold text-[#5a4540] transition hover:bg-[#f4ece6]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Voltar para o login
              </button>
            </div>
          </div>
        )}

        <p className="mt-6 border-t border-[#f2e9e2] pt-4 text-center text-[11px] text-[#8f756d]">
          Papelaria personalizada · Processamento 100% local no navegador
        </p>
      </div>
    </div>
  );
};
