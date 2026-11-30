import {beforeAll,afterAll,describe,it,expect} from "vitest";
import {randomUUID} from "node:crypto";
import {setup,teardown,request,db,companyId,otherToken,login,password} from "./helpers";
const recipient="8FreXnhKCs7VeTtWz8BhqDsEzREASeWDFj1zZLV7ZCqv";
let saleId:string,purchaseId:string;
beforeAll(async()=>{
 process.env.NFT_ENABLED="true";
 process.env.NFT_COLLECTION_ADDRESS=recipient;
 process.env.NFT_METADATA_URI="https://raw.githubusercontent.com/JORGUINHO98/NFT-Solana/main/docs/nft/certificate.json";
 await setup();
 const warehouse=(await request("POST","/warehouses",{code:"NFT",name:"NFT"})).body;
 const supplier=(await request("POST","/suppliers",{code:"NFT",name:"Proveedor"})).body;
 const product=(await request("POST","/products",{sku:"NFT",name:"Repuesto"})).body;
 const batch=(await request("POST","/batches",{code:"NFT",productId:product.id,supplierId:supplier.id})).body;
 purchaseId=(await request("POST","/purchases",{reference:"NFT-IN",warehouseId:warehouse.id,supplierId:supplier.id,lines:[{batchId:batch.id,quantity:2,unitPrice:"1"}]},undefined,randomUUID())).body.id;
 saleId=(await request("POST","/sales",{reference:"NFT-OUT",warehouseId:warehouse.id,counterparty:"Cliente privado",lines:[{batchId:batch.id,quantity:1,unitPrice:"2"}]},undefined,randomUUID())).body.id;
});
afterAll(teardown);
describe("NFT purchase certificates",()=>{
 it("requires authentication and a sale belonging to this company",async()=>{
 expect((await request("GET","/sales/"+saleId+"/reward",undefined,"")).status).toBe(401);
 expect((await request("GET","/sales/"+saleId+"/reward",undefined,otherToken)).status).toBe(404);
 expect((await request("POST","/sales/"+saleId+"/reward",{recipient},otherToken)).status).toBe(404);
 expect((await request("POST","/sales/"+purchaseId+"/reward",{recipient})).status).toBe(404);
 });
 it("validates recipient and rejects unsupported fields",async()=>{
 expect((await request("POST","/sales/"+saleId+"/reward",{recipient:"0x123"})).status).toBe(400);
 expect((await request("POST","/sales/"+saleId+"/reward",{recipient,companyId:randomUUID()})).status).toBe(400);
 });
 it("queues exactly one certificate under concurrent retries",async()=>{
 const responses=await Promise.all([request("POST","/sales/"+saleId+"/reward",{recipient}),request("POST","/sales/"+saleId+"/reward",{recipient})]);
 expect(responses.map(r=>r.status)).toEqual([201,201]);
 expect(responses[0].body.id).toBe(responses[1].body.id);
 expect(responses[0].body.status).toBe("PENDING");
 expect(responses[0].body.assetAddress).toBeNull();
 expect(await db.nftReward.count({where:{saleId}})).toBe(1);
 expect(await db.auditLog.count({where:{companyId,action:"nft.request"}})).toBe(1);
 expect(JSON.stringify(responses[0].body)).not.toContain("Cliente privado");
 });
 it("prevents changing the recipient after requesting the certificate",async()=>{
 expect((await request("POST","/sales/"+saleId+"/reward",{recipient:"DvPk4NiE9vPZmR1TxE4C5X23stk7n2oTtcrVMW6Rqjq2"})).status).toBe(409);
 });
 it("allows viewers to read certificates but not issue them",async()=>{
 const role=await db.role.findFirstOrThrow({where:{companyId,name:"VIEWER"}});
 await request("POST","/users",{name:"Lector",email:"nftviewer@test.local",password,roleId:role.id});
 const token=(await login("nftviewer@test.local")).accessToken;
 expect((await request("GET","/sales/"+saleId+"/reward",undefined,token)).status).toBe(200);
 expect((await request("POST","/sales/"+saleId+"/reward",{recipient},token)).status).toBe(403);
 });
 it("shows pending honestly until the worker confirms on-chain",async()=>{
 const r=await request("GET","/sales/"+saleId+"/reward");
 expect(r.body.reward.status).toBe("PENDING");expect(r.body.reward.confirmedAt).toBeNull();
 });
});
