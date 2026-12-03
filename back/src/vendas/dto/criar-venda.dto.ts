import {
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsPositive,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

class ItemVendaDto {
  @IsIn(['BLOCO', 'CHAPA'])
  tipo!: 'BLOCO' | 'CHAPA';

  @IsString()
  @IsNotEmpty()
  itemId!: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  precoUnitario!: number;
}

export class CriarVendaDto {
  @IsInt()
  clienteId!: number;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique((item: ItemVendaDto) => `${item.tipo}:${item.itemId}`)
  @ValidateNested({ each: true })
  @Type(() => ItemVendaDto)
  itens!: ItemVendaDto[];
}
