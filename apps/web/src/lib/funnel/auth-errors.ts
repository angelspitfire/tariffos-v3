const AUTH_ERROR_PATTERNS: ReadonlyArray<{ pattern: RegExp; message: string }> = [
  {
    pattern: /invalid login credentials|invalid_credentials/i,
    message: 'Correo o contraseña incorrectos. Verifica tus datos o recupera tu contraseña.',
  },
  {
    pattern: /email not confirmed/i,
    message:
      'Tu correo aún no ha sido confirmado. Revisa tu bandeja de entrada o solicita un nuevo enlace.',
  },
  {
    pattern: /user already registered|already been registered|email_exists/i,
    message: 'Este correo ya está registrado. Inicia sesión o recupera tu contraseña.',
  },
  {
    pattern: /too many requests|rate limit|over_email_send_rate_limit/i,
    message: 'Demasiados intentos en poco tiempo. Espera unos minutos antes de volver a intentar.',
  },
  {
    pattern: /new password should be different/i,
    message: 'La nueva contraseña debe ser diferente a tu contraseña anterior.',
  },
  {
    pattern: /weak password|password should be/i,
    message: 'La contraseña no cumple con los requisitos mínimos de seguridad.',
  },
  {
    pattern: /auth session missing|session_not_found|expired/i,
    message: 'Tu enlace o sesión de recuperación expiró. Solicita un nuevo enlace.',
  },
];

export function isEmailNotConfirmedError(message: string): boolean {
  return /email not confirmed/i.test(message);
}

export function translateSupabaseAuthError(message: string): string {
  for (const entry of AUTH_ERROR_PATTERNS) {
    if (entry.pattern.test(message)) {
      return entry.message;
    }
  }
  return 'No pudimos completar la autenticación. Intenta nuevamente.';
}
