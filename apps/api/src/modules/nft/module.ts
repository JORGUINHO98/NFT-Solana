import {Module,Controller,Get,Post,Body,Param,ParseUUIDPipe,Query,Inject,NotFoundException,ConflictException,ServiceUnavailableException} from "@nestjs/common";
import {isAddress} from "@solana/kit";
import {randomUUID,createHash} from "node:crypto";
import {z} from "zod";
import {Prisma} from "@repuchain/database";
import type {AuthenticatedUser} from "@repuchain/shared-types";
import {listQuerySchema,type ListQuery} from "@repuchain/validation";
import {DatabaseService} from "../../database/database.service";
import {CurrentUser,RequirePermission} from "../../common/auth.decorators";
import {ZodPipe} from "../../common/validation.pipe";
import {audit} from "../audit/services/audit";
const requestSchema=z.object({recipient:z.string().refine(isAddress,"Dirección Solana inválida")}).strict();
@Controller("sales")
export class NftController{
  constructor(@Inject(DatabaseService) private readonly db:DatabaseService){}
  @Get(":id/reward") @RequirePermission("sales:read")
  async get(@CurrentUser() actor:AuthenticatedUser,@Param("id",new ParseUUIDPipe()) id:string){
    await this.sale(actor,id);
    return {reward:await this.db.client.nftReward.findUnique({where:{saleId:id}}),enabled:process.env.NFT_ENABLED==="true"&&process.env.NFT_COMPANY_ID===actor.companyId};
  }
  private async sale(actor:AuthenticatedUser,id:string){
    const sale=await this.db.client.tradeDocument.findFirst({where:{id,companyId:actor.companyId,type:"SALE"}});
    if(!sale)throw new NotFoundException("Venta no encontrada");
    return sale;
  }
  @Post(":id/reward") @RequirePermission("sales:write")
  async create(@CurrentUser() actor:AuthenticatedUser,@Param("id",new ParseUUIDPipe()) saleId:string,@Body(new ZodPipe(requestSchema)) input:z.infer<typeof requestSchema>){
    const sale=await this.sale(actor,saleId);
    const prior=await this.db.client.nftReward.findUnique({where:{saleId}});
    const match=(row:NonNullable<typeof prior>)=>{
      if(row.recipient!==input.recipient)throw new ConflictException("Esta venta ya tiene un destinatario NFT. No puede cambiarse.");
      return row;
    };
    if(prior)return match(prior);
    if(process.env.NFT_ENABLED!=="true"||process.env.NFT_COMPANY_ID!==actor.companyId)
      throw new ServiceUnavailableException("La emisión NFT no está habilitada para esta empresa.");
    const collection=process.env.NFT_COLLECTION_ADDRESS,uri=process.env.NFT_METADATA_URI;
    if(!collection||!isAddress(collection)||!uri||!uri.startsWith("https://")||uri.length>200)
      throw new ServiceUnavailableException("Falta configurar la colección o la metadata NFT.");
    const id=randomUUID();
    try{return await this.db.client.$transaction(async tx=>{
      const row=await tx.nftReward.create({data:{id,saleId,companyId:actor.companyId,recipient:input.recipient,collection,uri,
        name:"RepuChain · Certificado "+id.slice(0,8),saleHash:createHash("sha256").update(sale.requestHash+":"+sale.id).digest("hex")}});
      await audit(tx,actor,"nft.request",id,{saleId});
      return row;
    });}catch(error){
      if(error instanceof Prisma.PrismaClientKnownRequestError&&error.code==="P2002"){
        const row=await this.db.client.nftReward.findUnique({where:{saleId}});
        if(row)return match(row);
      }
      throw error;
    }
  }
}
@Module({controllers:[NftController]})
export class NftModule{}
