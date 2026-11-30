import {createHmac} from "node:crypto";
export const DEVNET_GENESIS="EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";
export function assetSeed(secret:Uint8Array,companyId:string,rewardId:string){
  return new Uint8Array(createHmac("sha256",secret).update("repuchain:nft:v1:"+companyId+":"+rewardId).digest());
}
export function assertRewardMatch(existing:{owner:string;name:string;uri:string;collection:string|null},expected:{owner:string;name:string;uri:string;collection:string}){
  if(existing.owner!==expected.owner||existing.name!==expected.name||existing.uri!==expected.uri||existing.collection!==expected.collection)
    throw new Error("ASSET_MISMATCH");
}
