import {bankBalanceNeedsReview} from './balance-freshness.js';
import {expensePie} from './expense-pie.js';
import {esc,money,isoDate,toNumber,toast} from './utils.js';
import {expenseAnalysis} from './actuals.js';
import {productKrwValue} from './finance.js';
export async function renderCfoPanel(api,companyId,data){
 const node=document.getElementById('cfoActuals');if(!node)return;
 const categories=await api.listCategories(companyId);
 node.innerHTML=`<h2>확인완료 거래 지출 분석</h2><p>미확인·내부거래는 지출 분석에서 제외합니다. 현금 입출금 기준이며 회계상 손익과 다를 수 있습니다.</p><div class="filter-bar"><label>연도 <input type="number" id="actualYear" value="${new Date().getFullYear()}" min="2000" max="2199"></label><label>월 <select id="actualMonth"><option value="0">연간</option>${Array.from({length:12},(_,i)=>`<option value="${i+1}">${i+1}월</option>`).join('')}</select></label><label>분류 (Ctrl 키로 다중 선택)<select id="actualCategories" multiple size="3">${categories.filter(c=>c.direction!=='transfer').map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></label><button class="btn btn-secondary" id="loadActuals">분석 조회</button></div><div id="actualResult"></div>`;
 const load=async()=>{const year=Number(node.querySelector('#actualYear').value),month=Number(node.querySelector('#actualMonth').value);if(!Number.isInteger(year)||year<2000||year>2199)return toast('조회 연도를 확인하세요.','warn');const fromDate=year+'-'+String(month||1).padStart(2,'0')+'-01',toDate=month?year+'-'+String(month).padStart(2,'0')+'-'+new Date(year,month,0).getDate():year+'-12-31';
 const selected=[...node.querySelector('#actualCategories').selectedOptions].map(x=>x.value);
 node.querySelector('#loadActuals').disabled=true;
 try{
 const [transactions,plans]=await Promise.all([api.listAllTransactions(companyId,{fromDate,toDate}),api.listMonthlyPlans(companyId,year)]);
 const scoped=transactions.filter(x=>!selected.length||selected.includes(x.category_id));const report=expenseAnalysis(scoped,categories,plans.filter(p=>!month||p.plan_month===month));
 const funds=data.accounts.filter(a=>a.active!==false).reduce((sum,a)=>sum+toNumber(a.current_balance),0)+data.products.filter(p=>p.active!==false&&p.product_type!=='loan').reduce((sum,p)=>sum+productKrwValue(p),0);
 const stale=data.accounts.filter(a=>a.active!==false&&(bankBalanceNeedsReview(a.balance_as_of))).length;
 node.querySelector('#actualResult').innerHTML=`<div class="grid grid-4"><div class="kpi-card"><div class="kpi-label">은행+예금·투자상품 총액</div><div class="kpi-value kpi-money">${money(funds)}</div><div class="small muted">현재 조회 잔액 기준 · 대출 제외</div></div><div class="kpi-card"><div class="kpi-label">확인완료 지출</div><div class="kpi-value kpi-money">${money(report.expense)}</div></div><div class="kpi-card"><div class="kpi-label">확인완료 입금</div><div class="kpi-value kpi-money">${money(report.income)}</div></div><div class="kpi-card"><div class="kpi-label">계획 대비 지출 차이</div><div class="kpi-value kpi-money">${selected.length?'분류 전체 조회 필요':money(report.variance)}</div><div class="small muted">실적 − 계획 · 양수는 초과</div></div></div><div class="info-banner">미확인 거래 ${transactions.filter(t=>t.classification_status!=='reviewed').length}건 · 확인완료 중 분류 누락 ${report.unclassified}건 · 잔액 기준일 30일 초과 또는 미등록 계좌 ${stale}개<br>자료가 미완성인 기간에는 계획 대비 차이를 절감 실적으로 해석하지 마세요. 은행과 상품에 같은 자금을 중복 등록하지 마세요.</div>${expensePie(report.groups)}<div class="table-wrap"><table><thead><tr><th>분류</th><th>확인완료 지출</th><th>비중</th></tr></thead><tbody>${report.groups.map(([name,value])=>`<tr><td>${esc(name)}</td><td>${money(value)}</td><td>${report.expense?(value/report.expense*100).toFixed(1):0}%</td></tr>`).join('')||'<tr><td colspan="3">확인완료 지출이 없습니다.</td></tr>'}</tbody></table></div>`;
 }catch(e){node.querySelector('#actualResult').textContent='분석 조회 실패: '+e.message;}finally{node.querySelector('#loadActuals').disabled=false;}
 };
 node.querySelector('#loadActuals').onclick=load;await load();
}
