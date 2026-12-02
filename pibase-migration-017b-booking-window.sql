-- Replaces create_public_booking with the live definition plus one added check:
-- the booking window is re-checked inside the transaction (needs migration 017 first).
-- Apply once; safe to re-run.
begin;
CREATE OR REPLACE FUNCTION public.create_public_booking(p_user_id uuid, p_session_id uuid, p_date date, p_time text, p_name text, p_email text, p_phone text, p_discount_code text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
AS $function$
declare
  v_type session_catalog%rowtype;
  v_discount discount_codes%rowtype;
  v_client_id uuid;
  v_booking_id uuid := gen_random_uuid();
  v_discount_amount numeric(10,2) := 0;
  v_slot timestamp without time zone;
  v_slots integer;
  v_buffer integer;
begin
  select * into v_type from session_catalog where id = p_session_id and user_id = p_user_id and public = true;
  if not found then raise exception 'Session type is unavailable'; end if;
  if p_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or substring(p_time from 4 for 2)::integer % 30 <> 0 then
    raise exception 'Invalid booking time';
  end if;
  -- Final check of the booking window, with the studio's settings locked (migration 017).
  if not public.booking_window_ok(p_user_id, p_date, p_time, v_type.duration_minutes) then
    raise exception 'That time is outside the booking hours';
  end if;
  select coalesce((availability->>'bufferMinutes')::integer,0) into v_buffer from studio_settings where user_id=p_user_id;
  v_slots := ceil((v_type.duration_minutes + greatest(0,least(coalesce(v_buffer,0),120)))::numeric / 30)::integer;
  v_slot := p_date + p_time::time;
  if p_discount_code is not null and btrim(p_discount_code) <> '' then
    select * into v_discount from discount_codes
      where user_id=p_user_id and upper(code)=upper(btrim(p_discount_code)) and active=true
      and (starts_on is null or starts_on<=p_date) and (ends_on is null or ends_on>=p_date)
      for update;
    if not found then raise exception 'Discount code is invalid'; end if;
    if v_discount.max_uses is not null and v_discount.uses>=v_discount.max_uses then raise exception 'Discount code has reached its limit'; end if;
    if v_discount.kind='gift_card' then
      if coalesce(v_discount.balance,0)<=0 then raise exception 'Gift card has no balance'; end if;
      v_discount_amount := least(v_type.price,v_discount.balance);
      update discount_codes set balance=balance-v_discount_amount,uses=uses+1 where id=v_discount.id;
    else
      v_discount_amount := least(v_type.price,case when v_discount.mode='percent' then round(v_type.price*v_discount.amount/100,2) else v_discount.amount end);
      update discount_codes set uses=uses+1 where id=v_discount.id;
    end if;
  end if;
  select id into v_client_id from clients where user_id=p_user_id and lower(email)=lower(p_email) order by created_at limit 1;
  if v_client_id is null then
    insert into clients(user_id,name,email,phone,type,status,date,notes)
    values(p_user_id,p_name,p_email,p_phone,v_type.name,'inquiry',p_date,'Booked via public booking page') returning id into v_client_id;
  end if;
  insert into bookings(id,user_id,client_id,client_name,type,date,time,location,status,notes,session_type_id,duration_minutes,price,discount_code,discount_amount,final_price,source)
  values(v_booking_id,p_user_id,v_client_id,p_name,v_type.name,p_date,p_time,v_type.location,'pending','Public booking request',v_type.id,v_type.duration_minutes,v_type.price,nullif(upper(btrim(p_discount_code)),''),v_discount_amount,v_type.price-v_discount_amount,'public');
  for i in 0..v_slots-1 loop
    insert into booking_slot_claims(booking_id,user_id,slot_start) values(v_booking_id,p_user_id,v_slot+i*interval '30 minutes');
  end loop;
  return v_booking_id;
end;
$function$;
revoke all on function public.create_public_booking(uuid,uuid,date,text,text,text,text,text) from public;
grant execute on function public.create_public_booking(uuid,uuid,date,text,text,text,text,text) to service_role;
commit;
