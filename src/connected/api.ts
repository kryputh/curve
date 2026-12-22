let currentToken: (()=>Promise<string>)|undefined;
export function useIdentityToken(get:()=>Promise<string>){currentToken=get}
export async function curveFetch(path:string, options:RequestInit={}){
  if(!currentToken)return fetch(path,options)
  const url=new URL(path,'https://curvein-api.onrender.com')
  if(url.origin!=='https://curvein-api.onrender.com'||!url.pathname.startsWith('/api/'))throw new Error('Unexpected API destination.')
  const headers=new Headers(options.headers)
  headers.set('X-Curve-Identity',await currentToken())
  return fetch(url,{...options,headers,credentials:'omit',redirect:'error'})
}
export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await curveFetch(path, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options?.headers },
  });
  if (response.status === 401) window.dispatchEvent(new window.Event('curve:expired'));
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || data.message || `Request failed (${response.status})`);
  }
  return response.json();
}
