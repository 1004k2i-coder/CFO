import test from 'node:test';
import assert from 'node:assert/strict';
import {groupProducts} from '../public/assets/js/product-groups.js';
test('외화대출 중복 방지와 잔액 기준 합계',()=>{
 const loan={product_type:'loan',current_value:10,principal:500};
 const g=groupProducts([loan,{...loan,active:false},{...loan,currency:'USD ',exchange_rate:1300},{product_type:'fx_deposit',currency:'USD',current_value:100},{product_type:'deposit',product_name:'시험대출',current_value:100}]);
 assert.deepEqual([g.fx.length,g.domestic.length,g.loanCount,g.loanTotal,g.suspects.length],[2,2,2,13010,1]);
});
test('환율 누락과 빈 목록',()=>{
 assert.equal(groupProducts([{product_type:'loan',currency:'JPY',current_value:120}]).missing,1);
 assert.equal(groupProducts([]).loanTotal,0);
});
