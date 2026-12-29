export function report<T extends {name:string;price:number}>(query:string,countries:string[],key:string,request:typeof fetch,rates:unknown[],rows:T[]):Promise<string>;
