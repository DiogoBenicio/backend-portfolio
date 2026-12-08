import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaNpsResponseRepository } from "../adapter/out/database/PrismaNpsResponseRepository";
import { startTestDatabase, TestDatabase } from "./postgresContainer";

describe("PrismaNpsResponseRepository — PostgreSQL 15 real", () => {
  let db: TestDatabase;
  let repo: PrismaNpsResponseRepository;

  beforeAll(async () => {
    db = await startTestDatabase();
    repo = new PrismaNpsResponseRepository(db.prisma);
  });

  afterAll(async () => {
    await db.stop();
  });

  beforeEach(async () => {
    await db.prisma.npsResponse.deleteMany();
  });

  it("aplica a migration: a tabela NpsResponse existe com seus índices", async () => {
    const indexes = await db.prisma.$queryRaw<{ indexname: string }[]>`
      SELECT indexname FROM pg_indexes WHERE tablename = 'NpsResponse' ORDER BY indexname`;

    expect(indexes.map((i) => i.indexname)).toEqual([
      "NpsResponse_createdAt_idx",
      "NpsResponse_page_idx",
      "NpsResponse_pkey",
      "NpsResponse_score_idx",
    ]);
  });

  describe("create", () => {
    it("persiste a resposta com id, página padrão e datas geradas", async () => {
      const created = await repo.create({
        score: 9,
        comment: "Ótimo!",
        name: "Ana",
        page: "portfolio",
      });

      expect(created.id).toEqual(expect.any(String));
      expect(created).toMatchObject({
        score: 9,
        comment: "Ótimo!",
        name: "Ana",
        page: "portfolio",
      });
      expect(created.createdAt).toBeInstanceOf(Date);

      const stored = await db.prisma.npsResponse.findUnique({
        where: { id: created.id },
      });
      expect(stored?.score).toBe(9);
    });

    it("aceita comment e name ausentes (gravados como null)", async () => {
      const created = await repo.create({ score: 7, page: "portfolio" });

      expect(created.comment).toBeNull();
      expect(created.name).toBeNull();
    });
  });

  describe("findMany", () => {
    async function seed(count: number, page = "portfolio") {
      for (let i = 0; i < count; i++) {
        await db.prisma.npsResponse.create({
          data: {
            score: i % 11,
            page,
            createdAt: new Date(Date.UTC(2025, 0, 1, 0, i)),
          },
        });
      }
    }

    it("pagina com limit/offset em ordem decrescente de createdAt e informa o total", async () => {
      await seed(5);

      const first = await repo.findMany({ limit: 2, offset: 0 });
      const second = await repo.findMany({ limit: 2, offset: 2 });
      const last = await repo.findMany({ limit: 2, offset: 4 });

      expect(first.total).toBe(5);
      expect(first.data.map((r) => r.score)).toEqual([4, 3]);
      expect(second.data.map((r) => r.score)).toEqual([2, 1]);
      expect(last.data.map((r) => r.score)).toEqual([0]);
    });

    it("filtra por page e conta apenas a página pedida", async () => {
      await seed(3, "portfolio");
      await seed(2, "outra");

      const result = await repo.findMany({
        page: "outra",
        limit: 10,
        offset: 0,
      });

      expect(result.total).toBe(2);
      expect(result.data.every((r) => r.page === "outra")).toBe(true);
    });
  });

  describe("findAllByPage (base do summary)", () => {
    it("devolve todas as respostas da página, sem truncar", async () => {
      await db.prisma.npsResponse.createMany({
        data: [
          { score: 10, page: "portfolio" },
          { score: 3, page: "portfolio" },
          { score: 8, page: "outra" },
        ],
      });

      const result = await repo.findAllByPage("portfolio");

      expect(result.truncated).toBe(false);
      expect(result.data.map((r) => r.score).sort((a, b) => a - b)).toEqual([
        3, 10,
      ]);
    });
  });

  describe("deleteById", () => {
    it("remove a resposta existente", async () => {
      const created = await repo.create({ score: 5, page: "portfolio" });

      await repo.deleteById(created.id);

      expect(await db.prisma.npsResponse.count()).toBe(0);
    });

    it("id inexistente lança erro 404", async () => {
      await expect(repo.deleteById("nao-existe")).rejects.toMatchObject({
        statusCode: 404,
      });
    });
  });
});
