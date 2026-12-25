# Conectar el panel de Señorita Boliitas

Hasta que estos pasos estén hechos, la tienda sigue mostrando los 20 productos de siempre y no se publica nada nuevo.

## 1. Crear el proyecto (lo hace la dueña de la tienda o quien maneje la web)

1. Entra a https://supabase.com y crea una cuenta (con Google o con correo).
2. Pulsa **New project**.
   - Nombre: `senorita-boliitas`
   - Database password: inventa una contraseña fuerte y guárdala en un lugar seguro. No hace falta enviármela.
   - Region: **East US (North Virginia)**, la más cercana a República Dominicana.
3. Espera uno o dos minutos a que el proyecto termine de crearse.

## 2. Preparar la base de datos

1. En el menú de la izquierda abre **SQL Editor** y pulsa **New query**.
2. Copia todo el contenido de `supabase/setup.sql`, pégalo y pulsa **Run**.
   Esto crea la tabla de productos, la carpeta de fotos, las reglas de seguridad y carga los 20 productos de hoy.

## 3. Crear la cuenta de la administradora

1. Abre **Authentication > Users** y pulsa **Add user > Create new user**.
2. Escribe el correo de la administradora y una contraseña, y deja marcado **Auto Confirm User**.
3. Vuelve al **SQL Editor**, abre `supabase/admin.sql`, cambia el correo de ejemplo por el de la administradora y pulsa **Run**.
   Solo las cuentas agregadas así pueden hacer cambios.

## 4. Pasar los datos de conexión

En **Project Settings > API Keys** (o **Data API**) copia:

- **Project URL** (algo como `https://abcd1234.supabase.co`)
- **Publishable key** o **anon public key**

Esas dos son públicas: están hechas para ir dentro de la web. **No** envíes la `service_role` ni la `secret key`.

Con esos dos datos se llena `sb.config.json`, se publica la web y el panel queda en:

https://senorita-boliitas.vercel.app/admin/

## 5. Para que funcione "Olvidé mi contraseña"

En **Authentication > URL Configuration**:

- Site URL: `https://senorita-boliitas.vercel.app`
- Redirect URLs: agrega `https://senorita-boliitas.vercel.app/admin/`
