import {isoDate,addDays} from './utils.js';
export const BANK_BALANCE_DAYS=30;
export function bankBalanceNeedsReview(value,today=isoDate()){return !value||!Number.isFinite(Date.parse(value))||String(value).slice(0,10)<addDays(today,-BANK_BALANCE_DAYS);}
