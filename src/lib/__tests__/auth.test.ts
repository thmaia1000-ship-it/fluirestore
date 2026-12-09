import { describe, expect, test } from 'bun:test';
import { validateCredentials } from '../auth';

describe('Autenticação FluireStore', () => {
  test('aceita usuário e senha válidos (incluindo espaços e maiúsculas no usuário)', () => {
    expect(validateCredentials('fluire', '2404')).toBe(true);
    expect(validateCredentials('  FLUIRE  ', '2404')).toBe(true);
    expect(validateCredentials('Fluire', '2404')).toBe(true);
  });

  test('rejeita credenciais inválidas ou campos vazios', () => {
    expect(validateCredentials('fluire', '0000')).toBe(false);
    expect(validateCredentials('admin', '2404')).toBe(false);
    expect(validateCredentials('', '2404')).toBe(false);
    expect(validateCredentials('fluire', '')).toBe(false);
    expect(validateCredentials('', '')).toBe(false);
    expect(validateCredentials('fluire', ' 2404 ')).toBe(false);
  });
});
