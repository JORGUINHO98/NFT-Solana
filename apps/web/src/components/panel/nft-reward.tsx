"use client";
import {useEffect,useState} from "react";
import {api,type Row} from "../../lib/panel";
import {Notice} from "./ui";
export function NftReward({saleId,canWrite}:{saleId:string;canWrite:boolean}){
 const [reward,setReward]=useState<Row|null>(null),[enabled,setEnabled]=useState(false),[ready,setReady]=useState(false);
 const [recipient,setRecipient]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
 useEffect(()=>{let active=true;async function load(){try{const data=await api("sales/"+saleId+"/reward");if(active){setReward(data.reward);setEnabled(data.enabled);setReady(true);setError("");}}catch(e){if(active)setError((e as Error).message);}}
 void load();const timer=setInterval(load,10000);return()=>{active=false;clearInterval(timer);};},[saleId]);
 async function issue(){if(!window.confirm("¿Emitir el certificado NFT a "+recipient.trim()+"? El destinatario no podrá cambiarse."))return;
 setBusy(true);setError("");try{setReward(await api("sales/"+saleId+"/reward",{method:"POST",body:JSON.stringify({recipient:recipient.trim()})}));}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 return <section aria-label="Certificado NFT" className="card" style={{padding:20,marginTop:20}}>
 <p className="eyebrow">SOLANA DEVNET · METAPLEX CORE</p><h3>Certificado NFT de compra</h3>
 <p className="small muted">Un certificado por venta para la wallet del cliente. La empresa paga las comisiones de prueba.</p>
 {error&&<Notice>{error}</Notice>}
 {reward?<><p role="status">{reward.status==="CONFIRMED"?"Certificado confirmado":"Emisión pendiente de confirmación"}</p><p className="small" style={{overflowWrap:"anywhere"}}>Destinatario: {reward.recipient}</p>
 {reward.lastError&&<Notice>El emisor necesita revisar su conexión, fondos o configuración. Se conservará el mismo certificado al reintentar.</Notice>}
 {reward.status==="CONFIRMED"&&reward.assetAddress&&<a className="button secondary" href={"https://explorer.solana.com/address/"+encodeURIComponent(reward.assetAddress)+"?cluster=devnet"} target="_blank" rel="noreferrer">Ver NFT en Solana Explorer</a>}</>
 :!ready?<p>Cargando certificado…</p>:!enabled?<p>La emisión de certificados aún no está habilitada.</p>:canWrite?<div>
 <label htmlFor="nft-recipient">Dirección Solana del cliente</label>
 <input id="nft-recipient" value={recipient} onChange={e=>setRecipient(e.target.value)} placeholder="Wallet Solana del destinatario" autoComplete="off" spellCheck={false} disabled={busy} style={{width:"100%",margin:"10px 0",padding:12}}/>
 <button className="button primary" disabled={busy||!recipient.trim()} onClick={issue}>{busy?"Solicitando…":"Emitir certificado NFT"}</button></div>:<p>Tu rol permite consultar certificados, pero no emitirlos.</p>}
 </section>;
}
