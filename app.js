'use strict';
const TOCAI={user:null,profile:null,musicians:[],recoveryEmail:'',resendAt:0,resendTimer:null};
const $=s=>document.querySelector(s), $$=s=>document.querySelectorAll(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function notice(selector,text,type='ok'){const el=$(selector);if(!el)return;el.textContent=text;el.className=`notice ${type}`;}
function errorMessage(error){console.error(error);return error?.message||'Não foi possível concluir. Tente novamente.'}
function cleanCpf(v){return String(v||'').replace(/\D/g,'')}
function cpfValid(cpf){cpf=cleanCpf(cpf);if(cpf.length!==11||/^(\d)\1{10}$/.test(cpf))return false;for(let t=9;t<11;t++){let sum=0;for(let i=0;i<t;i++)sum+=Number(cpf[i])*(t+1-i);let d=(sum*10)%11;if(d===10)d=0;if(d!==Number(cpf[t]))return false}return true}
function cities(v){return String(v||'').split(',').map(x=>x.trim()).filter(Boolean)}
function scrollToId(id){document.getElementById(id)?.scrollIntoView({behavior:'smooth'})}
function toggleForm(type){$$('[data-form]').forEach(x=>x.classList.toggle('active',x.dataset.form===type));$('#formContratante')?.classList.toggle('hidden',type!=='contratante');$('#formMusico')?.classList.toggle('hidden',type!=='musico')}
function updateSession(){const info=$('#sessaoInfo'),btn=$('#btnSessao');if(!info||!btn)return;if(TOCAI.user){info.textContent=`Olá, ${TOCAI.profile?.full_name||TOCAI.user.email}`;btn.textContent='Sair';btn.dataset.action='logout'}else{info.textContent='';btn.textContent='Entrar / Cadastrar';btn.dataset.action='login'}}
async function loadProfile(){if(!TOCAI.user)return null;const {data,error}=await supabaseClient.from('profiles').select('id,user_type,full_name,phone,city').eq('id',TOCAI.user.id).single();if(error)throw error;TOCAI.profile=data;return data}
async function loadSession(){const {data,error}=await supabaseClient.auth.getSession();if(error)throw error;TOCAI.user=data.session?.user||null;if(TOCAI.user)await loadProfile();else TOCAI.profile=null;updateSession()}
async function searchMusicians(){const list=$('#lista');if(list)list.innerHTML='<div class="empty">Buscando músicos...</div>';let q=supabaseClient.from('musician_profiles').select('user_id,artistic_name,musical_style,home_city,service_cities,availability,hourly_rate,bio,photo_url,active').eq('active',true).order('artistic_name');const name=$('#fNome')?.value.trim(),style=$('#fEstilo')?.value,city=$('#fCidade')?.value.trim(),max=Number($('#fValor')?.value)||0;if(name)q=q.ilike('artistic_name',`%${name}%`);if(style)q=q.eq('musical_style',style);if(city)q=q.contains('service_cities',[city]);if(max)q=q.lte('hourly_rate',max);const {data,error}=await q;if(error){list.innerHTML=`<div class="empty">${esc(error.message)}</div>`;return}TOCAI.musicians=data||[];renderMusicians()}
function renderMusicians(){const list=$('#lista'),items=TOCAI.musicians;$('#contador').textContent=`${items.length} resultado(s)`;if(!items.length){list.innerHTML='<div class="empty">Nenhum músico encontrado com esses filtros.</div>';return}list.innerHTML=items.map(m=>`<article class="musician"><div class="photo">${m.photo_url?`<img src="${esc(m.photo_url)}" alt="Foto de ${esc(m.artistic_name)}">`:'<div class="avatar">🎸</div>'}</div><div class="content"><h3>${esc(m.artistic_name)}</h3><div class="style">${esc(m.musical_style)}</div><div class="meta"><span>🏠 ${esc(m.home_city)}</span><span>📍 Atua em: ${esc((m.service_cities||[]).join(', '))}</span><span>📅 ${esc(m.availability)}</span>${m.bio?`<span>ℹ️ ${esc(m.bio)}</span>`:''}</div><div class="price">R$ ${Number(m.hourly_rate).toLocaleString('pt-BR',{minimumFractionDigits:2})}/hora</div><button class="btn small contratar" type="button" data-id="${m.user_id}">Solicitar contratação</button></div></article>`).join('');$$('.contratar').forEach(b=>b.addEventListener('click',()=>openRequest(b.dataset.id)))}
function openRequest(id){if(!TOCAI.user||TOCAI.profile?.user_type!=='contratante'){alert('Entre com uma conta de contratante para solicitar uma contratação.');scrollToId('acesso');return}const m=TOCAI.musicians.find(x=>x.user_id===id);if(!m)return;$('#pMusicoId').value=m.user_id;$('#pValorHora').value=m.hourly_rate;$('#modalTexto').textContent=`Solicitação para ${m.artistic_name}. Valor-base: R$ ${Number(m.hourly_rate).toLocaleString('pt-BR',{minimumFractionDigits:2})} por hora.`;$('#modal').classList.remove('hidden');calcEstimate()}
function calcEstimate(){const h=Math.max(1,Number($('#pHoras')?.value)||1),v=Number($('#pValorHora')?.value)||0;$('#estimativa').textContent=`Estimativa: R$ ${(h*v).toLocaleString('pt-BR',{minimumFractionDigits:2})}`}
async function uploadPhoto(file,userId){if(!file)return null;if(file.size>2*1024*1024)throw new Error('A foto deve ter no máximo 2 MB.');if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('Use uma foto JPG, PNG ou WEBP.');const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[file.type],path=`${userId}/perfil-${Date.now()}.${ext}`;const {error}=await supabaseClient.storage.from('musician-photos').upload(path,file,{cacheControl:'3600',upsert:false,contentType:file.type});if(error)throw error;return supabaseClient.storage.from('musician-photos').getPublicUrl(path).data.publicUrl}
async function savePendingMusician(){const raw=localStorage.getItem('tocai_pending_musician');if(!raw||!TOCAI.user||TOCAI.profile?.user_type!=='musico')return;const p=JSON.parse(raw);let photo=null;if(p.photoData){const r=await fetch(p.photoData),blob=await r.blob();photo=await uploadPhoto(blob,TOCAI.user.id)}const {error}=await supabaseClient.from('musician_profiles').upsert({user_id:TOCAI.user.id,artistic_name:p.name,musical_style:p.style,home_city:p.city,service_cities:p.serviceCities,availability:p.availability,hourly_rate:p.rate,bio:p.bio||null,photo_url:photo,active:true},{onConflict:'user_id'});if(error)throw error;localStorage.removeItem('tocai_pending_musician');await searchMusicians()}
function fileData(file){return new Promise((resolve,reject)=>{if(!file)return resolve(null);const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file)})}
function passwordRedirect(){const folder=location.pathname.substring(0,location.pathname.lastIndexOf('/')+1);return `${location.origin}${folder}redefinir-senha.html`}
async function sendRecovery(email){const {error}=await supabaseClient.auth.resetPasswordForEmail(email,{redirectTo:passwordRedirect()});if(error)throw error;TOCAI.recoveryEmail=email;TOCAI.resendAt=Date.now()+60000;startResendTimer()}
function startResendTimer(){clearInterval(TOCAI.resendTimer);const tick=()=>{const sec=Math.max(0,Math.ceil((TOCAI.resendAt-Date.now())/1000));$('#btnReenviar').disabled=sec>0;$('#reenvioTempo').textContent=sec?`Você poderá reenviar em ${sec}s.`:'Você já pode reenviar o e-mail.';if(!sec)clearInterval(TOCAI.resendTimer)};tick();TOCAI.resendTimer=setInterval(tick,1000)}

$$('[data-go]').forEach(b=>b.addEventListener('click',()=>{scrollToId(b.dataset.go);if(b.dataset.tab)toggleForm(b.dataset.tab)}));
$$('[data-form]').forEach(b=>b.addEventListener('click',()=>toggleForm(b.dataset.form)));
$$('[data-login]').forEach(b=>b.addEventListener('click',()=>{$$('[data-login]').forEach(x=>x.classList.toggle('active',x===b));$('#loginTipo').value=b.dataset.login}));
$('#btnBuscar')?.addEventListener('click',()=>searchMusicians().catch(e=>alert(errorMessage(e))));
$('#btnSessao')?.addEventListener('click',async()=>{if($('#btnSessao').dataset.action==='logout'){await supabaseClient.auth.signOut()}else scrollToId('acesso')});
$('#fechar')?.addEventListener('click',()=>$('#modal').classList.add('hidden'));$('#modal')?.addEventListener('click',e=>{if(e.target.id==='modal')$('#modal').classList.add('hidden')});$('#pHoras')?.addEventListener('input',calcEstimate);
$('#btnEsqueci')?.addEventListener('click',()=>{$('#recuperacaoBox').classList.toggle('hidden');$('#recEmail').value=$('#loginEmail').value.trim()});
$('#cCpf')?.addEventListener('input',e=>{let v=cleanCpf(e.target.value).slice(0,11);v=v.replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d{1,2})$/,'$1-$2');e.target.value=v});

$('#formLogin')?.addEventListener('submit',async e=>{e.preventDefault();try{const {data,error}=await supabaseClient.auth.signInWithPassword({email:$('#loginEmail').value.trim().toLowerCase(),password:$('#loginSenha').value});if(error)throw error;TOCAI.user=data.user;await loadProfile();if(TOCAI.profile.user_type!==$('#loginTipo').value){await supabaseClient.auth.signOut();throw new Error('O tipo de usuário selecionado não corresponde a esta conta.')}await savePendingMusician();notice('#loginMensagem','Login realizado com sucesso.');e.target.reset();updateSession()}catch(err){notice('#loginMensagem',errorMessage(err),'error')}});
$('#formContratante')?.addEventListener('submit',async e=>{e.preventDefault();if(!cpfValid($('#cCpf').value)){notice('#mensagem','Digite um CPF válido.','error');return}try{const {error}=await supabaseClient.auth.signUp({email:$('#cEmail').value.trim().toLowerCase(),password:$('#cSenha').value,options:{emailRedirectTo:location.href.split('#')[0],data:{user_type:'contratante',full_name:$('#cNome').value.trim(),cpf:cleanCpf($('#cCpf').value),phone:$('#cTel').value.trim(),city:$('#cCidade').value.trim()}}});if(error)throw error;e.target.reset();notice('#mensagem','Cadastro criado. Verifique seu e-mail para confirmar a conta.')}catch(err){notice('#mensagem',errorMessage(err),'error')}});
$('#formMusico')?.addEventListener('submit',async e=>{e.preventDefault();try{const file=$('#mFoto').files[0];if(file&&file.size>2*1024*1024)throw new Error('A foto deve ter no máximo 2 MB.');const pending={name:$('#mNome').value.trim(),style:$('#mEstilo').value,city:$('#mCidade').value.trim(),serviceCities:cities($('#mAtuacao').value),availability:$('#mAgenda').value.trim(),rate:Number($('#mValor').value),bio:$('#mBio').value.trim(),photoData:await fileData(file)};localStorage.setItem('tocai_pending_musician',JSON.stringify(pending));const {data,error}=await supabaseClient.auth.signUp({email:$('#mEmail').value.trim().toLowerCase(),password:$('#mSenha').value,options:{emailRedirectTo:location.href.split('#')[0],data:{user_type:'musico',full_name:pending.name,phone:$('#mTel').value.trim(),city:pending.city}}});if(error)throw error;if(data.session){TOCAI.user=data.user;await loadProfile();await savePendingMusician()}e.target.reset();notice('#mensagem','Cadastro criado. Confirme o e-mail e faça login para publicar o perfil.')}catch(err){notice('#mensagem',errorMessage(err),'error')}});
$('#formRecuperacao')?.addEventListener('submit',async e=>{e.preventDefault();try{await sendRecovery($('#recEmail').value.trim().toLowerCase());notice('#recMensagem','Se o e-mail estiver cadastrado, o link de recuperação será enviado.')}catch(err){notice('#recMensagem',errorMessage(err),'error')}});
$('#btnReenviar')?.addEventListener('click',async()=>{if(Date.now()<TOCAI.resendAt)return;try{await sendRecovery(TOCAI.recoveryEmail||$('#recEmail').value.trim().toLowerCase());notice('#recMensagem','Solicitação reenviada. Verifique sua caixa de entrada.')}catch(err){notice('#recMensagem',errorMessage(err),'error')}});
$('#formPedido')?.addEventListener('submit',async e=>{e.preventDefault();try{if(!TOCAI.user||TOCAI.profile?.user_type!=='contratante')throw new Error('Entre como contratante.');const hours=Number($('#pHoras').value),rate=Number($('#pValorHora').value);const {error}=await supabaseClient.from('hiring_requests').insert({contractor_id:TOCAI.user.id,musician_id:$('#pMusicoId').value,event_date:$('#pData').value,duration_hours:hours,event_location:$('#pLocal').value.trim(),estimated_value:hours*rate,message:$('#pMensagem').value.trim()||null,status:'pendente'});if(error)throw error;alert('Solicitação enviada ao músico.');e.target.reset();$('#modal').classList.add('hidden')}catch(err){alert(errorMessage(err))}});
document
  .querySelector("#btnAssinarMusico")
  ?.addEventListener(
    "click",
    async () => {
      const botao =
        document.querySelector(
          "#btnAssinarMusico"
        );

      try {
        if (
          !TOCAI.user ||
          TOCAI.profile?.user_type !== "musico"
        ) {
          notice(
            "#assinaturaMensagem",
            "Entre com uma conta de músico para assinar.",
            "error"
          );

          scrollToId("acesso");
          return;
        }

        botao.disabled = true;
        botao.textContent =
          "Preparando pagamento...";

        notice(
          "#assinaturaMensagem",
          "Aguarde enquanto preparamos a assinatura."
        );

        const {
          data,
          error
        } =
          await supabaseClient.functions.invoke(
            "criar-assinatura",
            {
              body: {}
            }
          );

        if (error) {
          throw error;
        }

        if (data?.error) {
          throw new Error(data.error);
        }

        if (!data?.checkout_url) {
          throw new Error(
            "O Mercado Pago não devolveu o endereço de pagamento."
          );
        }

        window.location.href =
          data.checkout_url;
      } catch (erro) {
        console.error(
          "Erro ao criar assinatura:",
          erro
        );

        notice(
          "#assinaturaMensagem",
          erro?.message ||
            "Não foi possível iniciar a assinatura.",
          "error"
        );

        botao.disabled = false;
        botao.textContent =
          "Assinar por R$ 29,90/mês";
      }
    }
  );
supabaseClient.auth.onAuthStateChange(async(_event,session)=>{TOCAI.user=session?.user||null;if(TOCAI.user){try{await loadProfile();await savePendingMusician()}catch(e){console.error(e)}}else TOCAI.profile=null;updateSession()});
document.addEventListener('DOMContentLoaded',async()=>{try{await loadSession();await savePendingMusician();await searchMusicians()}catch(e){console.error(e);$('#lista').innerHTML='<div class="empty">Não foi possível carregar os músicos.</div>'}});
