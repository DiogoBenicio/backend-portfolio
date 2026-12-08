const steps = [
  {
    title: 'Escrevo a spec antes do código',
    body: 'Toda mudança de comportamento começa como uma change no OpenSpec: o que muda, por quê, e cenários WHEN/THEN que dizem quando está pronto. Hoje são 13 capabilities e 128 cenários. A spec manda; o código obedece.',
  },
  {
    title: 'Os cenários viram testes que falham',
    body: 'Antes de implementar, cada cenário vira um teste de aceite vermelho (ATDD). Só depois vem o código, até ficar verde. Do BMAD uso só a parte de qualidade: plano de testes por risco, revisão adversarial e caça de casos de borda.',
  },
  {
    title: 'Um agente por tarefa, com o contexto mínimo',
    body: 'Não uso um assistente genérico. São 9 subagentes com papel definido, e cada um recebe uma tarefa só. As regras do projeto (hexagonal, contrato de erro, rate limit, deploy) moram em 30 skills pequenas que eles carregam quando precisam.',
  },
  {
    title: 'Outro agente revisa, e eu reviso por último',
    body: 'Um revisor em contexto isolado procura bugs, bordas sem tratamento e problemas de segurança. Depois disso o diff ainda passa por mim. Nada vai para produção sem eu ler.',
  },
]

const agents = [
  ['architect', 'Opus', 'decisões que atravessam camadas'],
  ['backend · frontend · deploy', 'Sonnet', 'implementação'],
  ['test-engineer · reviewer', 'Sonnet', 'testes e revisão'],
  ['scout · runner · git-ops', 'Haiku', 'busca, testes, git'],
]

export function AiEngineeringSection() {
  return (
    <section
      id="ia"
      className="border-t border-gray-100 bg-white px-6 py-20 dark:border-gray-800 dark:bg-gray-950 md:px-16"
    >
      <div className="mx-auto max-w-5xl">
        <p className="mb-3 text-sm font-medium text-blue-600 dark:text-blue-400">
          Como este projeto foi feito
        </p>
        <h2 className="mb-5 max-w-2xl text-3xl font-bold leading-tight text-gray-900 dark:text-gray-100">
          Eu uso IA todo dia. Mas quem decide o que entra sou eu.
        </h2>
        <p className="mb-14 max-w-2xl text-gray-600 dark:text-gray-400">
          Este portfólio foi construído com o Claude Code trabalhando como um time pequeno, e não
          como um gerador de código. A diferença está no processo: specs antes do código, testes
          antes da implementação, papéis bem definidos e revisão humana no fim.
        </p>

        <div className="grid gap-12 md:grid-cols-[1fr_minmax(0,22rem)]">
          {/* Narrativa */}
          <ol className="space-y-9">
            {steps.map((s, i) => (
              <li key={s.title} className="flex gap-5">
                <span className="w-6 shrink-0 pt-0.5 font-mono text-sm text-gray-400 dark:text-gray-500">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <div>
                  <h3 className="mb-1.5 font-semibold text-gray-900 dark:text-gray-100">
                    {s.title}
                  </h3>
                  <p className="text-[15px] leading-relaxed text-gray-600 dark:text-gray-400">
                    {s.body}
                  </p>
                </div>
              </li>
            ))}
          </ol>

          {/* Artefato real */}
          <aside className="self-start">
            <p className="mb-2 text-xs text-gray-500 dark:text-gray-400">
              Um trecho real da spec de rate limit:
            </p>
            <pre className="overflow-x-auto rounded-lg bg-gray-900 p-4 font-mono text-[12px] leading-relaxed text-gray-300 dark:bg-black/60">
              <span className="text-gray-500">openspec/specs/rate-limiting/spec.md</span>
              {'\n\n'}
              <span className="text-gray-100">#### Scenario: X-Forwarded-For forjado</span>
              {'\n'}- <span className="text-blue-300">WHEN</span> o cliente envia vários{'\n'}
              {'  '}IPs falsos em X-Forwarded-For{'\n'}- <span className="text-blue-300">THEN</span>{' '}
              o limite continua{'\n'}
              {'  '}sendo contado pelo IP que o{'\n'}
              {'  '}Nginx informou
            </pre>
            <p className="mt-3 text-xs leading-relaxed text-gray-500 dark:text-gray-400">
              É assim que o comportamento do sistema está escrito: 128 cenários como este, e cada um
              é critério de aceite da mudança que o criou.
            </p>
          </aside>
        </div>

        <hr className="my-16 border-gray-100 dark:border-gray-800" />

        <div className="grid gap-12 md:grid-cols-2">
          <div>
            <h3 className="mb-4 font-semibold text-gray-900 dark:text-gray-100">
              Cada tarefa no modelo mais barato que dá conta
            </h3>
            <table className="w-full text-sm">
              <tbody>
                {agents.map(([names, model, job]) => (
                  <tr
                    key={names}
                    className="border-b border-gray-100 last:border-0 dark:border-gray-800"
                  >
                    <td className="py-2.5 pr-3 font-mono text-[13px] text-gray-800 dark:text-gray-200">
                      {names}
                    </td>
                    <td className="py-2.5 pr-3 text-gray-500 dark:text-gray-400">{model}</td>
                    <td className="py-2.5 text-gray-500 dark:text-gray-400">{job}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-4 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
              Buscar arquivo ou rodar teste não precisa do modelo mais caro. Separar assim cortou de
              40% a 65% do contexto carregado por agente.
            </p>
          </div>

          <div className="space-y-6 text-[15px] leading-relaxed text-gray-600 dark:text-gray-400">
            <div>
              <h3 className="mb-2 font-semibold text-gray-900 dark:text-gray-100">
                Ferramentas e modelos
              </h3>
              <p>
                Os agentes acessam o mundo de fora por MCP: GitHub, documentação atualizada de
                bibliotecas (Context7), AWS, Notion e Miro. Na nuvem rodo a família Claude; para o
                que é privado, offline ou repetitivo, uso modelos locais.
              </p>
            </div>
            <div>
              <h3 className="mb-2 font-semibold text-gray-900 dark:text-gray-100">
                O que eles não podem fazer
              </h3>
              <p>
                Nenhum agente roda <code className="text-[13px]">terraform apply</code>, mexe em
                produção ou commita segredo sem eu confirmar. Isso está escrito nas regras do
                projeto, não fica na boa vontade de ninguém.
              </p>
            </div>
            <div>
              <h3 className="mb-2 font-semibold text-gray-900 dark:text-gray-100">
                O que ainda não fiz
              </h3>
              <p>
                RAG. É o próximo passo: busca sobre as specs e o código com embeddings no Postgres.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
