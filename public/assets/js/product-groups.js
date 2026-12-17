import {productKrwValue} from './finance.js';
export function groupProducts(products){
  const fx=[],domestic=[],suspects=[];
  let loanTotal=0,loanCount=0,missing=0;
  for(const row of products){
    if(row.active===false)continue;
    const p={...row,currency:String(row.currency||'').trim().toUpperCase()||'KRW'};
    const foreign=p.currency!=='KRW';
    (foreign||p.product_type==='fx_deposit'?fx:domestic).push(p);
    if(p.product_type==='loan'){
      loanCount++;
      if(foreign&&!(Number(p.exchange_rate)>0))missing++;
      else loanTotal+=productKrwValue(p);
    }else if(/대출|차입/.test(p.product_name||''))suspects.push(p);
  }
  return {fx,domestic,loanTotal,loanCount,missing,suspects};
}
