import { AuthConfigProblem, diagnoseAuthConfig } from "./authConfig";
import { env } from "./env";

export { PROBLEM_MESSAGES } from "./authConfig";

export function defaultAuthConfigProblems(): AuthConfigProblem[] {
  return diagnoseAuthConfig({
    adminUsername: env.adminUsername,
    adminPasswordHash: env.adminPasswordHash,
    jwtSecret: env.jwtSecret,
  });
}
