import type {providers} from './worker.mjs';
export function verify<T extends {name:string}>(query:string,rows:T[],models:ReturnType<typeof providers>):Promise<{rows:T[];provider:string}>;
