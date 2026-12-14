import {writeFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
const env=process.env;
const production=env.VERCEL_ENV==='production' && env.PRESENCE_REALM_RELEASE==='four-places';
if(env.VERCEL_ENV!=='preview'&&!production)throw Error('Realm release must be explicitly enabled');
const url=env.NEXT_PUBLIC_SUPABASE_URL;
const key=env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if(!url||!key||key.startsWith('sb_secret_'))throw Error('Missing Supabase public config');
writeFileSync('public/realm/connection.json',JSON.stringify({url,key,room:'visit-'+randomUUID()}));
