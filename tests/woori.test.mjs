import test from 'node:test';
import assert from 'node:assert/strict';
import {parseBankSheet} from '../public/assets/js/import-parsers.js';
test('우리은행 기재내용, 지급, 같은 시각의 잔액 순서와 총 건수 제외',async()=>{
 const head=[['우리은행 거래내역조회'],['계좌번호 : 123-456 예금주 : 시험'],['No.','거래일시','적요','기재내용','지급(원)','입금(원)','거래후 잔액(원)','취급점','메모','수표·어음·증권금액(원)']];
 const data=[[1,'2026.01.02 12:00:00','이체','판매처',0,'2,000','3,000','본점','확인',500],[2,'2026.01.02 12:00:00','출금','구매처',500,0,1000]];
 const a=await parseBankSheet([...head,...data,['','총 2건','','','500원','2,000원']]);
 assert.equal(a.summary.account,'123456');assert.equal(a.summary.total,2);assert.equal(a.summary.outflow,500);assert.equal(a.summary.inflow,2000);assert.equal(a.rows[0].counterparty,'판매처');assert.equal(a.summary.closing,3000);
 assert.equal((await parseBankSheet([...head,...data.reverse()])).summary.closing,3000);
 data[0][6]=400;assert.equal((await parseBankSheet([...head,...data])).summary.closing,null);
});
