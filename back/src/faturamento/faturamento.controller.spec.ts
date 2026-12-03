jest.mock("../auth/guard/jwt-auth.guard", () => ({
  JwtAuthGuard: class JwtAuthGuard {},
}));

jest.mock("../auth/guard/roles.guard", () => ({
  RolesGuard: class RolesGuard {},
}));

jest.mock("../prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

jest.mock("../usuario/usuario.service", () => ({
  Papel: { Administrador: "ADMINISTRADOR" },
}));

import { FaturamentoController } from "./faturamento.controller";
import { PAPEIS_KEY } from "../auth/decorators/roles.decorator";
import { IS_PUBLIC_KEY } from "../auth/decorators/public.decorator";

describe("FaturamentoController", () => {
  it("allows public self-registration without weakening the administrator routes", () => {
    const registrar = FaturamentoController.prototype.registrar;

    expect(Reflect.getMetadata(IS_PUBLIC_KEY, registrar)).toBe(true);
    expect(Reflect.getMetadata(PAPEIS_KEY, registrar)).toEqual([]);
    expect(Reflect.getMetadata(PAPEIS_KEY, FaturamentoController)).toEqual([
      "ADMINISTRADOR",
    ]);
  });
});
