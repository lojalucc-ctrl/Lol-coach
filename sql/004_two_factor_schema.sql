-- ============================================================================
-- LoL Coach — Autenticação em duas etapas (2FA / TOTP)
-- ============================================================================
-- Continuação de 001-003. Adiciona as colunas necessárias para 2FA baseado
-- em TOTP (RFC 6238 — Google Authenticator, Authy, 1Password, etc.).
--
-- DECISÃO DE ARQUITETURA: implementamos TOTP nós mesmos (lib/totp.ts), em
-- vez de usar o MFA nativo do Supabase Auth. Motivo: o MFA do Supabase é
-- construído em torno da sessão do cliente supabase-js própria dele — mas
-- este projeto usa sessão própria (lib/session.ts, via Redis), nunca
-- mantém uma sessão supabase-js viva no navegador. Integrar o MFA nativo
-- exigiria guardar o access_token do Supabase dentro da nossa sessão só
-- para isso, uma mudança de arquitetura grande para um ganho pequeno.
-- TOTP é um algoritmo público e simples (HMAC-SHA1 + truncamento), dá para
-- implementar e testar com confiança total sem depender de nenhum serviço
-- externo — mesmo princípio já usado em passwordHash.ts (scrypt nativo).

alter table public.profiles
  add column totp_secret text,                    -- segredo ativo (base32), null = 2FA desligado
  add column totp_secret_pending text,             -- segredo gerado durante o cadastro, ainda não confirmado
  add column totp_enabled boolean not null default false,
  add column totp_recovery_codes jsonb;            -- array de hashes (scrypt) dos códigos de recuperação

comment on column public.profiles.totp_secret is 'Segredo TOTP ativo, em base32. Nunca exposto de volta ao cliente depois da confirmação inicial.';
comment on column public.profiles.totp_recovery_codes is 'Array JSON de hashes (mesmo formato de lib/passwordHash.ts) dos códigos de recuperação de uso único.';
