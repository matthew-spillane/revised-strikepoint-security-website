import {scenario} from './scenario.mjs'
const {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,SITE_URL,TEST_EMAIL,TEST_PASSWORD,TEST_DISPOSABLE}=process.env
if(!SUPABASE_URL||!SUPABASE_PUBLISHABLE_KEY||!SITE_URL||!TEST_EMAIL||!TEST_PASSWORD||TEST_DISPOSABLE!=='yes'){
 throw Error('Use only an isolated project. See README and configure .env.test.')
}
await scenario(TEST_EMAIL,TEST_PASSWORD)
console.log('Live workflow passed. An archived example and a private test file remain in the test project.')
