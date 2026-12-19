import { describe, expect, test } from 'bun:test';
import {
  authenticateUser,
  buildPasswordRecoveryMailto,
  createDefaultAdminAccount,
  createUserAccount,
  DEFAULT_ADMIN_PASSWORD,
  DEFAULT_ADMIN_USERNAME,
  deleteUserAccount,
  PASSWORD_RECOVERY_EMAIL,
  updateUserAccount,
  validateCredentials,
} from '../auth';

describe('Autenticação e Painel Administrativo FluireStore', () => {
  test('aceita credenciais padrão atualizadas (fluire / 240424) e rejeita senha antiga', () => {
    expect(DEFAULT_ADMIN_USERNAME).toBe('fluire');
    expect(DEFAULT_ADMIN_PASSWORD).toBe('240424');

    expect(validateCredentials('fluire', '240424')).toBe(true);
    expect(validateCredentials('  FLUIRE  ', '240424')).toBe(true);
    expect(validateCredentials('Fluire', '240424')).toBe(true);

    // Senha antiga deve ser rejeitada
    expect(validateCredentials('fluire', '2404')).toBe(false);
    expect(validateCredentials('admin', '240424')).toBe(false);
    expect(validateCredentials('', '')).toBe(false);
  });

  test('cria, edita, desativa e exclui acessos respeitando proteções de segurança', () => {
    const initial = [createDefaultAdminAccount()];

    // Criar operador
    const created = createUserAccount(initial, {
      name: 'Maria Clara',
      username: 'maria',
      password: '1234',
      email: 'maria@fluire.com',
      role: 'operador',
      active: true,
    });
    expect(created.ok).toBe(true);
    if (!created.ok || !created.user) return;
    expect(created.users).toHaveLength(2);

    // Duplicidade de usuário (case-insensitive)
    const dup = createUserAccount(created.users, {
      name: 'Outra Maria',
      username: 'MARIA',
      password: '9999',
      email: '',
      role: 'operador',
      active: true,
    });
    expect(dup.ok).toBe(false);

    // Autenticar novo usuário
    expect(authenticateUser('maria', '1234', created.users).ok).toBe(true);

    // Desativar operador bloqueia login
    const deactivated = updateUserAccount(created.users, created.user.id, {
      active: false,
    });
    expect(deactivated.ok).toBe(true);
    if (!deactivated.ok) return;
    const blocked = authenticateUser('maria', '1234', deactivated.users);
    expect(blocked.ok).toBe(false);
    expect(blocked.error).toContain('desativado');

    // Protege contra desativar ou rebaixar o único administrador ativo
    const adminId = initial[0].id;
    expect(updateUserAccount(deactivated.users, adminId, { active: false }).ok).toBe(
      false,
    );
    expect(updateUserAccount(deactivated.users, adminId, { role: 'operador' }).ok).toBe(
      false,
    );

    // Protege contra excluir administrador principal
    expect(deleteUserAccount(deactivated.users, adminId).ok).toBe(false);

    // Excluir operador funciona normalmente
    const removed = deleteUserAccount(deactivated.users, created.user.id, adminId);
    expect(removed.ok).toBe(true);
    if (removed.ok) {
      expect(removed.users).toHaveLength(1);
    }
  });

  test('gera solicitação de recuperação de senha mailto para br3tech.am@gmail.com', () => {
    const mail = buildPasswordRecoveryMailto({
      username: 'fluire',
      contact: 'cliente@exemplo.com',
      note: 'Esqueci minha senha',
    });

    expect(PASSWORD_RECOVERY_EMAIL).toBe('br3tech.am@gmail.com');
    expect(mail.to).toBe('br3tech.am@gmail.com');
    expect(mail.mailtoUrl.startsWith('mailto:br3tech.am@gmail.com?')).toBe(true);
    expect(mail.body).toContain('fluire');
    expect(mail.body).toContain('cliente@exemplo.com');
    expect(mail.body).toContain('Esqueci minha senha');
  });
});
