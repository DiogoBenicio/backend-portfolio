import { createHash, randomBytes, randomUUID } from "crypto";
import { SignJWT, errors, jwtVerify } from "jose";

export const ISSUER = "portfolio-gateway";
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const DEFAULT_MAX_FAMILIES = 5;
const MAX_USED_HASHES = 50;

export interface TokenServiceOptions {
  secret: string;
  adminUsername: string;
  now?: () => number;
  maxFamilies?: number;
}

export type AccessVerification =
  { valid: true } | { valid: false; reason: "expired" | "invalid" };

export type RotationResult =
  | { ok: true; refreshToken: string }
  | { ok: false; reason: "missing" | "unknown" | "expired" | "reuse" };

interface TokenFamily {
  familyId: string;
  currentHash: string;
  usedHashes: string[];
  /** Absoluto: fixado no login; a rotação não renova. */
  expiresAt: number;
}

const sha256 = (value: string) =>
  createHash("sha256").update(value).digest("hex");

export class TokenService {
  private readonly key: Uint8Array;
  private readonly adminUsername: string;
  private readonly now: () => number;
  private readonly maxFamilies: number;
  // Insertion order = ordem de criação (a mais antiga sai primeiro).
  private readonly families = new Map<string, TokenFamily>();

  constructor(options: TokenServiceOptions) {
    this.key = new TextEncoder().encode(options.secret);
    this.adminUsername = options.adminUsername;
    this.now = options.now ?? Date.now;
    this.maxFamilies = options.maxFamilies ?? DEFAULT_MAX_FAMILIES;
  }

  async signAccessToken(): Promise<{ accessToken: string; expiresIn: number }> {
    const iat = Math.floor(this.now() / 1000);
    const accessToken = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer(ISSUER)
      .setSubject(this.adminUsername)
      .setIssuedAt(iat)
      .setExpirationTime(iat + ACCESS_TOKEN_TTL_SECONDS)
      .sign(this.key);
    return { accessToken, expiresIn: ACCESS_TOKEN_TTL_SECONDS };
  }

  async verifyAccessToken(token: string): Promise<AccessVerification> {
    try {
      await jwtVerify(token, this.key, {
        algorithms: ["HS256"],
        issuer: ISSUER,
        subject: this.adminUsername,
        requiredClaims: ["exp"],
        currentDate: new Date(this.now()),
      });
      return { valid: true };
    } catch (err) {
      if (err instanceof errors.JWTExpired) {
        return { valid: false, reason: "expired" };
      }
      return { valid: false, reason: "invalid" };
    }
  }

  /** Inicia uma família nova e devolve o refresh token opaco (só o hash é guardado). */
  issueRefreshToken(): string {
    this.sweepExpired();
    const token = randomBytes(32).toString("base64url");
    const familyId = randomUUID();
    this.families.set(familyId, {
      familyId,
      currentHash: sha256(token),
      usedHashes: [],
      expiresAt: this.now() + REFRESH_TOKEN_TTL_MS,
    });
    while (this.families.size > this.maxFamilies) {
      const oldest = this.families.keys().next().value as string;
      this.families.delete(oldest);
    }
    return token;
  }

  rotateRefreshToken(token: string | undefined): RotationResult {
    if (!token) return { ok: false, reason: "missing" };
    const hash = sha256(token);

    for (const [id, family] of this.families) {
      const isCurrent = family.currentHash === hash;
      const isUsed = !isCurrent && family.usedHashes.includes(hash);
      if (!isCurrent && !isUsed) continue;

      if (family.expiresAt < this.now()) {
        this.families.delete(id);
        this.sweepExpired();
        return { ok: false, reason: "expired" };
      }
      if (isUsed) {
        this.families.delete(id);
        this.sweepExpired();
        return { ok: false, reason: "reuse" };
      }

      const next = randomBytes(32).toString("base64url");
      family.usedHashes.push(family.currentHash);
      if (family.usedHashes.length > MAX_USED_HASHES) family.usedHashes.shift();
      family.currentHash = sha256(next);
      this.sweepExpired();
      return { ok: true, refreshToken: next };
    }

    this.sweepExpired();
    return { ok: false, reason: "unknown" };
  }

  /** Revoga a família do token (idempotente; ignora ausente ou desconhecido). */
  revokeRefreshToken(token: string | undefined): void {
    if (!token) return;
    const hash = sha256(token);
    for (const [id, family] of this.families) {
      if (family.currentHash === hash || family.usedHashes.includes(hash)) {
        this.families.delete(id);
        return;
      }
    }
  }

  /** Visão somente de leitura do estado (apenas hashes, nunca tokens). */
  getState(): { families: TokenFamily[] } {
    return {
      families: [...this.families.values()].map((f) => ({
        ...f,
        usedHashes: [...f.usedHashes],
      })),
    };
  }

  private sweepExpired(): void {
    const now = this.now();
    for (const [id, family] of this.families) {
      if (family.expiresAt < now) this.families.delete(id);
    }
  }
}
