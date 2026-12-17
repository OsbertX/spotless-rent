import {env} from "../config/env";
export type NiaSession={providerSessionId:string;redirectUrl:string;status:string;raw:unknown};
/**
 * NIA IVSP adapter gateway. NIA's institution-specific API contract and credentials are issued
 * only after formal onboarding and contract execution. This adapter deliberately does not
 * pretend that a Ghana Card number or uploaded card image is an identity verification.
 * Configure a private gateway that maps this stable contract to the NIA IVSP contract supplied
 * to SpotlessRent after approval.
 */
export async function startNiaBiometricSession(input:{reference:string;fullName:string;phone:string;callbackUrl:string}):Promise<NiaSession>{
 if(!env.NIA_IVSP_ADAPTER_URL||!env.NIA_IVSP_API_KEY)throw new Error("NIA IVSP is not connected. Complete NIA onboarding and configure the approved adapter credentials first.");
 const response=await fetch(new URL("/v1/biometric-sessions",env.NIA_IVSP_ADAPTER_URL),{method:"POST",headers:{"authorization":"Bearer "+env.NIA_IVSP_API_KEY,"content-type":"application/json"},body:JSON.stringify(input),signal:AbortSignal.timeout(20000)});
 const body:any=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(body?.message??"NIA IVSP adapter could not start biometric verification.");
 const providerSessionId=String(body.providerSessionId??body.session_id??"");const redirectUrl=String(body.redirectUrl??body.redirect_url??"");
 if(!providerSessionId||!redirectUrl)throw new Error("NIA IVSP adapter returned an incomplete biometric session.");
 return {providerSessionId,redirectUrl,status:String(body.status??"pending"),raw:body};
}
export async function getNiaBiometricSession(providerSessionId:string){
 if(!env.NIA_IVSP_ADAPTER_URL||!env.NIA_IVSP_API_KEY)throw new Error("NIA IVSP is not connected.");
 const response=await fetch(new URL("/v1/biometric-sessions/"+encodeURIComponent(providerSessionId),env.NIA_IVSP_ADAPTER_URL),{headers:{"authorization":"Bearer "+env.NIA_IVSP_API_KEY},signal:AbortSignal.timeout(15000)});
 const body:any=await response.json().catch(()=>({}));if(!response.ok)throw new Error(body?.message??"Unable to retrieve NIA verification status.");return body;
}
