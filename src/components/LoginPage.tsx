import { AlertCircle, Eye, EyeOff, Lock, Sparkles, User } from 'lucide-react';
import React, { useState } from 'react';
import { saveAuthSession, validateCredentials } from '../lib/auth';

export interface LoginPageProps {
  onLoginSuccess: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!validateCredentials(username, password)) {
      setError('Usuário ou senha inválidos. Verifique os dados e tente novamente.');
      return;
    }

    setError(null);
    saveAuthSession();
    onLoginSuccess();
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#faf7f4] px-4 py-10 text-[#3a2e2b]">
      <div className="w-full max-w-md rounded-3xl border border-[#ebe0d7] bg-white p-7 shadow-[0_18px_50px_rgba(74,52,46,0.08)] sm:p-8">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#eed8d4] bg-[#fbf0ee] text-[#b86b77] shadow-2xs">
            <Sparkles className="h-6 w-6" />
          </div>
          <h1 className="font-display mt-4 text-3xl font-bold tracking-tight text-[#3a2e2b]">
            FluireStore | Moldes para Foto-Ímã
          </h1>
          <p className="mt-1 text-xs text-[#7c6660]">
            Área de produção · Faça login para continuar
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-7 space-y-4" noValidate>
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
            <label
              htmlFor="login-password"
              className="mb-1.5 block text-xs font-semibold text-[#523f3a]"
            >
              Senha
            </label>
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
            className="mt-2 inline-flex w-full items-center justify-center rounded-xl bg-[#b86b77] px-4 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-[#a35a66] focus:outline-none focus:ring-2 focus:ring-[#b86b77]/40"
          >
            Entrar
          </button>
        </form>

        <p className="mt-6 border-t border-[#f2e9e2] pt-4 text-center text-[11px] text-[#8f756d]">
          Papelaria personalizada · Processamento 100% local no navegador
        </p>
      </div>
    </div>
  );
};
