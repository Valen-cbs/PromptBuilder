# Requisitos de la comunidad de Promptfold

El catálogo, la publicación, los perfiles, las amistades, el chat con consultas periódicas y la moderación por API quedaron implementados. Las notificaciones, el tiempo real con un servicio persistente y la validación de rendimiento quedan para una etapa posterior.

## Alcance propuesto

La primera entrega permite publicar una copia de un prompt, descubrir plantillas y guardarlas en el espacio personal. La segunda suma amistades y publicaciones privadas para amigos. La tercera agrega mensajes directos y notificaciones.

| Flujo | Requisitos y criterios de aceptación |
| --- | --- |
| Publicar | Una cuenta verificada puede previsualizar y publicar título, descripción, plantilla y etiquetas. La vista previa enumera qué campos se compartirán y pide elegir la visibilidad. Los valores que el autor completó en variables quedan en su espacio privado. |
| Descubrir y reutilizar | El catálogo público se puede leer sin cuenta. Se filtra por etiqueta y se pagina por cursor. Al guardar una plantilla, una cuenta verificada recibe una copia editable en su proyecto, con todas las variables vacías. Editar o retirar la publicación respeta las copias que ya se guardaron. |
| Compartir con amigos | Las solicitudes se envían por nombre de usuario y la amistad requiere aceptación. El detalle y el feed comprueban la amistad vigente. Al eliminar a un amigo se revoca su acceso a estas publicaciones aunque conserve el enlace. |
| Comentar y moderar | Cada comentario hereda la audiencia de la publicación. El autor puede retirar su publicación y los usuarios pueden reportar contenido. Moderación puede ocultar publicaciones y comentarios, registrar el motivo y revisar reportes pendientes. |
| Enviar mensajes | El chat inicial admite texto y enlaces a publicaciones entre amigos. Solo los participantes acceden a la conversación. Cada envío tiene un identificador de cliente para que reintentar no duplique el mensaje. Bloquear corta nuevos mensajes de inmediato y el enlace compartido sigue sujeto a los permisos de la publicación. |

## Modelo de datos y permisos

Supabase Auth mantiene la identidad. PostgreSQL conserva los proyectos y prompts privados. El backend valida la sesión de Supabase, toma el identificador de usuario del token verificado y aplica los permisos de cada operación en MongoDB Atlas.

| Colección | Contenido e índices iniciales |
| --- | --- |
| `profiles` | Identificador de Supabase, nombre público y alias. Índice único para el alias normalizado. |
| `publications` | Autor, copia versionada de la plantilla, visibilidad, etiquetas, estado y fecha de publicación. Índice compuesto por visibilidad, estado, fecha e ID para el feed público. Índice por autor, fecha e ID para perfiles y feed de amigos. |
| `relationships` | Amistad con par ordenado, estado de solicitud y miembros que bloquearon al otro. Índice único por par e índice para obtener relaciones de cada usuario. |
| `comments`, `reports` | Comentarios por publicación e ID. Reportes por estado e ID para la cola de moderación. |
| `messages` | Mensajes separados por relación entre participantes, con índice por relación e ID. Índice único por relación, remitente e ID de cliente. Los cursores individuales de lectura se prevén para la etapa de notificaciones. |

MongoDB Atlas se adapta a las copias de plantillas con estructura variable y a los listados por autor y fecha. La paginación y los índices sostienen el rendimiento del feed. Redis queda como opción para presencia y límites de frecuencia si esas consultas llegan a necesitarlo. Cassandra tendría sentido con un volumen de escritura medido que justifique diseñar tablas alrededor de cada consulta. Neo4j aportaría valor si la aplicación necesitara recorridos complejos por la red social. [Índices compuestos de MongoDB](https://www.mongodb.com/docs/manual/core/indexes/index-types/index-compound/)

Las publicaciones se crean como copias con campos permitidos explícitamente. Las lecturas privadas, incluidas las búsquedas y las notificaciones, vuelven a comprobar que el usuario pertenezca a la audiencia. El feed público admite caché con invalidación al retirar contenido. Para el chat, la escritura persistente se confirma primero y el evento en tiempo real avisa después. Al reconectar, el cliente recupera mensajes desde su último cursor. Un servicio persistente puede usar change streams de MongoDB para entregar esos eventos. [Change streams de MongoDB](https://www.mongodb.com/docs/manual/changeStreams/)

## Validación previa a cada entrega

- Probar los permisos como visitante, autor, amigo, persona bloqueada y moderador. Cubrir el acceso directo por URL, las búsquedas, la pérdida de amistad y la revocación inmediata.
- Medir el feed paginado y el chat con datos representativos. Metas iniciales en la región de despliegue de 400 ms p95 para obtener la primera página del feed y un segundo p95 desde aceptar el envío hasta que aparezca en el chat conectado.
- Definir responsable y plazo de moderación, política de retención y borrado de mensajes, licencia de las plantillas públicas y reglas para cuentas de menores antes de abrir el servicio.
- Lanzar primero el catálogo con reportes, después habilitar amistades y comentarios, y abrir mensajes directos cuando estén probados el bloqueo, el reintento y la reconexión.
