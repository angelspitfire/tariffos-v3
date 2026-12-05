'use client';

import { useState, type FormEvent } from 'react';
import { ArrowRight, Eye, EyeOff, Lock } from 'lucide-react';
import { MIN_PASSWORD_LENGTH } from '@/lib/funnel/password-policy';
import { FunnelButton } from '../atoms/FunnelButton';
import { FunnelInput } from '../atoms/FunnelField';
import { PasswordPolicyChecklist } from './PasswordPolicyChecklist';

export interface ResetPasswordFormProps {
  password: string;
  confirmPassword: string;
  isLoading: boolean;
  error: string | null;
  onPasswordChange: (value: string) => void;
  onConfirmPasswordChange: (value: string) => void;
  onSubmit: (event: FormEvent) => void;
  onBackToSignIn: () => void;
}

export function ResetPasswordForm({
  password,
  confirmPassword,
  isLoading,
  error,
  onPasswordChange,
  onConfirmPasswordChange,
  onSubmit,
  onBackToSignIn,
}: ResetPasswordFormProps) {
  const [showPassword, setShowPassword] = useState(false);
  const inputType = showPassword ? 'text' : 'password';
  const hasConfirmError = Boolean(error) && password !== confirmPassword;

  const visibilityToggle = (
    <button
      type="button"
      onClick={() => setShowPassword((prev) => !prev)}
      aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
      className="cursor-pointer rounded-md p-1 text-ink-subtle transition-colors hover:text-ink-primary"
    >
      {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
    </button>
  );

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-3.5">
      <FunnelInput
        label="Nueva contraseña"
        type={inputType}
        placeholder={`Mínimo ${MIN_PASSWORD_LENGTH} caracteres, mayúscula, número y símbolo`}
        autoComplete="new-password"
        leftIcon={<Lock className="h-4 w-4" />}
        rightSlot={visibilityToggle}
        value={password}
        onChange={(e) => onPasswordChange(e.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? 'reset-form-error' : undefined}
        required
      />

      <FunnelInput
        label="Confirmar contraseña"
        type={inputType}
        placeholder="Repite tu nueva contraseña"
        autoComplete="new-password"
        leftIcon={<Lock className="h-4 w-4" />}
        value={confirmPassword}
        onChange={(e) => onConfirmPasswordChange(e.target.value)}
        aria-invalid={hasConfirmError}
        aria-describedby={hasConfirmError ? 'reset-form-error' : undefined}
        required
      />

      <PasswordPolicyChecklist password={password} confirmPassword={confirmPassword} />

      {error ? (
        <p id="reset-form-error" role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
          {error}
        </p>
      ) : null}

      <FunnelButton
        type="submit"
        variant="primary"
        size="lg"
        className="w-full"
        isLoading={isLoading}
        rightIcon={<ArrowRight className="h-4 w-4" />}
      >
        Guardar nueva contraseña
      </FunnelButton>

      <div className="text-center">
        <button
          type="button"
          onClick={onBackToSignIn}
          className="cursor-pointer text-[11px] font-medium text-ink-secondary hover:text-ink-primary hover:underline"
        >
          Volver al inicio de sesión
        </button>
      </div>
    </form>
  );
}
