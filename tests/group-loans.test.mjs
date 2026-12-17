import {forecast} from '../public/assets/js/group-loans.js';
import test from 'node:test';
import assert from 'node:assert/strict';
test('관계회사 월말과 중도상환, 만기와 취소',()=>{
 const x={asof:'2025-01-31',due:'2025-03-03',payday:31,opening:365000,remaining:182500,rate:10,history:[{op:'pay',date:'2025-02-14',amount:182500}]};
 const get=()=>forecast(x,'2025-01-01','2025-04-01');
 assert.deepEqual(get().map(r=>r.amount),[2100,150,182500]);
 x.cancelled=true;assert.deepEqual(get(),[]);
});
