import {esc,money,isoDate,addDays,openModal,toast} from './utils.js';
const days=(a,b)=>(Date.parse(b)-Date.parse(a))/86400000;
export function forecast(x,from,to){
 const rows=[];
 if(x.cancelled||!Number(x.remaining))return rows;
 const end=x.due&&x.due<to?x.due:to;
 let start=x.asof;
 const [y,m]=start.split('-').map(Number);
 let balance=Number(x.opening),i=0;
 const payments=x.history.filter(h=>h.op==='pay');
 for(let month=m-1;start<end;month++){
   const last=new Date(Date.UTC(y,month+1,0)).getUTCDate();
   const day=new Date(Date.UTC(y,month,Math.min(last,x.payday))).toISOString().slice(0,10);
   const next=x.due&&day>x.due?x.due:day;
   if(next<=start)continue;
   if(next>end)break;
   let sum=0;
   while(i<payments.length&&payments[i].date<=next){
    const p=payments[i++];
    sum+=days(start,p.date)*balance;
    balance-=Number(p.amount);start=p.date;
   }
   sum+=days(start,next)*balance;
   const amount=Math.round(sum*Number(x.rate)/36500);
   if(amount&&next>=from)rows.push({date:next,kind:'예상 이자',amount});
   start=next;
 }
 if(x.due&&x.due>=from&&x.due<=to)rows.push({date:x.due,kind:'만기 잔액',amount:Number(x.remaining)});
 return rows;
}
export async function showLoans(api,companies,id,reload,range){
 const root=document.getElementById('groupLoans');
 if(!root||api.demo)return;
 try{
 const all=id==='all',today=isoDate();
 const data=[];
 for(let page=0;;page++){
   const {data:part,error}=await api.client.from('group_loans').select('*').order('id').range(page*500,page*500+499);
   if(error)throw error;
   data.push(...part);
   if(part.length<500)break;
 }
 data.sort((a,b)=>b.started.localeCompare(a.started));
 const rows=data.filter(x=>all||[x.lender,x.borrower].includes(id));
 const name=k=>esc(companies.find(c=>c.id===k)?.name||'상대 법인');
 const side=x=>all?'양사 간':x.lender===id?'대여':'차입';
 const table=(headers,body)=>'<div class="table-wrap"><table><thead><tr>'+headers.split('|').map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+body.join('')+'</tbody></table></div>';
 const heading=t=>'<div class="panel-header"><h2 class="panel-title">'+t+'</h2></div>';
 if(range){
 const events=rows.flatMap(x=>forecast(x,range.fromDate,range.toDate).map(e=>({...e,x}))).sort((a,b)=>a.date.localeCompare(b.date));
 root.innerHTML=heading('관계회사 원금·이자 예상 일정')+'<p class="panel-sub">조회기간 기준 참고용입니다. 지급 여부는 은행에서 확인하세요. 일반 일정·자금 전망에는 합산하지 않습니다.</p>'+(events.length?table('예정일|계약|구분|지급 법인|입금 법인|예상액',events.map(({date,x,kind,amount})=>`<tr><td>${date}</td><td>${esc(x.ref)}</td><td>${kind}</td><td>${name(x.borrower)}</td><td>${name(x.lender)}</td><td>${money(amount)}</td></tr>`)):'해당 기간 예상 일정이 없습니다.');
 return;
 }
 const sum=k=>rows.reduce((a,x)=>a+(!x.cancelled&&(all||x[k]===id)?Number(x.remaining):0),0);
 const btn=(t,op,key='')=>`<button class="btn btn-soft btn-sm" data-op="${op}" data-key="${key}">${t}</button>`;
 root.innerHTML='<div class="panel-header"><h2 class="panel-title">관계회사 차입금·대여금</h2>'+btn('계약 등록','new')+'</div>'+
 `<div class="info-banner">차입잔액 <b>${money(sum('borrower'))}</b>　 대여잔액 <b>${money(sum('lender'))}</b>　${all?'전체 법인 내부 상계 후 순액 0원':'순차입 '+money(sum('borrower')-sum('lender'))}<br>은행 대출 및 계좌 잔액과 별도 관리합니다. 이자 예상액은 입금·지급 예정에서 확인하세요.</div>`+
 (all&&rows.length?table('법인|관계회사 차입|관계회사 대여|순차입',companies.map(c=>{
   const total=key=>rows.reduce((n,x)=>n+(!x.cancelled&&x[key]===c.id?Number(x.remaining):0),0);
   const debt=total('borrower'),asset=total('lender');
   return '<tr><td>'+name(c.id)+'</td><td>'+money(debt)+'</td><td>'+money(asset)+'</td><td>'+money(debt-asset)+'</td></tr>';
 })): '')+
 table('계약|구분|빌려준 법인|빌린 법인|최초 원금|남은 원금|연이율|만기|관리',rows.map(x=>{
 const open=!x.cancelled&&Number(x.remaining)>0;
 const alert=open&&x.due&&x.due<=addDays(today,30);
 return `<tr><td>${esc(x.ref)}</td><td>${x.cancelled?'취소':open?side(x):'상환 완료'}</td><td>${name(x.lender)}</td><td>${name(x.borrower)}</td><td>${money(x.principal)}</td><td>${x.cancelled?'제외':money(x.remaining)}</td><td>${Number(x.rate)}%</td><td class="${alert?'negative':''}">${x.due||'미정'} ${alert?(x.due<today?'기한 경과':'30일 이내'):''}</td><td>${open?btn('원금 상환','pay',x.id):''}${btn('상세·이력','view',x.id)}</td></tr>`;
 }))+(rows.length?'':'계약 등록을 눌러 한 번만 입력하세요.');
 const field=(label,key,type='text',attrs='required')=>`<label class="field">${label}<input name="${key}" type="${type}" ${attrs}></label>`;
 const select=(label,key)=>`<label class="field">${label}<select name="${key}" required><option value="">법인 선택</option>${companies.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></label>`;
 root.onclick=e=>{
 const b=e.target.closest('[data-op]');if(!b)return;
 const {op,key}=b.dataset,x=rows.find(r=>r.id===key);
 const date=field(op==='new'?'현재 잔액 기준일':'상환일','date','date',`required value="${today}" max="${today}"`);
 const amount=(label,k)=>field(label,k,'number','required min="1" step="1"');
 const title=x?esc(x.ref)+' · '+name(x.lender)+' → '+name(x.borrower)+' · 잔액 '+money(x.remaining):'원화 계약을 한 번만 입력하세요.';
 const body=op==='new'?select('빌려준 법인','lender')+select('빌린 법인','borrower')+field('계약명 또는 고유번호','ref')+field('최초 대여일','started','date','required max="'+today+'"')+amount('최초 원금(원)','principal')+amount('기준일 남은 원금(원)','opening')+date+field('만기일','due','date','')+field('연이율(%)','rate','number','required min="0" max="100" step="0.00001"')+field('매월 이자 지급일','payday','number','required min="1" max="31"')+field('상환 방식','method','text','required value="만기일시상환"')+field('메모','note','text',''):
 op==='pay'?date+amount('이번에 상환한 원금(원)','amount')+field('메모','memo','text',''):
 `<div style="grid-column:1/-1">최초 대여일 ${x.started} · ${esc(x.method)} · 매월 ${x.payday}일 · ${esc(x.note)}
 ${table('일자|처리|금액|메모',x.history.map(h=>`<tr><td>${h.date}</td><td>${({new:'기초잔액',pay:'원금 상환',void:'취소'})[h.op]}</td><td>${money(h.amount)}</td><td>${esc(h.memo)}</td></tr>`))}</div>`+(x.cancelled?'':field('오등록 취소 시 사유 입력','memo'));
 const k=key||crypto.randomUUID();
 const close=openModal({title:op==='new'?'관계회사 계약 등록':op==='pay'?'원금 상환':'계약 상세·이력',body:`<p>${title}</p><p>은행 잔액은 변경되지 않습니다. 예상 이자는 기준일부터 실제 일수 ÷ 365로 계산하며 지급일이 없는 달은 말일을 사용합니다. 만기에는 남은 원금 전액을 가정합니다.</p><form id="groupForm" class="form-grid">${body}${x?.cancelled?'':'<button class="btn '+(op==='view'?'btn-danger':'btn-primary')+'">'+(op==='view'?'계약 전체 취소':'저장')+'</button>'}</form>`});
 document.getElementById('groupForm').onsubmit=async ev=>{
 ev.preventDefault();const form=ev.target;
 const d={op:op==='view'?'void':op,id:k,rev:x?.history.length,date:today,...Object.fromEntries(new FormData(form))};
 if(op==='new'&&(d.lender===d.borrower||+d.opening>+d.principal||d.started>d.date||(d.due&&d.due<d.started)))return toast('법인, 원금, 날짜를 확인하세요.','error');
 if(op==='view'&&!confirm('이 계약 전체를 양쪽 법인 합계에서 제외할까요? 이력은 남습니다.'))return;
 form.querySelector('button').disabled=true;
 try{await api.rpc('group_record',{d});close();await reload();}
 catch(err){toast(err.code==='23505'?'기존 계약과 중복됩니다.':err.message,'error');form.querySelector('button').disabled=false;}
 };
 };
 }catch{root.textContent='관계회사 자료를 불러오지 못했습니다. 2.9.1 SQL 적용과 조회 권한을 확인하세요.';}
}
