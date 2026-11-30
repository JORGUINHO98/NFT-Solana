import {readFile,writeFile} from "node:fs/promises";
import {spawnSync} from "node:child_process";
import {createDatabase} from "../database/dist/index.js";
const receipt=JSON.parse(await readFile("docs/nft/devnet-receipt.json","utf8"));
if(!process.env.TEST_DATABASE_URL||!new URL(process.env.TEST_DATABASE_URL).pathname.endsWith("_test"))throw new Error("Test database only");
if(!process.env.NFT_SIGNER_PATH||receipt.kind!=="synthetic-sale-demo")throw new Error("Demo receipt and NFT_SIGNER_PATH required");
const db=createDatabase(process.env.TEST_DATABASE_URL);
try{
 const before=await db.nftReward.findUniqueOrThrow({where:{id:receipt.certificateId}});
 if(before.status!=="CONFIRMED"||before.assetAddress!==receipt.asset||before.companyId!==receipt.companyId)throw new Error("Receipt mismatch");
 await db.nftReward.update({where:{id:before.id},data:{status:"PENDING",confirmedAt:null,availableAt:new Date()}});
 const run=spawnSync(process.execPath,["apps/api/dist/modules/nft/worker.js","--once"],{env:{...process.env,DATABASE_URL:process.env.TEST_DATABASE_URL,NFT_ENABLED:"true",NFT_COMPANY_ID:receipt.companyId,NFT_COLLECTION_ADDRESS:receipt.collection},encoding:"utf8",timeout:180000});
 if(run.status!==0)throw new Error("Recovery worker failed");
 const after=await db.nftReward.findUniqueOrThrow({where:{id:before.id}});
 if(after.status!=="CONFIRMED"||after.assetAddress!==receipt.asset)throw new Error("Recovery did not confirm the same asset");
 receipt.recoveredExistingAssetAfterRetry=true;
 await writeFile("docs/nft/devnet-receipt.json",JSON.stringify(receipt,null,2)+"\n");
 console.log("Confirmed existing asset after simulated restart:",after.assetAddress);
}finally{await db.$disconnect();}
