import {esc,money,fmtDateTime} from './utils.js';
export async function renderTransferReview(api,companyId){
 const node=document.getElementById('transferReview');if(!node)return;
 node.innerHTML='<h2>내부이체 미대조 점검</h2><p>자료를 불러오는 중입니다.</p>';
 try{
  const [transfers,accounts]=await Promise.all([api.listTransfers(companyId),api.listAccounts(companyId)]);
  const pending=transfers.filter(x=>x.status==='pending'&&(companyId==='all'||x.company_id===companyId)).sort((a,b)=>String(b.occurred_at).localeCompare(String(a.occurred_at)));
  node.innerHTML=`<h2>내부이체 미대조 점검 <span class="small muted">${pending.length}건</span></h2><p>상단에서 선택한 법인의 기존 내부이체 연결 중 대조 대기 항목입니다. 상대 은행자료를 올린 뒤 ‘확인할 거래’의 기존 연결 관리에서 확인하세요. 날짜와 금액을 대조하기 위한 목록이며 새로운 비용으로 더하지 않습니다.</p><div class="table-wrap"><table><thead><tr><th>일시</th><th>금액</th><th>상대 계좌</th></tr></thead><tbody>${pending.map(x=>`<tr><td>${fmtDateTime(x.occurred_at)}</td><td>${money(x.amount)}</td><td>${esc(accounts.find(a=>a.id===x.target_account_id)?.account_name||'미표시·보관된 계좌')}</td></tr>`).join('')||'<tr><td colspan="3">미대조 항목이 없습니다.</td></tr>'}</tbody></table></div>`;
 }catch(e){node.innerHTML='<h2>내부이체 미대조 점검</h2><p class="negative">조회 실패: '+esc(e.message)+'</p>';}
}
