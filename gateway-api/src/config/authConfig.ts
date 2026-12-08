export interface AuthConfig {
  adminUsername: string;
  adminPasswordHash: string;
  jwtSecret: string;
}

export const MIN_JWT_SECRET_LENGTH = 32;

const BCRYPT_HASH = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;
const PLACEHOLDER_PREFIXES = ["your_", "dev_secret", "change"];
const PLACEHOLDER_FRAGMENTS = ["change_in_production", "min_32_chars"];

export type AuthConfigProblem =
  | "username_missing"
  | "hash_missing"
  | "hash_malformed"
  | "secret_missing"
  | "secret_weak";

function isPlaceholderSecret(secret: string): boolean {
  const lower = secret.toLowerCase();
  return (
    PLACEHOLDER_PREFIXES.some((p) => lower.startsWith(p)) ||
    PLACEHOLDER_FRAGMENTS.some((f) => lower.includes(f))
  );
}

/** Lista o que está inválido, sem expor nenhum valor. */
export function diagnoseAuthConfig(config: AuthConfig): AuthConfigProblem[] {
  const problems: AuthConfigProblem[] = [];
  if (config.adminUsername.length === 0) problems.push("username_missing");
  if (config.adminPasswordHash.length === 0) problems.push("hash_missing");
  else if (!BCRYPT_HASH.test(config.adminPasswordHash))
    problems.push("hash_malformed");
  if (config.jwtSecret.length === 0) problems.push("secret_missing");
  else if (
    config.jwtSecret.length < MIN_JWT_SECRET_LENGTH ||
    isPlaceholderSecret(config.jwtSecret)
  )
    problems.push("secret_weak");
  return problems;
}

export const PROBLEM_MESSAGES: Record<AuthConfigProblem, string> = {
  username_missing: "ADMIN_USERNAME ausente",
  hash_missing: "ADMIN_PASSWORD_HASH ausente",
  hash_malformed:
    "ADMIN_PASSWORD_HASH malformado (use aspas simples por causa do '$')",
  secret_missing: "JWT_SECRET ausente",
  secret_weak: "JWT_SECRET curto (< 32) ou placeholder",
};

/** Configurado = usuário, hash bcrypt válido e segredo forte (>= 32, não placeholder). */
export function isAuthConfigured(config: AuthConfig): boolean {
  return diagnoseAuthConfig(config).length === 0;
}
