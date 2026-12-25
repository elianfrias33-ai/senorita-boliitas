-- Después de crear la cuenta de la administradora en Supabase > Authentication > Users,
-- cambia el correo de abajo por el suyo y ejecuta esto en el SQL Editor.
insert into public.admins (user_id)
select id from auth.users where email = 'CORREO-DE-LA-ADMINISTRADORA@ejemplo.com'
on conflict do nothing;
