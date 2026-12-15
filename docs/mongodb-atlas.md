# Conectar MongoDB Atlas a Promptfold desde cero

## 1. Crear el clúster y las credenciales

1. Entrá a [MongoDB Atlas](https://cloud.mongodb.com/) y creá un proyecto, por ejemplo **Promptfold**.
2. En **Database → Create**, elegí un clúster **Free** para comenzar. Seleccioná una región cercana al servicio de Promptfold en Render.
3. En **Database & Network Access → Database Users → Add New Database User**, elegí autenticación por contraseña. Creá un usuario propio para la app, por ejemplo `promptfold_app`. En sus privilegios elegí `readWrite` para la base `promptfold`. Guardá la contraseña en tu gestor.
4. En **Network Access → IP Access List**, agregá tu IP pública actual para desarrollo local. Para producción agregá los rangos de salida que aparecen en **Connect → Outbound** en el servicio de Promptfold de Render. [Red de Atlas](https://www.mongodb.com/docs/atlas/security/add-ip-address-to-list/) · [IPs de salida de Render](https://render.com/docs/outbound-ip-addresses)
5. En el clúster, elegí **Connect → Drivers → Node.js** y copiá la URI. Reemplazá `<db_password>` con la contraseña del usuario de **base de datos**, codificada para URL si tiene caracteres reservados. Por ejemplo, `@` pasa a `%40`. [Conectar un driver](https://www.mongodb.com/docs/atlas/driver-connection/)

## 2. Dónde pegar la cadena de conexión

Para desarrollo, agregá estas líneas al archivo **`.env.local`** en la raíz de PromptBuilder, al lado de `package.json`. Conservá las dos variables de Supabase que ya tiene el archivo.

```dotenv
MONGODB_URI=mongodb+srv://promptfold_app:<db_password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
MONGODB_DB=promptfold
```

Copiá la URI exacta que te dio Atlas, con el host y parámetros propios de tu clúster. `MONGODB_DB` elige la base donde Promptfold crea las colecciones. Debe coincidir con el privilegio `readWrite` asignado al usuario.

En producción, configurá `MONGODB_URI` y `MONGODB_DB=promptfold` en **Environment** del servicio de Promptfold en Render y volvé a desplegar. Guardá la conexión sin el prefijo `VITE_`. El mismo servicio sirve la aplicación y conecta directamente a Atlas. Autorizá en Atlas los rangos de salida que muestra el servicio en Render.

## 3. Comprobar la conexión y usar la comunidad

1. Reiniciá `npm run dev` tras editar `.env.local`. Abrí [localhost:5173/api/community?resource=status](http://localhost:5173/api/community?resource=status). En producción, verificá el mismo endpoint bajo [promptfold.onrender.com](https://promptfold.onrender.com/api/community?resource=status).
2. Si responde `{"connected":true}`, el servidor conectó y creó los índices. El primer acceso puede incluir un arranque en frío. Si devuelve `cluster_not_configured`, revisá el nombre de la variable y el entorno. Si devuelve `service_unavailable`, revisá el usuario, la contraseña codificada, la red permitida y el nombre de la base.
3. Entrá con una cuenta de Promptfold con correo verificado y creá un **Perfil público** en **Comunidad**. Desde un prompt, elegí **Publicar**, revisá la plantilla y elegí **Público** o **Amigos** explícitamente. El catálogo público admite lectura sin cuenta. Las copias se agregan al espacio privado con las variables vacías.
4. Con dos cuentas, buscá por usuario, enviá y aceptá una solicitud, y probá el chat. Las conversaciones abiertas consultan mensajes nuevos cada cinco segundos. Quitar la amistad o bloquear revoca el acceso al chat y a las publicaciones para amigos. Las transacciones de chat y moderación requieren un clúster o un replica set, que Atlas ya ofrece.
5. Para moderar, configurá `COMMUNITY_MODERATOR_IDS` con los UUID autorizados de Supabase Auth separados por comas. La cola y su resolución están disponibles en la API.

## API para integraciones

Ruta `/api/community?resource=...`, con JSON para `POST`. Las escrituras y lecturas privadas requieren el token de la sesión de Supabase como `Authorization: Bearer …`. Los listados responden con `items` y, cuando hay más resultados, `cursor`. Las lecturas de detalle vuelven a comprobar la audiencia.

| Método y recurso | Parámetros o cuerpo |
| --- | --- |
| GET `status` | Comprueba la conexión y la creación de índices. |
| GET / POST `profile` | GET admite `handle`; POST recibe `name` y `handle`. |
| GET `feed` | `scope=public\|friends\|mine`, `cursor` y `tag` opcionales. |
| GET / POST `publication` | GET requiere `id`; POST recibe `clientId` (UUID), `title`, `description`, `body`, `tags` y `visibility=public\|friends`. |
| POST `withdraw` | `id` de una publicación propia. |
| GET `comments` / POST `comment` | `id` de la publicación. POST también recibe `text`; GET acepta `cursor`. |
| GET / POST `relationships` | POST recibe `peer` (UUID del perfil) y `operation=request\|accept\|remove\|block\|unblock`. |
| GET `messages` / POST `message` | GET recibe `peer` y `cursor` para historial o `after` para mensajes nuevos. POST recibe `peer`, `clientId` (UUID) y `text`. |
| POST `report` | `id` de la publicación, `reason` y, para reportar un comentario, `commentId`. |
| GET `reports` / POST `moderate` | Solo moderadores. Para resolver, pasar `id` del reporte, `reason` y `hide` (booleano). |

Consultá el [análisis de requisitos](community-requirements.md) para los criterios de lanzamiento y las funcionalidades posteriores.
