import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import {
  describeErrorMessage,
  describePasswordProviderError,
  shouldShowProfileSaveError,
  validatePasswordDraft,
} from '../profile-security'

const validDraft = {
  currentPassword: 'atual-123',
  newPassword: 'nova-456',
  confirmPassword: 'nova-456',
}

describe('validatePasswordDraft', () => {
  it('aceita somente quando os três campos são coerentes', () => {
    expect(validatePasswordDraft(validDraft)).toEqual({ ok: true })
  })

  it('exige a senha atual', () => {
    const result = validatePasswordDraft({ ...validDraft, currentPassword: '   ' })
    expect(result.ok).toBe(false)
    expect(result.ok === false && result.message).toContain('senha atual')
  })

  it('exige a nova senha', () => {
    const result = validatePasswordDraft({ ...validDraft, newPassword: '' })
    expect(result.ok).toBe(false)
    expect(result.ok === false && result.message).toContain('nova senha')
  })

  it('rejeita repetir a senha atual como nova senha', () => {
    const result = validatePasswordDraft({
      currentPassword: 'atual-123',
      newPassword: 'atual-123',
      confirmPassword: 'atual-123',
    })
    expect(result.ok).toBe(false)
    expect(result.ok === false && result.message).toContain('diferente')
  })

  it('rejeita confirmação divergente', () => {
    const result = validatePasswordDraft({ ...validDraft, confirmPassword: 'outra-789' })
    expect(result.ok).toBe(false)
    expect(result.ok === false && result.message).toContain('não coincidem')
  })

  it('não impõe política própria de tamanho', () => {
    // A política de senha pertence ao provedor de autenticação.
    expect(
      validatePasswordDraft({
        currentPassword: 'a',
        newPassword: 'ab',
        confirmPassword: 'ab',
      })
    ).toEqual({ ok: true })
  })
})

describe('describePasswordProviderError', () => {
  it('prefere a mensagem longa do provedor', () => {
    expect(
      describePasswordProviderError({
        errors: [
          { message: 'curta', longMessage: 'Senha atual incorreta. Tente novamente.' },
        ],
      })
    ).toBe('Senha atual incorreta. Tente novamente.')
  })

  it('usa a mensagem curta quando não há longMessage', () => {
    expect(describePasswordProviderError({ errors: [{ message: 'Senha fraca' }] })).toBe(
      'Senha fraca'
    )
  })

  it('usa error.message quando não há lista de erros', () => {
    expect(describePasswordProviderError(new Error('Sessão expirada'))).toBe('Sessão expirada')
  })

  it('nunca inventa sucesso para erro desconhecido', () => {
    expect(describePasswordProviderError(undefined)).toContain('não confirmou')
    expect(describePasswordProviderError({})).toContain('não confirmou')
    expect(describePasswordProviderError({ errors: [] })).toContain('não confirmou')
  })
})

describe('describeErrorMessage', () => {
  it('usa a mensagem real quando existir', () => {
    expect(describeErrorMessage(new Error('Falha de rede'), 'fallback')).toBe('Falha de rede')
  })

  it('usa o fallback para valores sem mensagem', () => {
    expect(describeErrorMessage(null, 'fallback')).toBe('fallback')
    expect(describeErrorMessage({}, 'fallback')).toBe('fallback')
    expect(describeErrorMessage({ message: '   ' }, 'fallback')).toBe('fallback')
  })
})

describe('shouldShowProfileSaveError', () => {
  it('não duplica o aviso de sincronização parcial do UserContext', () => {
    expect(
      shouldShowProfileSaveError(new Error('Falha ao sincronizar com o banco interno.'))
    ).toBe(false)
  })

  it('mostra erro para falhas que o UserContext não avisou', () => {
    expect(shouldShowProfileSaveError(new Error('Sem conexão com o servidor'))).toBe(true)
    expect(shouldShowProfileSaveError(undefined)).toBe(true)
  })
})

describe('ProfileSettings guard', () => {
  const source = readFileSync(
    new URL('../ProfileSettings.tsx', import.meta.url),
    'utf8'
  )

  it('não expõe formulário de troca de senha na tela de perfil', () => {
    expect(source).not.toContain('updatePassword(')
    expect(source).not.toContain('Senha gerenciada pelo provedor')
  })

  it('não simula sucesso de troca de senha com temporizador', () => {
    expect(source).not.toContain('setTimeout(')
    expect(source).not.toContain('Senha alterada com sucesso')
  })

  it('não envia e-mail em updateProfile, pois o provedor exige verificação', () => {
    const profileSaveBlock = source.slice(
      source.indexOf('const handleSaveProfile'),
      source.indexOf('const handleSavePreferences')
    )
    expect(profileSaveBlock).not.toContain('email,')
  })
})

