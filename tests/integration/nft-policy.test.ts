import {describe,it,expect} from "vitest";
import {assetSeed,assertRewardMatch} from "../../apps/api/src/modules/nft/policy";
describe("NFT retry safety",()=>{
 it("uses the same asset seed on retries, isolated by company, certificate and authority",()=>{
 const secret=new Uint8Array(64).fill(7),a=assetSeed(secret,"company-a","sale-1");
 expect(assetSeed(secret,"company-a","sale-1")).toEqual(a);expect(a.length).toBe(32);
 expect(assetSeed(secret,"company-b","sale-1")).not.toEqual(a);
 expect(assetSeed(secret,"company-a","sale-2")).not.toEqual(a);
 expect(assetSeed(new Uint8Array(64).fill(8),"company-a","sale-1")).not.toEqual(a);
 });
 it("refuses to mark an unrelated asset confirmed",()=>{
 const expected={owner:"client",name:"certificate",uri:"https://metadata",collection:"collection"};
 expect(()=>assertRewardMatch(expected,expected)).not.toThrow();
 for(const key of Object.keys(expected))expect(()=>assertRewardMatch({...expected,[key]:"different"},expected)).toThrow("ASSET_MISMATCH");
 });
});
