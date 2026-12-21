export interface PasswordDraft {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}

export type PasswordValidation =
  | { ok: true }
  | { ok: false; message: string }

/**
 * Local checks only cover what the form can know on its own.
 * Password policy (length, strength, reuse) belongs to the auth provider and
 * must be reported from its response instead of being faked here.
 */
export function validatePasswordDraft(draft: PasswordDraft): PasswordValidation {
  if (!draft.currentPassword.trim()) {
    return { ok: false, message: 'Informe a senha atual.' }
  }
  if (!draft.newPassword) {
    return { ok: false, message: 'Informe a nova senha.' }
  }
  if (draft.newPassword === draft.currentPassword) {
    return { ok: false, message: 'A nova senha deve ser diferente da senha atual.' }
  }
  if (draft.newPassword !== draft.confirmPassword) {
    return { ok: false, message: 'As senhas não coincidem.' }
  }
  return { ok: true }
}

const PROVIDER_FALLBACK =
  'O provedor de autenticação não confirmou a alteração. Tente novamente.'

interface ClerkLikeError {
  message?: string
  errors?: Array<{ longMessage?: string; message?: string } | null | undefined>
}

/** Extracts a message without trusting the thrown value's shape. */
export function describeErrorMessage(error: unknown, fallback: string): string {
  if (!error || typeof error !== 'object') return fallback
  const message = (error as { message?: unknown }).message
  return typeof message === 'string' && message.trim() ? message : fallback
}

/** Surfaces the provider's own message instead of inventing a success/failure. */
export function describePasswordProviderError(error: unknown): string {
  if (!error || typeof error !== 'object') return PROVIDER_FALLBACK

  const candidate = error as ClerkLikeError
  const providerError = candidate.errors?.find(
    (item) => item && (item.longMessage || item.message)
  )
  if (providerError) {
    return providerError.longMessage || providerError.message || PROVIDER_FALLBACK
  }
  return describeErrorMessage(error, PROVIDER_FALLBACK)
}

const PARTIAL_SYNC_PREFIX = 'Falha ao sincronizar'

/**
 * `updateProfile` already emits a warning toast for partial sync failures
 * (e.g. saved in Clerk but not in the internal database). In that case the
 * caller must not add a generic "error" toast that contradicts the warning.
 */
export function shouldShowProfileSaveError(error: unknown): boolean {
  const message =
    error && typeof error === 'object' && 'message' in error
      ? String((error as { message?: unknown }).message || '')
      : ''
  return !message.startsWith(PARTIAL_SYNC_PREFIX)
}
