import test from 'node:test';
import assert from 'node:assert/strict';
import {bankDate,parseBankSheet} from '../public/assets/js/import-parsers.js';
test('아이엠뱅크 날짜·비고·메모·합계 제외',async()=>{
 const h=['NO','거래일시','거래종류','출금금액','입금금액','거래후잔액','비고','메모'];
 const r=await parseBankSheet([['거래내역조회'],['조회기간 안내'],h,['1','2026-11-30 [14:49:14]','인터넷','0','1,000','5,000','예시거래처','입금 메모'],h,['2','2026-11-29 [09:00:01]','자동이체','200','0','4,000','전기요금','수수료: 0원'],['합계','','','200','1000']]);
 assert.equal(r.rows.length,2);assert.equal(r.rows[0].transaction_at,'2026-11-30T05:49:14.000Z');assert.equal(r.rows[0].counterparty,'예시거래처');assert.equal(r.rows[0].bank_summary,'인터넷');assert.equal(r.rows[0].memo,'입금 메모');assert.equal(r.rows[0].balance,5000);assert.equal(r.summary.inflow,1000);assert.equal(r.summary.outflow,200);assert.equal(r.summary.excluded,2);
});
test('아이엠뱅크 잘못된 날짜·시각을 거절',()=>{assert.equal(bankDate('2026-02-30 [14:49:14]'),null);assert.equal(bankDate('2026-11-30 [25:00:00]'),null);assert.equal(bankDate('2026-11-30 [14:49:14'),null);});
