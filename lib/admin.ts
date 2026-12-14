import {shell} from './pages.ts'
import {icon} from './render.ts'
import {configured} from './db.ts'

export function administration(authorized:boolean){
 return shell('/admin','Research workspace',`<div class="wrap block" id="admin">
 ${authorized?`<div class="flex justify-between items-center flex-wrap"><div class="eyebrow">Strikepoint Labs / Editorial</div><button id="logout" class="btn small">Sign out</button></div>
 <div id="workspace" aria-live="off"><p>Opening the publication library…</p></div>`:
 `<section class="signin"><div class="eyebrow">${icon('LockKeyhole',15)} Restricted access</div><h1>Research workspace</h1>
 ${configured()?`<p>Sign in with your approved editor account.</p>
 <form id="login" method="post" action="/api/login" class="stack">
 <label>Email<input name="email" type="email" required autocomplete="username"></label>
 <label>Password<input name="password" type="password" required autocomplete="current-password"></label>
 <button class="btn red">Sign in</button></form>`:`<p>Publishing is disabled until Supabase is connected. Follow the administrator setup in the project README.</p>`}</section>`}
 <div id="status" role="status" aria-live="polite" hidden></div><noscript>Enable JavaScript to use the editorial workspace.</noscript>
 </div>`)
}
