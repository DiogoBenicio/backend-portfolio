import { isAuthConfigured, diagnoseAuthConfig } from "../config/authConfig";
import { makeConfig } from "./helpers/authTestUtils";

// P0 — admin-auth: falha fechada com segredo placeholder/curto e hash malformado.

describe("isAuthConfigured", () => {
  it("deve aceitar configuração completa e válida", () => {
    expect(isAuthConfigured(makeConfig())).toBe(true);
  });

  it.each([
    "your_jwt_secret_min_32_chars_here",
    "dev_secret_change_in_production_min_32_chars",
    "change_me_please_this_is_long_enough_123",
    "CHANGE-me-please-this-is-long-enough-123",
    "Your_Secret_that_is_long_enough_123456789",
    "xxxxxxxxxxxx_CHANGE_IN_PRODUCTION_xxxxxxxx",
    "xxxxxxxxxxxxxxxxxx_MIN_32_CHARS_xxxxxxxxxx",
  ])("deve recusar JWT_SECRET placeholder %s", (jwtSecret) => {
    expect(jwtSecret.length).toBeGreaterThanOrEqual(32);
    const config = makeConfig({ jwtSecret });
    expect(isAuthConfigured(config)).toBe(false);
    expect(diagnoseAuthConfig(config)).toEqual(["secret_weak"]);
  });

  it("deve recusar JWT_SECRET curto ou ausente", () => {
    expect(
      diagnoseAuthConfig(makeConfig({ jwtSecret: "a".repeat(31) })),
    ).toEqual(["secret_weak"]);
    expect(diagnoseAuthConfig(makeConfig({ jwtSecret: "" }))).toEqual([
      "secret_missing",
    ]);
  });

  it("deve recusar hash truncado por '$' sem escape", () => {
    const config = makeConfig({ adminPasswordHash: "$2a$12$abc" });
    expect(isAuthConfigured(config)).toBe(false);
    expect(diagnoseAuthConfig(config)).toEqual(["hash_malformed"]);
  });

  it("deve recusar hash ausente e usuário ausente", () => {
    expect(
      diagnoseAuthConfig(
        makeConfig({ adminPasswordHash: "", adminUsername: "" }),
      ),
    ).toEqual(["username_missing", "hash_missing"]);
  });

  it("não deve expor valores no diagnóstico", () => {
    const config = makeConfig({
      jwtSecret: "your_secret_value_xyz_123456789012",
    });
    expect(JSON.stringify(diagnoseAuthConfig(config))).not.toContain("xyz");
  });
});
