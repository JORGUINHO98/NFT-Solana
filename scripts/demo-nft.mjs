import {spawn,spawnSync} from "node:child_process";
import {once} from "node:events";
import {createServer} from "node:net";
import {randomBytes,randomUUID} from "node:crypto";
import {writeFile,mkdir} from "node:fs/promises";
import {setTimeout as delay} from "node:timers/promises";
import {createDatabase} from "../database/dist/index.js";
import {provisionCompany} from "../database/dist/bootstrap.js";
const url=process.env.TEST_DATABASE_URL,recipient=process.env.NFT_DEMO_RECIPIENT;
if(!url||!new URL(url).pathname.endsWith("_test"))throw new Error("Use a dedicated TEST_DATABASE_URL ending in _test.");
if(!recipient||!process.env.NFT_SIGNER_PATH)throw new Error("NFT_DEMO_RECIPIENT and NFT_SIGNER_PATH are required.");
const root="https://raw.githubusercontent.com/JORGUINHO98/NFT-Solana/main/docs/nft/";
for(const file of ["collection.json","certificate.json"]){
 const response=await fetch(root+file,{signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw new Error("Publish metadata to GitHub before running the demo.");
 const metadata=await response.json();
 if(!metadata.name||!metadata.image)throw new Error("Invalid metadata");
}
const db=createDatabase(url);
let api;
try{
 const password=randomBytes(32).toString("base64url"),slug="nft-demo-"+randomUUID();
 const fixture=await provisionCompany(db,{slug,name:"Demostración NFT Devnet",adminEmail:"demo@nft.test",adminPassword:password});
 const env={...process.env,DATABASE_URL:url,NODE_ENV:"test",NFT_ENABLED:"true",NFT_COMPANY_ID:fixture.company.id,
 NFT_COLLECTION_URI:root+"collection.json",NFT_METADATA_URI:root+"certificate.json"};
 const collection=spawnSync(process.execPath,["apps/api/dist/modules/nft/worker.js","--collection"],{env,encoding:"utf8"});
 if(collection.status!==0)throw new Error("Collection creation failed. Check Devnet funds and signer permissions.");
 const address=collection.stdout.match(/NFT_COLLECTION_ADDRESS=([1-9A-HJ-NP-Za-km-z]+)/)?.[1];
 if(!address)throw new Error("Missing collection address");
 env.NFT_COLLECTION_ADDRESS=address;
 const socket=createServer().listen(0,"127.0.0.1");await once(socket,"listening");
 const port=socket.address().port;await new Promise(resolve=>socket.close(resolve));
 api=spawn(process.execPath,["dist/main.js"],{cwd:"apps/api",env:{...env,PORT:String(port),HOST:"127.0.0.1",JWT_SECRET:randomBytes(48).toString("hex")},stdio:"ignore"});
 const base="http://127.0.0.1:"+port+"/api/v1";
 let ready=false;
 for(let i=0;i<100;i++){try{if((await fetch(base+"/health")).ok){ready=true;break;}}catch{}await delay(100);}
 if(!ready)throw new Error("Demo API did not start");
 let token="";
 async function request(path,body){
  const response=await fetch(base+path,{method:body?"POST":"GET",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token,"Idempotency-Key":randomUUID()},...(body?{body:JSON.stringify(body)}:{})});
  const data=await response.json();if(!response.ok)throw new Error("Demo request failed: "+path+" "+response.status);return data;
 }
 token=(await request("/auth/login",{companySlug:slug,email:"demo@nft.test",password})).accessToken;
 const warehouse=await request("/warehouses",{code:"NFT",name:"Almacén demostración"});
 const supplier=await request("/suppliers",{code:"NFT",name:"Proveedor demostración"});
 const product=await request("/products",{sku:"NFT-DEMO",name:"Repuesto demostración"});
 const batch=await request("/batches",{code:"NFT-DEMO",productId:product.id,supplierId:supplier.id});
 await request("/purchases",{reference:"NFT-DEMO-IN",warehouseId:warehouse.id,supplierId:supplier.id,lines:[{batchId:batch.id,quantity:2,unitPrice:"1"}]});
 const sale=await request("/sales",{reference:"NFT-DEMO-OUT",warehouseId:warehouse.id,counterparty:"Cliente demostración",lines:[{batchId:batch.id,quantity:1,unitPrice:"2"}]});
 const reward=await request("/sales/"+sale.id+"/reward",{recipient});
 const run=spawnSync(process.execPath,["apps/api/dist/modules/nft/worker.js","--once"],{env,encoding:"utf8",timeout:180000});
 if(run.status!==0)throw new Error("Worker failed; inspect configured Devnet RPC and funds.");
 const result=(await request("/sales/"+sale.id+"/reward")).reward;
 if(result.status!=="CONFIRMED")throw new Error("NFT remains pending: "+result.lastError);
 const retry=await request("/sales/"+sale.id+"/reward",{recipient});
 if(retry.id!==reward.id||retry.assetAddress!==result.assetAddress)throw new Error("Idempotency failed");
 const receipt={network:"devnet",kind:"synthetic-sale-demo",confirmedAt:result.confirmedAt,companyId:fixture.company.id,
 saleId:sale.id,certificateId:reward.id,collection:address,asset:result.assetAddress,owner:recipient,metadataUri:result.uri,
 explorer:"https://explorer.solana.com/address/"+result.assetAddress+"?cluster=devnet",
 repeatedRequestReturnedSameAsset:true};
 await mkdir("docs/nft",{recursive:true});await writeFile("docs/nft/devnet-receipt.json",JSON.stringify(receipt,null,2)+"\n");
 console.log(JSON.stringify(receipt,null,2));
}finally{
 if(api&&api.exitCode===null){api.kill("SIGTERM");await Promise.race([once(api,"exit"),delay(3000)]);if(api.exitCode===null)api.kill("SIGKILL");}
 await db.$disconnect();
}
