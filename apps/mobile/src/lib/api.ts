import * as SecureStore from "expo-secure-store";
export const API_URL=(process.env.EXPO_PUBLIC_API_URL??"http://localhost:4000/api/v1").replace(/\/$/,"");
export async function saveSession(token:string,user:any){await SecureStore.setItemAsync("spotless_token",token);await SecureStore.setItemAsync("spotless_user",JSON.stringify(user));}
export async function clearSession(){await SecureStore.deleteItemAsync("spotless_token");await SecureStore.deleteItemAsync("spotless_user");}
export async function getSession(){const token=await SecureStore.getItemAsync("spotless_token");const raw=await SecureStore.getItemAsync("spotless_user");return {token,user:raw?JSON.parse(raw):null};}
export async function api<T=any>(path:string,options:RequestInit={}){const token=await SecureStore.getItemAsync("spotless_token");const headers:any={"content-type":"application/json",...(options.headers??{})};if(token)headers.authorization="Bearer "+token;const response=await fetch(API_URL+path,{...options,headers});const body=await response.json().catch(()=>({}));if(!response.ok)throw new Error(body.error??body.message??"Request failed ("+response.status+")");return body as T;}
export const post=(path:string,data:any)=>api(path,{method:"POST",body:JSON.stringify(data)});
export const patch=(path:string,data:any)=>api(path,{method:"PATCH",body:JSON.stringify(data)});
