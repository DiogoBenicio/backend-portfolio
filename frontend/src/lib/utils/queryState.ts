/**
 * Exibe o estado de erro só quando a query falhou E não há dado carregado.
 * Assim, uma falha de refetch em background não troca um dado válido pelo erro.
 */
export function shouldShowError(error: unknown, data: unknown): boolean {
  return Boolean(error) && data === undefined
}
