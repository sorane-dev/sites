import { escape, formCsrf } from '../vendor/mikaki/oidc.ts';
import type { Site, Role } from './store.ts';

export const roleLabels:Record<Role,string>={owner:'管理者',editor:'編集者',publisher:'公開担当',viewer:'閲覧者'};
export const icon=(name:string)=>`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${({articles:'<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h7M9 16h5"/>',review:'<rect x="4" y="4" width="16" height="16" rx="4"/><path d="m8 12 3 3 5-6"/>',settings:'<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3" fill="currentColor" stroke="none"/><circle cx="15" cy="17" r="3" fill="currentColor" stroke="none"/>',external:'<path d="M14 4h6v6M20 4l-9 9M10 4H4v16h16v-6"/>',plus:'<path d="M12 5v14M5 12h14"/>',arrow:'<path d="m14 6-6 6 6 6"/>',search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',mail:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m3 6 9 7 9-7"/>'} as Record<string,string>)[name]??(name==='cms'?'<path d="M3 5h18M3 10h18M3 15h12M3 20h9"/>':'')}</svg>`;
export function shell(site:Site,view:string,body:string,token:string,publicOrigin:string,pending=0,inquiriesOnly=false):string {
  const route=`/sites/${site.id}`;
  const links = inquiriesOnly ? [] : [['articles','記事'],['cms','ニュース・情報源'],['review','確認・公開'],...(site.role==='owner'?[['settings','設定']]:[])];
  const publicationUrl = inquiriesOnly ? publicOrigin+'/' : publicOrigin+'/'+site.id+'/';
  return `<div class="app-shell"><aside class="sidebar"><a class="brand" href="/" aria-label="sorane サイト一覧"><span class="brand-mark">s</span>sorane<span class="brand-dot">.</span></a><a class="site-switch" href="/"><span class="site-avatar">${escape(site.title.slice(0,1))}</span><span>${escape(site.title)}<small>サイトを切り替え</small></span><span class="chevron">⌄</span></a><nav aria-label="サイト管理">${links.map(([id,label])=>`<a href="${route}${id==='articles'?'':`?view=${id}`}"${view===id?' aria-current="page"':''}>${icon(id)}<span>${label}</span>${id==='review'&&pending?`<span class="nav-count">${pending}</span>`:''}</a>`).join('')}${site.role==='owner'?`<a href="${route}/inquiries"${view==='inquiries'?' aria-current="page"':''}>${icon('mail')}<span>問い合わせ</span></a>`:''}</nav><div class="sidebar-foot"><span class="user-avatar">${roleLabels[site.role].slice(0,1)}</span><span>${roleLabels[site.role]}<small>Mikakiで認証</small></span><form method="post" action="/logout">${formCsrf(token)}<button class="logout" aria-label="ログアウト" title="ログアウト">↪</button></form></div></aside><div class="workspace"><header class="topbar"><span>${escape(site.title)}</span><a class="public-link" href="${escape(publicationUrl)}" target="_blank" rel="noopener noreferrer">サイトを見る ${icon('external')}</a></header><main id="main-content">${body}</main><footer class="workspace-foot">sorane <span>あなたの言葉を、ウェブへ。</span></footer></div></div>`;
}
export const CSS=`
:root{font-family:Inter,-apple-system,BlinkMacSystemFont,"Noto Sans JP","Hiragino Kaku Gothic ProN",Meiryo,sans-serif;color:#27363c;background:#f7f8fa;font-size:14px;--accent:#216f65;--line:#e5e9ed;--muted:#66777e}*{box-sizing:border-box}body{margin:0}a{color:var(--accent);text-decoration:none}a:hover{color:#164e47}button,input,textarea,select{font:inherit}button,.button{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:40px;padding:10px 17px;border:1px solid transparent;border-radius:8px;background:var(--accent);color:#fff;font-weight:600;cursor:pointer;white-space:nowrap;transition:background .15s,box-shadow .15s}button:hover,.button:hover{background:#195b53;color:#fff}button:disabled{cursor:wait;opacity:.6}.button.secondary,button.secondary{background:white;color:#435159;border-color:#dce2e6}.button.secondary:hover,button.secondary:hover{background:#f4f7f7}.button.quiet,button.quiet{background:transparent;color:#58696e;border:0}button.danger{background:#fff;color:#a34545;border-color:#eed9d9}a:focus-visible,button:focus-visible,summary:focus-visible{outline:3px solid #78bbb0;outline-offset:3px}input,textarea,select{padding:11px 13px;border:1px solid #dce2e6;border-radius:8px;color:#26363d;background:white;outline:none;max-width:100%}input:focus,textarea:focus,select:focus{border-color:#65a499;box-shadow:0 0 0 3px #216f650c}label{display:flex;flex-direction:column;gap:8px;font-weight:500}p{line-height:1.8}h1,h2,h3{letter-spacing:-.025em;line-height:1.4}h1{font-size:30px;margin:0 0 8px;font-weight:650}h2{font-size:19px;margin:0 0 12px}h3{font-size:17px;margin:0 0 8px}small,.muted{color:var(--muted)}code{font:12px ui-monospace,monospace;overflow-wrap:anywhere}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f5f7f8;padding:18px;border-radius:8px;line-height:1.8}details{margin-top:14px}summary{cursor:pointer;color:#6c7b82;line-height:1.8}table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:16px 20px;border-bottom:1px solid var(--line)}th{font-size:12px;font-weight:500;color:#66777e;background:#fbfcfd}td{overflow-wrap:anywhere}td:last-child,th:last-child{text-align:right}table tr:last-child td{border-bottom:0}.app-shell{display:grid;grid-template-columns:238px 1fr;min-height:100vh}.sidebar{position:sticky;top:0;display:flex;flex-direction:column;height:100vh;background:white;border-right:1px solid var(--line);padding:30px 18px 20px}.brand{display:flex;align-items:center;color:#273b40;font-size:24px;font-weight:700;letter-spacing:-1px;padding:0 12px;gap:9px}.brand:hover{color:#273b40}.brand-dot{color:#459285;margin-left:-8px}.brand-mark{width:28px;height:28px;border-radius:9px;background:#216f65;color:white;display:inline-flex;justify-content:center;align-items:center;font:italic 24px Georgia,serif;letter-spacing:0}.site-switch{display:flex;gap:10px;align-items:center;padding:15px 11px;margin:30px 0 22px;border:1px solid var(--line);border-radius:10px;color:#425258;font-size:12px;font-weight:600}.site-switch>span:nth-child(2){flex:1;min-width:0;overflow-wrap:anywhere}.site-switch small{display:block;font-size:10px;font-weight:400;margin-top:6px}.site-avatar{display:flex;align-items:center;justify-content:center;width:30px;height:30px;flex-shrink:0;border-radius:8px;background:#edf4f2;color:#4a766e;font-size:12px}.chevron{color:#66777e}.sidebar nav{display:flex;flex-direction:column;gap:6px}.sidebar nav a{display:flex;align-items:center;gap:12px;padding:13px 14px;border-radius:8px;color:#7a868d;font-weight:500}.sidebar nav a:hover{background:#f7f9f9;color:#3b5f58}.sidebar nav a[aria-current]{background:#edf5f2;color:var(--accent);font-weight:650}.nav-count{margin-left:auto;font-size:11px;background:#dcece6;padding:2px 6px;border-radius:5px}.sidebar-foot{display:flex;align-items:center;gap:9px;margin-top:auto;border-top:1px solid var(--line);padding:20px 8px 0;font-size:12px}.sidebar-foot small{display:block;font-size:10px;margin-top:4px}.user-avatar{display:flex;justify-content:center;align-items:center;width:29px;height:29px;border-radius:50%;color:#6e7d82;background:#eff2f4;font-size:11px}.sidebar-foot form{margin-left:auto}.logout{min-height:30px;background:transparent;color:#66777e;padding:0 5px;font-size:21px}.logout:hover{background:#f3f6f6;color:#52686a}.workspace{min-width:0}.topbar{height:72px;border-bottom:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;padding:0 46px;color:#819097;font-size:12px;background:#ffffffb0}.public-link{display:flex;align-items:center;gap:9px;color:#62757a}.public-link svg{width:14px;height:14px}.workspace main{max-width:1160px;margin:0 auto;padding:44px 46px 48px;min-height:calc(100vh - 130px)}.workspace-foot{display:flex;justify-content:space-between;padding:10px 46px 20px;color:#a4aeb3;font-size:11px}.heading-row{display:flex;align-items:center;justify-content:space-between;gap:20px;margin-bottom:30px}.heading-row p{margin:0;color:#66777e;font-size:13px}.eyebrow{font-size:11px;color:#8b999e;letter-spacing:.14em;margin:0 0 10px}.surface,section{background:white;border:1px solid var(--line);border-radius:12px}.surface{overflow:hidden}section{padding:24px;margin:20px 0}.surface-head{display:flex;align-items:center;justify-content:space-between;padding:18px 22px;gap:20px;border-bottom:1px solid var(--line)}.surface-head h2{font-size:14px;margin:0;font-weight:600}.surface-head h2 small{font-weight:400;margin-left:8px}.search-box{position:relative;max-width:240px;width:100%}.search-box svg{position:absolute;left:12px;top:10px;width:17px;height:17px;color:#a2afb5}.search-box input{width:100%;padding:9px 12px 9px 37px;font-size:12px;background:#fbfcfd;border-color:#e9edf0}.article-title{color:#33454c;font-weight:600;font-size:14px;display:inline-flex;align-items:center;gap:12px}.article-icon{display:flex;align-items:center;justify-content:center;width:34px;height:40px;flex-shrink:0;background:#f0f5f3;border-radius:7px;color:#69958a}.article-excerpt{display:block;font-size:11px;color:#66777e;font-weight:400;margin-top:5px;max-width:460px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.article-row:hover{background:#fcfdfd}.article-row td{padding-top:22px;padding-bottom:22px}.article-row .type-label{font-size:12px;color:#66777e;white-space:nowrap}.pill{display:inline-flex;align-items:center;gap:6px;background:#eef5f1;color:#316851;font-size:11px;padding:5px 9px;border-radius:6px;white-space:nowrap}.pill::before{content:"";width:5px;height:5px;border-radius:50%;background:currentColor}.pill.pending{color:#816329;background:#fbf6e9}.pill.failed{color:#b26464;background:#fcf0ef}.pill.neutral{color:#657880;background:#f2f5f7}.info-strip{display:flex;align-items:center;gap:13px;background:#edf5f2;border:1px solid #dceae4;border-radius:9px;padding:14px 18px;font-size:12px;color:#557b6e;margin-bottom:26px}.info-strip a{font-weight:600;margin-left:auto;white-space:nowrap}.empty{padding:55px 24px;text-align:center;color:#66777e}.empty h2{color:#53686d;font-size:17px}.section-label{margin:28px 0 15px;display:flex;align-items:center;gap:10px;font-size:13px;font-weight:600}.section-label small{font-weight:400}.review-card{padding:23px 26px;margin:12px 0}.review-top{display:flex;justify-content:space-between;align-items:flex-start;gap:20px}.review-top h3{font-size:16px;margin-top:2px}.review-meta{font-size:11px;color:#66777e;margin:8px 0}.review-meta span+span::before{content:"·";padding:0 8px}.review-actions{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:20px}.review-actions form{display:inline-flex}.review-actions .edit-link{font-size:12px;color:#66777e;margin-right:auto}.technical{border-top:1px solid #eef1f3;padding-top:13px;margin-top:20px;font-size:11px}.technical summary{font-size:11px}.technical p{margin:8px 0}.validation{font-size:12px}.validation li{line-height:1.8}.steps{display:flex;align-items:center;gap:14px;margin-bottom:30px;font-size:12px;color:#66777e}.steps span{display:flex;align-items:center;gap:7px}.steps b{display:inline-flex;justify-content:center;align-items:center;width:22px;height:22px;background:#e7f0ec;border-radius:50%;color:#5d8b7d;font-size:10px}.steps i{height:1px;width:28px;background:#dfe6e6}.back-link{display:inline-flex;align-items:center;gap:5px;color:#7b8d92;font-size:12px;margin-bottom:20px}.back-link svg{width:14px;height:14px}.editor-layout{display:grid;grid-template-columns:minmax(0,1fr) 210px;gap:24px}.editor-paper{background:white;border:1px solid var(--line);border-radius:12px;overflow:hidden}.editor-title-label{padding:28px 30px 14px;color:#66777e;font-size:11px;gap:8px}.editor-title{font-size:25px;font-weight:600;letter-spacing:-.02em;padding:0;border:0;border-radius:0;width:100%;box-shadow:none!important}.editor-title:focus{border:0}.editor-toolbar{padding:10px 24px;border-top:1px solid #f0f2f4;border-bottom:1px solid #edf0f2;display:flex;align-items:center;gap:3px}.editor-toolbar button{color:#71848b;background:transparent;min-height:30px;min-width:32px;font-size:12px;padding:5px 9px;border-radius:5px}.editor-toolbar button:hover{background:#edf4f1;color:var(--accent)}.editor-toolbar small{margin-left:auto;font-size:10px}.editor-body-label{display:block;font-size:11px;color:#66777e;padding:22px 30px 0}.editor-body{display:block;resize:vertical;min-height:390px;width:100%;padding:14px 30px 28px;border:0;border-radius:0;font-size:14px;line-height:2.05;box-shadow:none!important;tab-size:2}.editor-bottom{display:flex;align-items:center;justify-content:space-between;gap:10px;border-top:1px solid #eef1f3;padding:13px 30px;font-size:11px;color:#66777e}.editor-aside{padding-top:8px}.editor-aside h2{font-size:13px;margin-bottom:14px}.editor-aside p{font-size:12px;color:#66777e;line-height:1.9}.editor-aside .rule{height:1px;background:var(--line);margin:25px 0}.editor-aside label{font-size:11px;color:#66777e}.editor-aside input{font-size:12px;width:100%}.editor-submit{width:100%;white-space:normal;font-size:12px;line-height:1.7;margin-top:18px}.editor-submit:disabled{cursor:default}.editor-submit:disabled:hover{background:var(--accent)}[data-editor][aria-busy="true"] .editor-submit{cursor:wait}.save-shortcut{display:block;text-align:center;font-size:10px;margin-top:10px}.editor-title:focus-visible,.editor-body:focus-visible{outline:2px solid #65a499;outline-offset:-3px}.status-message{font-size:12px;margin:12px 0 0;line-height:1.8;color:#9a6056}.settings-form{display:flex;align-items:end;gap:14px;flex-wrap:wrap}.settings-form label:first-child{flex:1;min-width:200px}.settings-form input{width:100%}.settings-section{margin:16px 0 26px}.settings-section>p{color:#85969d;font-size:12px}.settings-table{font-size:12px;margin:18px -4px}.settings-table td{padding:14px 6px}.settings-table button{font-size:11px;min-height:30px;padding:6px 10px}.center-page{max-width:750px;margin:90px auto;padding:0 24px}.center-page>.brand{padding:0;margin-bottom:55px}.center-page section{padding:40px}.center-page h1{font-size:28px}.center-page p{color:#66777e}.site-grid{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:25px}.site-card{padding:25px;display:block;background:white;border:1px solid var(--line);border-radius:12px;color:#39565a}.site-card:hover{border-color:#a7c7bd;box-shadow:0 5px 20px #2a574708}.site-card h2{font-size:18px}.site-card small{display:block;margin-top:15px}.error-panel{border-color:#ecdcd2;background:#fdfaf7}.office-shell{display:flex;flex-direction:column;gap:12px}.office-frame{width:100%;height:75vh;min-height:540px;border:1px solid var(--line);border-radius:12px;background:white}.heading-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.pub-meta-panel{margin:0;padding:14px 30px;border-top:1px solid #f0f2f4;background:#fafcfd}.pub-meta-panel>summary{font-size:12px;font-weight:600;color:#3d555b;display:flex;align-items:center;gap:8px}.pub-meta-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:14px}.pub-meta-grid label{font-size:11px;color:#5a6d74;gap:5px}.pub-meta-grid input,.pub-meta-grid select,.pub-meta-grid textarea{font-size:12px;padding:8px 10px;width:100%}.pub-span-2{grid-column:1/-1}.compare-shell{display:flex;flex-direction:column;gap:16px}.compare-toolbar{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap}.compare-viewport{display:flex;gap:8px;flex-wrap:wrap}.compare-viewport button[aria-pressed="true"]{background:#edf5f2;color:var(--accent);border-color:#9fc6bc}.compare-digest{font-size:12px;color:var(--muted)}.compare-grid{display:grid;grid-template-columns:1fr 1fr;gap:18px;align-items:start}.compare-pane{margin:0;padding:0;overflow:hidden}.compare-pane-head{display:flex;align-items:end;gap:10px;padding:14px 16px;border-bottom:1px solid var(--line);background:#fbfcfd}.compare-picker{flex:1;min-width:0;font-size:11px;color:#5a6d74;gap:5px}.compare-picker select{width:100%;font-size:12px;padding:8px 10px}.compare-frame-wrap{background:#eef2f4;padding:12px;display:flex;justify-content:center}.compare-frame{width:100%;height:72vh;min-height:520px;border:1px solid var(--line);border-radius:8px;background:white;transition:width .2s ease}.compare-frame-wrap[data-viewport-stage="tablet"] .compare-frame{width:min(100%,820px)}.compare-frame-wrap[data-viewport-stage="mobile"] .compare-frame{width:min(100%,390px)}.compare-matrix{margin-top:8px}.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}[hidden]{display:none!important}
@media(min-width:1500px){.workspace main{padding-top:54px}.article-row td{padding-top:26px;padding-bottom:26px}}@media(max-width:1050px){.app-shell{grid-template-columns:205px 1fr}.sidebar{padding:28px 12px 18px}.topbar{padding:0 28px}.workspace main{padding:32px 28px}.workspace-foot{padding-left:28px;padding-right:28px}.editor-layout{grid-template-columns:1fr}.editor-aside{display:grid;grid-template-columns:1fr 1fr;gap:20px}.editor-aside .rule{display:none}.editor-aside .save-group{grid-column:2;grid-row:1/3}.editor-aside p{margin:0}.compare-grid{grid-template-columns:1fr}}@media(max-width:720px){.app-shell{display:block}.sidebar{height:auto;position:static;padding:16px 20px 0;border-right:0;border-bottom:1px solid var(--line)}.brand{padding:0;font-size:23px}.site-switch,.sidebar-foot{display:none}.sidebar nav{flex-direction:row;margin-top:20px;gap:15px;overflow:auto}.sidebar nav a{border-radius:0;padding:12px 0;gap:7px;white-space:nowrap;font-size:12px;border-bottom:2px solid transparent}.sidebar nav a[aria-current]{background:transparent;border-bottom-color:var(--accent)}.sidebar nav a svg{width:16px;height:16px}.topbar{height:49px;padding:0 20px;font-size:10px}.workspace main{padding:28px 20px 35px;min-height:calc(100vh - 230px)}h1{font-size:25px}.heading-row{gap:12px;margin-bottom:24px}.heading-row p{font-size:11px}.heading-row .button{font-size:12px;padding:10px 12px}.heading-row .button svg{width:15px;height:15px}.surface-head{padding:16px}.search-box{max-width:155px}.article-row td{padding:18px 15px}.article-row .type-label,th.type-label{display:none}.article-title{font-size:12px;gap:9px}.article-icon{width:27px;height:35px}.article-excerpt{max-width:180px;font-size:10px}.pill{font-size:10px;padding:5px 7px}.info-strip{align-items:flex-start;font-size:11px;padding:12px;gap:10px}.info-strip a{margin-left:0}.workspace-foot{padding-left:20px;padding-right:20px}.review-card{padding:20px 18px}.review-top{gap:10px}.review-top h3{font-size:14px}.review-actions button,.review-actions .button{font-size:12px}.editor-title-label{padding:24px 20px 14px}.editor-title{font-size:22px}.editor-toolbar{padding:8px 14px}.editor-toolbar small{font-size:9px}.editor-body-label{padding:18px 20px 0}.editor-body{padding:12px 20px 24px;min-height:330px}.editor-bottom{padding:13px 20px}.editor-aside{display:block}.editor-aside>p,.editor-aside>h2{display:none}.editor-aside .save-group{padding:18px 0}.editor-submit{font-size:13px}.save-shortcut{display:none}.site-grid{grid-template-columns:1fr}.center-page{margin-top:40px}.center-page section{padding:28px}.steps{gap:8px;font-size:11px}.steps i{width:14px}.settings-form{align-items:stretch;flex-direction:column}.settings-table code{font-size:10px}.settings-section{padding:20px}.pub-meta-panel{padding:14px 20px}.pub-meta-grid{grid-template-columns:1fr}}
`;

/** Small progressive enhancement: all output is server-rendered, never untrusted HTML. */
export const SCRIPT=String.raw`
const messages={site_or_authority_changed:'他の変更が保存されたか、権限が変更されました。入力をコピーしてから画面を更新してください。',invalid_identity_token:'サインインを確認できません。入力をコピーしてから再度サインインしてください。',login_required:'サインインを確認できません。入力をコピーしてから再度サインインしてください。',permission_denied:'この操作を行う権限がありません。',no_content_changes:'原稿に変更がありません。',request_too_large:'原稿が長すぎます。本文を短くしてから保存してください。',invalid_editor_content:'タイトル・本文・出版物メタデータの入力内容を確認してください。',source_unavailable:'原稿を読み込めませんでした。しばらくしてからもう一度お試しください。'};
async function post(url,csrf,value){const response=await fetch(url,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},body:JSON.stringify(value)});const data=await response.json();if(!response.ok)throw new Error(messages[data.error]||(response.status===401?'再度サインインしてください。':response.status===409?'他の変更が保存されました。画面を更新して確認してください。':'操作を完了できませんでした。時間をおいてやり直してください。'));return data;}
const search=document.querySelector('[data-search]');if(search){const rows=[...document.querySelectorAll('[data-article]')].map(row=>({row,text:(row.dataset.article||'').toLocaleLowerCase()}));const empty=document.querySelector('[data-no-results]');search.addEventListener('input',()=>{const q=search.value.toLocaleLowerCase();let count=0;for(const item of rows){const hidden=!item.text.includes(q);item.row.hidden=hidden;if(!hidden)count++;}if(empty)empty.hidden=count!==0;});}
for(const button of document.querySelectorAll('[data-preview]'))button.addEventListener('click',async()=>{const status=button.closest('section').querySelector('[data-status]');const tab=window.open('about:blank','_blank');if(tab)tab.opener=null;button.disabled=true;status.textContent='プレビューを開いています…';try{const data=await post(button.dataset.preview,button.dataset.csrf,{});if(tab)tab.location.replace(data.url);else{const link=document.createElement('a');link.href=data.url;link.target='_blank';link.rel='noreferrer';link.textContent='プレビューを表示';status.replaceChildren(link);}if(tab)status.textContent='プレビューを開きました。';}catch(e){if(tab)tab.close();status.textContent=e.message;}finally{button.disabled=false;}});
for(const button of document.querySelectorAll('[data-rebuild]'))button.addEventListener('click',async()=>{const status=button.closest('section').querySelector('[data-status]');button.disabled=true;status.textContent='プレビューを準備しています…';try{await post(button.dataset.rebuild,button.dataset.csrf,{proposalId:button.dataset.proposal,operationId:crypto.randomUUID(),revision:Number(button.dataset.revision)});location.reload();}catch(e){status.textContent=e.message;button.disabled=false;}});
const editor=document.querySelector('[data-editor]');
if(editor){
  const text=editor.elements.body,title=editor.elements.title,status=editor.querySelector('[data-editor-status]'),state=editor.querySelector('[data-save-state]'),counter=editor.querySelector('[data-counter]'),button=editor.querySelector('[type=submit]');
  const pubPanel=editor.querySelector('[data-pub-panel]');
  const pubFields=pubPanel?[...pubPanel.querySelectorAll('[data-pub-field]')]:[];
  const pubJsons=pubPanel?[...pubPanel.querySelectorAll('[data-pub-json]')]:[];
  const readPub=()=>{
    if(!pubPanel)return{ok:true,changed:false,value:undefined};
    const obj={};const cta={};
    for(const el of pubFields){
      const key=el.dataset.pubField,val=el.value.trim();
      if(!val)continue;
      if(key.startsWith('primary_cta.'))cta[key.slice(12)]=val;
      else obj[key]=val;
    }
    if(Object.keys(cta).length)obj.primary_cta=cta;
    for(const el of pubJsons){
      const key=el.dataset.pubJson,raw=el.value.trim();
      if(!raw)continue;
      try{const parsed=JSON.parse(raw);if(!Array.isArray(parsed))return{ok:false,error:key+' は JSON 配列で入力してください。'};obj[key]=parsed;}
      catch{return{ok:false,error:key+' の JSON 形式を確認してください。'};}
    }
    const val=Object.keys(obj).length?obj:null;
    const serialized=val?JSON.stringify(val):'';
    return{ok:true,changed:serialized!==initialPub,value:val,serialized};
  };
  let initialPub='';
  if(pubPanel){const snap=readPub();initialPub=snap.ok?(snap.serialized||''):'';}
  counter.textContent=text.value.length.toLocaleString()+' 文字';
  if(button){
    const initial={title:title.value.trim(),body:text.value},initialState=state.textContent;
    const heading=text.dataset.titleHeading?JSON.parse(text.dataset.titleHeading):null;
    const tools=[...editor.querySelectorAll('[data-insert]')];
    let dirty=false,saving=false;
    const update=()=>{const pubState=readPub();dirty=title.value.trim()!==initial.title||text.value!==initial.body||!pubState.ok||pubState.changed;state.textContent=dirty?'未保存の変更':initialState;counter.textContent=text.value.length.toLocaleString()+' 文字';button.disabled=saving||!dirty;};
    const setSaving=value=>{saving=value;editor.setAttribute('aria-busy',String(value));title.readOnly=value;text.readOnly=value;for(const tool of tools)tool.disabled=value;button.disabled=value||!dirty;};
    editor.addEventListener('input',()=>{if(saving)return;status.textContent='';update();});
    editor.addEventListener('change',()=>{if(saving)return;status.textContent='';update();});
    for(const tool of tools)tool.addEventListener('click',()=>{if(saving)return;const templates={heading:['## ',''],bold:['**','**'],list:['- ',''],link:['[','](https://)']};const [a,b]=templates[tool.dataset.insert];const start=text.selectionStart,end=text.selectionEnd;const selection=text.value.slice(start,end);text.setRangeText(a+selection+b,start,end,'select');text.focus();status.textContent='';update();});
    window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});
    editor.addEventListener('submit',async event=>{
      event.preventDefault();if(saving||!editor.reportValidity())return;
      if(!dirty){status.textContent='変更はありません。';return;}
      const pubState=readPub();
      if(!pubState.ok){status.textContent=pubState.error;return;}
      const value=Object.fromEntries(new FormData(editor));value.revision=Number(value.revision);delete value.csrf;
      if(pubState.changed)value.publication=pubState.value;
      if(heading)value.body=heading.prefix+title.value.trim()+heading.suffix+(!heading.suffix.includes('\n')&&text.value?'\n\n':'')+text.value;
      setSaving(true);state.textContent='保存しています…';status.textContent='';
      try{const data=await post(editor.action,editor.elements.csrf.value,value);dirty=false;location.assign(editor.dataset.review+'#proposal-'+data.proposal_id);}
      catch(e){setSaving(false);status.textContent=e.message;state.textContent=e.message===messages.no_content_changes?'変更はありません':'保存できませんでした';}
    });
    document.addEventListener('keydown',event=>{if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='s'){event.preventDefault();editor.requestSubmit();}});
    update();
  }
}
const compareRoot=document.querySelector('[data-compare-root]');
if(compareRoot){
  for(const sel of compareRoot.querySelectorAll('[data-compare-select]')){
    sel.addEventListener('change',()=>{
      const pane=sel.dataset.compareSelect,url=sel.value;
      if(!/^https:\/\//.test(url))return;
      const frame=compareRoot.querySelector('[data-compare-frame="'+pane+'"]');
      const open=compareRoot.querySelector('[data-compare-open="'+pane+'"]');
      if(frame)frame.setAttribute('src',url);
      if(open)open.setAttribute('href',url);
    });
  }
  const stage=compareRoot.querySelector('[data-viewport-stage]');
  const vpBtns=[...compareRoot.querySelectorAll('[data-viewport]')];
  for(const btn of vpBtns){
    btn.addEventListener('click',()=>{
      if(stage)stage.dataset.viewportStage=btn.dataset.viewport;
      for(const other of vpBtns)other.setAttribute('aria-pressed',String(other===btn));
    });
  }
}
const building=document.querySelector('[data-building]');if(building){let attempts=0;const initial=building.dataset.building;const check=async()=>{try{const response=await fetch(building.dataset.poll,{credentials:'same-origin'});if(!response.ok)return;const data=await response.json();const state=data.proposals.map(p=>p.id+':'+p.build_status).join(',');if(state!==initial){location.reload();return;}if(++attempts<40)setTimeout(check,3000);}catch{}};setTimeout(check,3000);}
const office=document.querySelector('[data-office-editor]');
if(office){
  const status=office.querySelector('[data-office-status]'),csrf=office.querySelector('input[name=csrf]').value;
  const toBase64=buf=>{const bytes=new Uint8Array(buf);let bin='';for(let i=0;i<bytes.length;i+=0x8000)bin+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return btoa(bin);};
  const sha384Sri=async buf=>'sha384-'+toBase64(await crypto.subtle.digest('SHA-384',buf));
  const frame=office.querySelector('iframe');
  const expectedVersion=office.dataset.ibisExpectedVersion||'';
  const expectedManifestSha384=office.dataset.expectedManifestSha384||'';
  const expectedWasmSha256=(office.dataset.expectedWasmSha256||'').toLowerCase();
  const handoffMode=office.dataset.handoffMode||'url';
  const hasDigestPin=Boolean(expectedManifestSha384||expectedWasmSha256);
  const requiresAttestation=Boolean(expectedVersion||hasDigestPin);
  let saving=false,channelPort=null,channelSeq=0,attestationBlocked=false,attestationVerified=!requiresAttestation,documentLoaded=false;
  const checkAttestation=(att,allowPendingDigest)=>{
    if(!requiresAttestation)return{ok:true,readyToLoad:true};
    if(!att||typeof att!=='object')return{ok:false,readyToLoad:false,reason:'ビューアのアテステーション情報が不足しています。'};
    if(expectedVersion&&att.version!==expectedVersion)return{ok:false,readyToLoad:false,reason:'soraneDocs / ibisOffice のバージョンが想定と一致しません。'};
    if(expectedManifestSha384){
      if(att.manifestSha384===undefined){if(!allowPendingDigest)return{ok:false,readyToLoad:false,reason:'マニフェスト SHA-384 が確認できません。'};return{ok:true,readyToLoad:false};}
      if(att.manifestSha384!==expectedManifestSha384)return{ok:false,readyToLoad:false,reason:'マニフェスト SHA-384 が想定と一致しません。'};
    }
    if(expectedWasmSha256){
      if(att.wasmSha256===undefined){if(!allowPendingDigest)return{ok:false,readyToLoad:false,reason:'WASM SHA-256 が確認できません。'};return{ok:true,readyToLoad:false};}
      if(String(att.wasmSha256).toLowerCase()!==expectedWasmSha256)return{ok:false,readyToLoad:false,reason:'WASM SHA-256 が想定と一致しません。'};
    }
    return{ok:true,readyToLoad:true};
  };
  const blockAttestation=reason=>{attestationBlocked=true;attestationVerified=false;status.textContent=(reason||'ビューアの真正性検証に失敗しました。')+' 文書の受け渡しと保存を遮断しました。';};
  const saveBytes=async(buf,claimedSha384)=>{
    if(saving||attestationBlocked)return false;
    if(!attestationVerified){blockAttestation('ビューアの真正性検証が完了していません。');return false;}
    if(!(buf instanceof ArrayBuffer)&&!ArrayBuffer.isView(buf)){status.textContent='保存する文書データを読み取れませんでした。';return false;}
    saving=true;status.textContent='変更案として保存しています…';
    try{
      const raw=buf instanceof ArrayBuffer?buf:buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength);
      const outputSha384=await sha384Sri(raw);
      if(typeof claimedSha384==='string'&&claimedSha384&&claimedSha384!==outputSha384){
        throw new Error('保存データの SHA-384 整合性が一致しないため遮断しました。');
      }
      const data=await post(office.dataset.action,csrf,{operationId:office.dataset.operationId,revision:Number(office.dataset.revision),proposalId:office.dataset.proposalId,path:office.dataset.path,base64:toBase64(raw),outputSha384});
      location.assign(office.dataset.review+'#proposal-'+data.proposal_id);
      return true;
    }catch(e){saving=false;status.textContent=e.message;return false;}
  };
  const sendVerifiedDocument=async port=>{
    if(documentLoaded||attestationBlocked||!attestationVerified)return;
    documentLoaded=true;
    try{
      const res=await fetch(office.dataset.blobUrl,{credentials:'same-origin',redirect:'error'});
      if(!res.ok)throw new Error('文書データの取得に失敗しました');
      const buf=await res.arrayBuffer();
      const inputSha384=await sha384Sri(buf);
      const expectedHeader=res.headers.get('X-Sorane-Blob-SHA384');
      if(expectedHeader&&inputSha384!==expectedHeader)throw new Error('文書データの SHA-384 整合性が一致しません');
      port.postMessage({id:++channelSeq,method:'load',params:{name:office.dataset.fileName||office.dataset.path,bytes:buf,version:office.dataset.revision||'1',inputSha384}},[buf]);
    }catch(e){documentLoaded=false;status.textContent=e instanceof Error?e.message:String(e);}
  };
  const connectChannel=async()=>{
    if(channelPort||attestationBlocked||!frame||!frame.contentWindow||!office.dataset.blobUrl||typeof MessageChannel==='undefined')return;
    const ch=new MessageChannel();channelPort=ch.port1;
    ch.port1.onmessage=async ev=>{
      const m=ev.data;if(!m||typeof m!=='object')return;
      if(m.type==='error'){blockAttestation(m.message);return;}
      if(m.type==='ready'){
        const chk=checkAttestation(m.attestation||(m.version?{product:'soraneDocs',version:m.version}:undefined),true);
        if(!chk.ok){blockAttestation(chk.reason);return;}
        if(chk.readyToLoad){attestationVerified=true;await sendVerifiedDocument(ch.port1);}
        return;
      }
      if(m.event&&typeof m.event==='object'){
        const evObj=m.event;
        if(evObj.type==='ready'){
          const chk=checkAttestation(evObj.attestation,false);
          if(!chk.ok){blockAttestation(chk.reason);return;}
          attestationVerified=true;
          await sendVerifiedDocument(ch.port1);
        }else if(evObj.type==='closeRequested'){if(!saving)location.assign(office.dataset.back);}
        else if(evObj.type==='download'&&evObj.bytes){await saveBytes(evObj.bytes,evObj.outputSha384);}
        else if(evObj.type==='error'&&evObj.message){status.textContent=evObj.message;}
        return;
      }
      if(m.method==='saveFile'&&typeof m.id==='number'&&m.params&&m.params.bytes){
        const ok=await saveBytes(m.params.bytes,m.params.outputSha384);
        ch.port1.postMessage({id:m.id,result:ok?{ok:true,version:String(Number(office.dataset.revision||'0')+1)}:{ok:false,reason:'other',message:status.textContent||'保存できませんでした'}});
      }
    };
    ch.port1.start?.();
    const attestationPin={};
    if(expectedVersion)attestationPin.expectedVersion=expectedVersion;
    if(expectedManifestSha384)attestationPin.expectedManifestSha384=expectedManifestSha384;
    if(expectedWasmSha256)attestationPin.expectedWasmSha256=expectedWasmSha256;
    const connectMsg={source:'ibisoffice-host',type:'connect',protocol:1,capabilities:['saveFile'],options:{ui:{closeButton:true,downloadButton:true}}};
    if(Object.keys(attestationPin).length)connectMsg.attestationPin=attestationPin;
    frame.contentWindow.postMessage(connectMsg,office.dataset.ibisOrigin,[ch.port2]);
  };
  window.addEventListener('message',async event=>{
    if(!frame||event.source!==frame.contentWindow||event.origin!==office.dataset.ibisOrigin)return;
    const msg=event.data;
    if(!msg||msg.source!=='ibisoffice')return;
    const msgAtt=msg.attestation||(typeof msg.version==='string'?{product:'soraneDocs',version:msg.version}:undefined);
    if(msg.type==='hello'){
      if(requiresAttestation){
        const chk=checkAttestation(msgAtt,handoffMode==='channel');
        if(!chk.ok){blockAttestation(chk.reason);return;}
        if(handoffMode!=='channel'&&chk.readyToLoad)attestationVerified=true;
      }
      if(handoffMode==='channel'){await connectChannel();}
      return;
    }
    if(msg.type==='close'){if(!saving)location.assign(office.dataset.back);return;}
    if(msg.type==='download'){
      if(handoffMode==='channel'){blockAttestation('チャネル外からの保存要求を遮断しました。');return;}
      if(requiresAttestation&&!attestationVerified){
        const chk=checkAttestation(msgAtt,false);
        if(!chk.ok){blockAttestation(chk.reason);return;}
        attestationVerified=true;
      }
      await saveBytes(msg.bytes,msg.outputSha384);
    }
  });
}
`;
