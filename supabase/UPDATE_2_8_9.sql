begin;
do $$ begin
 if to_regprocedure('public.reconcile_account(uuid,boolean)') is null then raise exception '기존 잔액 반영 함수가 없습니다. 프로젝트를 확인하세요.'; end if;
end $$;
create or replace function public.reconcile_account(p_id uuid,p_force boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a public.cash_accounts; latest public.bank_transactions; distinct_balances integer;
 running numeric; used_ids uuid[] := '{}'; n integer; candidate public.bank_transactions;
begin
 select * into a from public.cash_accounts where id=p_id for update;
 if a.id is null or not public.device_allowed() or not public.can_manage_finance(a.company_id) then raise exception '계좌 수정 권한이 필요합니다.'; end if;
 select * into latest from public.bank_transactions where account_id=p_id and balance is not null order by transaction_at desc,created_at desc,id desc limit 1;
 if latest.id is null then return jsonb_build_object('status','no_data'); end if;
 select count(distinct balance) into distinct_balances from public.bank_transactions where account_id=p_id and transaction_at=latest.transaction_at and balance is not null;
 if distinct_balances>1 then
   -- 바로 전 시각의 모든 거래가 끝난 잔액에서 시작합니다.
   select count(*) into n from public.bank_transactions t
     where t.account_id=p_id and t.transaction_at=latest.transaction_at;
   select min(t.balance) into running from public.bank_transactions t
     where t.account_id=p_id and t.transaction_at=(
       select max(b.transaction_at) from public.bank_transactions b
       where b.account_id=p_id and b.transaction_at<latest.transaction_at)
     having count(*)=count(t.balance) and count(distinct t.balance)=1;
   -- 직전 시각에도 여러 거래가 있으면 원본 행 순서 양방향으로 검산합니다.
   if running is null then
     with ordered as (
       select t.balance,t.inflow-t.outflow as delta,
         (t.raw_data->>'__row')::numeric as pos,t.import_batch_id as batch
       from public.bank_transactions t where t.account_id=p_id and t.transaction_at=latest.transaction_at
         and t.raw_data->>'__row' ~ '^[0-9]{1,8}$'
     ), edges as (
       select *,lag(balance) over(order by pos) as prev,lead(balance) over(order by pos) as nxt from ordered
     )
     select case when bool_and(prev is null or prev+delta=balance) and not bool_and(nxt is null or nxt+delta=balance)
                 then (array_agg(balance-delta order by pos))[1]
                 when bool_and(nxt is null or nxt+delta=balance) and not bool_and(prev is null or prev+delta=balance)
                 then (array_agg(balance-delta order by pos desc))[1] end into running
       from edges having count(distinct pos)=n and count(balance)=n and count(batch)=n and count(distinct batch)=1;
   end if;
   -- 각 단계에서 이어지는 거래가 정확히 하나일 때만 반영합니다.
   for i in 1..n loop
     select t.* into candidate from public.bank_transactions t where t.account_id=p_id and t.transaction_at=latest.transaction_at
       and t.id<>all(used_ids) and t.balance=running+t.inflow-t.outflow limit 1;
     if candidate.id is null or exists(select 1 from public.bank_transactions t where t.account_id=p_id and t.transaction_at=latest.transaction_at
       and t.id<>all(used_ids) and t.id<>candidate.id and t.balance=running+t.inflow-t.outflow) then
       return jsonb_build_object('status','ambiguous','message','거래 순서를 확정할 수 없습니다.');
     end if;
     used_ids:=array_append(used_ids,candidate.id);
     running:=candidate.balance;
   end loop;
   latest.balance:=running;
 end if;
 if not p_force and a.balance_as_of>latest.transaction_at then return jsonb_build_object('status','older','balance',latest.balance,'at',latest.transaction_at); end if;
 update public.cash_accounts set current_balance=latest.balance,balance_as_of=latest.transaction_at,updated_by=auth.uid() where id=p_id;
 return jsonb_build_object('status','updated','balance',latest.balance,'at',latest.transaction_at);
end $$;
revoke all on function public.reconcile_account(uuid,boolean) from public,anon;
grant execute on function public.reconcile_account(uuid,boolean) to authenticated;
commit;
