const BASE = import.meta.env.VITE_API_URL || '/api';
export function token(){return localStorage.getItem('stocksphere_token')||''}
export async function api(path:string,options:RequestInit={}) {
 const response=await fetch(BASE+path,{...options,headers:{'Content-Type':'application/json',...(token()?{Authorization:`Bearer ${token()}`}:{ } ),...(options.headers||{})}});
 const data=await response.json().catch(()=>({message:'Unexpected server response'}));
 if(!response.ok) throw new Error(data.message||'Request failed');
 return data;
}