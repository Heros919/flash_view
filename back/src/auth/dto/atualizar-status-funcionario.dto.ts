import { IsBoolean } from "class-validator";

export class AtualizarStatusFuncionarioDto {
  @IsBoolean()
  ativo!: boolean;
}
