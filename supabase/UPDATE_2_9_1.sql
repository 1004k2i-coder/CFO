begin;
create table if not exists public.group_loans(
 id uuid primary key, lender uuid not null references public.companies, borrower uuid not null references public.companies,
 ref text not null check(length(trim(ref))>0), started date not null, asof date not null, due date,
 principal bigint not null check(principal between 1 and 9007199254740991), opening bigint not null, remaining bigint not null,
 rate numeric(8,5) not null check(rate between 0 and 100), payday int not null check(payday between 1 and 31),
 method text, note text, history jsonb not null default '[]', cancelled boolean not null default false,
 check(lender<>borrower and started<=asof and (due is null or due>=started)),
 check(remaining between 0 and opening and opening between 1 and principal)
);
create unique index if not exists group_ref on public.group_loans(lender,borrower,ref) where not cancelled;
alter table public.group_loans enable row level security;
revoke all on public.group_loans from public,anon,authenticated;
grant select on public.group_loans to authenticated;
drop policy if exists group_view on public.group_loans;
create policy group_view on public.group_loans for select to authenticated using(public.device_allowed() and (public.can_view_finance(lender) or public.can_view_finance(borrower)));
create or replace function public.group_record(d jsonb) returns void language plpgsql security definer set search_path='' as $$
declare
 x public.group_loans; op text:=d->>'op'; k uuid:=(d->>'id')::uuid; v bigint; dt date:=(d->>'date')::date;
 today date:=(now() at time zone 'Asia/Seoul')::date; event jsonb;
begin
 if public.device_allowed() is not true then raise exception '기기 승인이 필요합니다.'; end if;
 if op='new' then
  x.lender:=(d->>'lender')::uuid; x.borrower:=(d->>'borrower')::uuid;
 else
  select * into x from public.group_loans where id=k for update;
  if x.id is null or x.cancelled or jsonb_array_length(x.history) is distinct from (d->>'rev')::int then raise exception '목록을 새로고침하세요.'; end if;
 end if;
 if (public.can_manage_finance(x.lender) and public.can_manage_finance(x.borrower)) is not true then raise exception '양쪽 법인의 재무 관리 권한이 필요합니다.'; end if;
 if dt is null or dt>today or dt<x.asof or dt<(x.history->-1->>'date')::date then raise exception '기준일과 최근 처리일 이후부터 오늘까지 입력하세요.'; end if;
 event:=jsonb_build_object('date',dt,'op',op,'by',auth.uid(),'at',now(),'memo',d->>'memo');
 if op='new' then
  v:=(d->>'opening')::bigint;
  insert into public.group_loans(id,lender,borrower,ref,started,asof,due,principal,opening,remaining,rate,payday,method,note,history)
  values(k,x.lender,x.borrower,trim(d->>'ref'),(d->>'started')::date,dt,nullif(d->>'due','')::date,(d->>'principal')::bigint,v,v,(d->>'rate')::numeric,(d->>'payday')::int,d->>'method',d->>'note',jsonb_build_array(event||jsonb_build_object('amount',v)));
 elsif op='pay' then
  v:=(d->>'amount')::bigint;
  if v is null or v<=0 or v>x.remaining then raise exception '상환액은 남은 원금 이내로 입력하세요.'; end if;
  update public.group_loans set remaining=remaining-v,history=history||(event||jsonb_build_object('amount',v)) where id=k;
 elsif op='void' and length(trim(d->>'memo'))>0 then
  update public.group_loans set cancelled=true,history=history||event where id=k;
 else raise exception '처리 유형 또는 취소 사유를 확인하세요.'; end if;
end $$;
revoke all on function public.group_record(jsonb) from public,anon;
grant execute on function public.group_record(jsonb) to authenticated;
create or replace function public.export_finance_backup()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare t text; rows jsonb; data jsonb:='{}';
begin
 if not public.device_allowed() or not public.is_admin() then raise exception '전체 백업은 승인된 관리자 기기에서만 가능합니다.'; end if;
 foreach t in array array['companies','profiles','company_memberships','module_assignments','finance_categories','cash_accounts','import_batches','schedules','bank_transactions','financial_products','monthly_plans','asset_positions','reports','report_versions','approval_steps','audit_logs','internal_transfers','group_loans'] loop
  execute format('select coalesce(jsonb_agg(to_jsonb(t)),''[]''::jsonb) from public.%I t',t) into rows;
  data:=data||jsonb_build_object(t,rows);
 end loop;
 return jsonb_build_object('format','changjin-finance-backup-v2','exported_at',now(),'data',data,
 'note','업무 데이터 백업입니다. 로그인 계정·비밀번호·기기 인증·Storage 원본 파일은 포함하지 않습니다.');
end $$;

create or replace function public.restore_finance_backup(p_backup jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare t text; result jsonb; safety uuid;
begin
 if not public.device_allowed() or not public.is_admin() then raise exception '승인된 관리자가 필요합니다.'; end if;
 if p_backup->>'format' is distinct from 'changjin-finance-backup-v2' then raise exception '지원하지 않는 백업입니다.'; end if;
 foreach t in array array['companies','finance_categories','cash_accounts','import_batches','schedules','bank_transactions','financial_products','monthly_plans','asset_positions','reports','report_versions','approval_steps'] loop
  if jsonb_typeof(p_backup->'data'->t) is distinct from 'array' then raise exception '필수 자료 %가 없습니다.',t; end if;
 end loop;
 lock table public.companies,public.finance_categories,public.cash_accounts,public.import_batches,public.schedules,public.bank_transactions,public.financial_products,public.monthly_plans,public.asset_positions,public.reports,public.report_versions,public.approval_steps,public.internal_transfers in exclusive mode;
 safety:=public.create_checkpoint('복원 직전 자동 백업');
 delete from public.internal_transfers;
 update public.schedules set matched_transaction_id=null where matched_transaction_id is not null;
 update public.bank_transactions set matched_schedule_id=null where matched_schedule_id is not null;
 delete from public.approval_steps;
 delete from public.report_versions;
 delete from public.reports;
 delete from public.bank_transactions;
 delete from public.schedules;
 delete from public.import_batches;
 delete from public.financial_products;
 delete from public.monthly_plans;
 delete from public.asset_positions;
 delete from public.cash_accounts;
 delete from public.finance_categories;
 -- 사용자 권한이 참조하는 법인은 보존하고 추가 법인은 비활성화합니다.
 update public.companies set active=false where id not in(select (v->>'id')::uuid from jsonb_array_elements(p_backup->'data'->'companies') v);
 perform set_config('app.restoring_finance','yes',true);
 result:=public.merge_finance_backup_internal(p_backup);
 if p_backup->'data' ? 'group_loans' then delete from public.group_loans; insert into public.group_loans select * from jsonb_populate_recordset(null::public.group_loans,p_backup->'data'->'group_loans'); end if;
 perform set_config('app.restoring_finance','no',true);
 return result||jsonb_build_object('safety_checkpoint',safety);
end $$;
commit;
