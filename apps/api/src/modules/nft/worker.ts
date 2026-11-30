import {readFile,stat} from "node:fs/promises";
import {resolve} from "node:path";
import {setTimeout as delay} from "node:timers/promises";
import {config} from "dotenv";
import {createDatabase} from "@repuchain/database";
import {createUmi} from "@metaplex-foundation/umi-bundle-defaults";
import {createSignerFromKeypair,keypairIdentity,publicKey} from "@metaplex-foundation/umi";
import {mplCore,create,createCollection,fetchCollection,fetchAsset} from "@metaplex-foundation/mpl-core";
import {assetSeed,assertRewardMatch,DEVNET_GENESIS} from "./policy";
config({path:resolve(process.cwd(),"database/.env")});
async function main(){
  const company=process.env.NFT_COMPANY_ID;
  if(!company||!/^[-0-9a-f]{36}$/i.test(company))throw new Error("NFT_COMPANY_ID required");
  const keyPath=process.env.NFT_SIGNER_PATH;
  if(!keyPath)throw new Error("NFT_SIGNER_PATH required");
  const meta=await stat(keyPath);
  if(process.platform!=="win32"&&(meta.mode&0o077)!==0)throw new Error("Signer permissions must be 600");
  const bytes:unknown=JSON.parse(await readFile(keyPath,"utf8"));
  if(!Array.isArray(bytes)||bytes.length!==64||!bytes.every(v=>Number.isInteger(v)&&v>=0&&v<=255))throw new Error("Invalid signer");
  const secret=Uint8Array.from(bytes);
  const umi=createUmi(process.env.NFT_RPC_URL??"https://api.devnet.solana.com",{commitment:"confirmed"}).use(mplCore());
  if(await umi.rpc.getGenesisHash()!==DEVNET_GENESIS)throw new Error("Only Solana Devnet is supported");
  umi.use(keypairIdentity(umi.eddsa.createKeypairFromSecretKey(secret)));
  const signer=(id:string)=>createSignerFromKeypair(umi,umi.eddsa.createKeypairFromSeed(assetSeed(secret,company,id)));
  if(process.argv.includes("--collection")){
    const collection=signer("collection");
    const uri=process.env.NFT_COLLECTION_URI;
    if(!uri||!uri.startsWith("https://")||uri.length>200)throw new Error("NFT_COLLECTION_URI required (HTTPS, max 200)");
    if(!(await umi.rpc.getAccount(collection.publicKey)).exists){
      await createCollection(umi,{collection,name:"RepuChain · Clientes",uri}).sendAndConfirm(umi);
    }
    const existing=await fetchCollection(umi,collection.publicKey);
    if(existing.updateAuthority!==umi.identity.publicKey||existing.uri!==uri)throw new Error("Collection mismatch");
    console.log("NFT_COLLECTION_ADDRESS="+collection.publicKey);
    return;
  }
  if(process.env.NFT_ENABLED!=="true")throw new Error("NFT_ENABLED must be true");
  const collection=await fetchCollection(umi,publicKey(process.env.NFT_COLLECTION_ADDRESS!));
  if(collection.updateAuthority!==umi.identity.publicKey)throw new Error("Signer is not collection authority");
  const db=createDatabase(process.env.DATABASE_URL!);
  let stopped=false;
  process.once("SIGINT",()=>{stopped=true;});process.once("SIGTERM",()=>{stopped=true;});
  try{
    do{
      const job=await db.nftReward.findFirst({where:{companyId:company,status:"PENDING",availableAt:{lte:new Date()}},orderBy:{createdAt:"asc"}});
      if(job){
        try{
          if(job.collection!==collection.publicKey)throw new Error("COLLECTION_MISMATCH");
          const asset=signer(job.id);
          if(job.assetAddress&&job.assetAddress!==asset.publicKey)throw new Error("SIGNER_CHANGED");
          // Persist the only asset address BEFORE sending. Retries always use this address.
          await db.nftReward.update({where:{id:job.id},data:{assetAddress:asset.publicKey,attempts:{increment:1}}});
          if(!(await umi.rpc.getAccount(asset.publicKey)).exists){
            await create(umi,{asset,collection,owner:publicKey(job.recipient),name:job.name,uri:job.uri,
              plugins:[{type:"Attributes",attributeList:[{key:"certificate",value:job.id},{key:"sale_hash",value:job.saleHash}]}]
            }).sendAndConfirm(umi,{confirm:{commitment:"confirmed"}});
          }
          const onchain=await fetchAsset(umi,asset.publicKey);
          assertRewardMatch({owner:onchain.owner,name:onchain.name,uri:onchain.uri,collection:onchain.updateAuthority.type==="Collection"?(onchain.updateAuthority.address??null):null},
            {owner:job.recipient,name:job.name,uri:job.uri,collection:job.collection});
          const attrs=onchain.attributes?.attributeList;
          if(!attrs?.some(a=>a.key==="certificate"&&a.value===job.id)||!attrs.some(a=>a.key==="sale_hash"&&a.value===job.saleHash))throw new Error("ASSET_MISMATCH");
          await db.nftReward.update({where:{id:job.id},data:{status:"CONFIRMED",confirmedAt:new Date(),lastError:null}});
          console.log("NFT confirmed",job.id,asset.publicKey);
        }catch(error){
          const code=error instanceof Error&&["ASSET_MISMATCH","SIGNER_CHANGED","COLLECTION_MISMATCH"].includes(error.message)?error.message:"RPC_OR_FUNDS";
          // Never overwrite a confirmation made by another worker.
          await db.nftReward.updateMany({where:{id:job.id,status:"PENDING"},data:{lastError:code,availableAt:new Date(Date.now()+60000)}});
          console.error("NFT pending",job.id,code);
        }
      }
      if(process.argv.includes("--once"))break;
      if(!stopped)await delay(5000);
    }while(!stopped);
  }finally{await db.$disconnect();}
}
main().catch(error=>{console.error("NFT worker stopped:",error instanceof Error?error.message:"configuration error");process.exitCode=1;});
