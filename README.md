# Plataforma de boda

Invitaciones individuales + álbum público donde los invitados son los fotógrafos.
Preact + Vite en el front, Supabase (base de datos, Storage y Realtime) y una función serverless de Vercel para el panel de administración.

## 1. Personaliza
Edita `src/config.js` con los nombres, fecha, lugares, programa y vestimenta. También cambia el `<title>` en `index.html`.

## 2. Supabase
1. Crea un proyecto en https://supabase.com.
2. Ve a **SQL Editor**, pega todo `supabase/schema.sql` y ejecútalo (crea tablas, reglas de seguridad, el bucket `album` y el tiempo real).
3. En **Project Settings > API** copia: Project URL, `anon` key y `service_role` key.

## 3. Variables de entorno
Copia `.env.example` a `.env` para pruebas locales. En Vercel (Settings > Environment Variables) agrega las mismas:

| Variable | Para qué |
|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Navegador (públicas por diseño) |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Solo servidor (secreta) |
| `ADMIN_PIN` | Tu código de 4 dígitos |
| `SESSION_SECRET` | Texto largo aleatorio (`openssl rand -base64 32`) |

El repo es público: **nunca subas `.env`** (ya está en `.gitignore`). El PIN y la service role key viven solo en Vercel.

## 4. Desarrollo local
```bash
npm install
npx vercel dev      # corre el front y /api/admin juntos
```
(`npm run dev` solo levanta el front; el panel `/admin` necesita `vercel dev`.)

## 5. Publicar
Sube el repo a GitHub, impórtalo en Vercel (detecta Vite solo) y agrega las variables. Cada `git push` despliega.

## Rutas
- `/` álbum público
- `/i/<token>` invitación de cada invitado
- `/admin` panel con PIN: invitados, enlaces por WhatsApp, moderación de fotos y mensajes

## Seguridad en pocas palabras
- Los invitados nunca leen la tabla de invitados: solo llaman funciones que reciben su token.
- Solo invitados **confirmados** pueden subir fotos y solo a su propia carpeta; máximo 5 MB, solo imágenes.
- El PIN se valida en el servidor, con bloqueo de 15 minutos tras 5 fallos por IP, y la sesión va en cookie `httpOnly`.
- Un PIN de 4 dígitos es débil por naturaleza: no lo uses en otros sitios.

## Almacenamiento
Las fotos se comprimen en el teléfono a ~2000 px (~300 KB). El plan gratis de Supabase (1 GB) alcanza para unas 3.000 fotos. Si se acerca el límite, revisa **Storage** en el panel de Supabase.

## Cámara
- Usa `getUserMedia` (necesita HTTPS, Vercel ya lo da) con cámara trasera y frontal.
- Dentro del navegador de WhatsApp/Instagram la cámara puede fallar: la app lo detecta y ofrece la cámara nativa del teléfono como respaldo. Recomienda a los invitados abrir el enlace en Safari o Chrome.
