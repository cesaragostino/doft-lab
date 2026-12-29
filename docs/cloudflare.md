# Publicación privada en Cloudflare

El primer piloto puede usar [workers.dev](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) sin cambiar el DNS. El repositorio público contiene código y ejemplos ficticios. La base y los adjuntos se crean vacíos. Cada archivo que se comparte queda en la nube y los destinatarios pueden conservar una copia.

## Preparación

Para un piloto personal elegí Workers Free y [Zero Trust Free](https://developers.cloudflare.com/cloudflare-one/setup/). Cloudflare puede solicitar los datos de pago al completar el alta del plan gratuito. Ingresalos personalmente en el panel de Cloudflare. Para este despliegue se necesitan permisos para administrar Workers, Access, D1 y Workers KV. Protegé con segundo factor la cuenta administradora y los buzones autorizados.

El plan gratuito de [Workers](https://developers.cloudflare.com/workers/platform/pricing/) admite 100.000 solicitudes diarias. [D1](https://developers.cloudflare.com/d1/platform/limits/) permite 500 MB por base gratuita. Para los adjuntos, [Workers KV](https://developers.cloudflare.com/kv/platform/pricing/) incluye 1 GB por cuenta y 1.000 escrituras diarias. Al superar los límites gratuitos las operaciones afectadas pueden fallar. Revisá el plan y el consumo compartido con otras aplicaciones antes de desplegar.

1. Creá una base D1 y un espacio de nombres de Workers KV exclusivos del laboratorio. La configuración de ejemplo utiliza KV para los adjuntos. El emulador local conserva su almacenamiento anterior. Si ya usás R2, mantené el enlace `BUCKET` en lugar de `ATTACHMENTS` hasta migrar y verificar todos los archivos.
2. Copiá `wrangler.example.jsonc` a `wrangler.jsonc` en el entorno privado de despliegue. Completá el nombre e identificador de la base y el identificador del espacio KV. Conservá los enlaces `DB`, `ATTACHMENTS` y `ASSETS`, con `run_worker_first` activado y `preview_urls` desactivado. Dejá la configuración efectiva fuera de Git.
3. Si actualizás un laboratorio existente, guardá primero una copia completa. Antes de activar el Worker, aplicá en la base remota las [migraciones de D1](https://developers.cloudflare.com/d1/reference/migrations/) pendientes, en orden desde `migrations/0001_lab.sql` hasta [`0007_study_outcome.sql`](../migrations/0007_study_outcome.sql) inclusive. Verificá las tablas de estudios, historial, entradas, archivos, aprobaciones, fuentes, vínculos, evaluaciones, prioridades, desarrollo y discusiones. La última migración añade la columna opcional `studyOutcome` en `studies` y `history`. Las versiones anteriores quedan sin evaluar.

## Primera publicación manual

1. Elegí una revisión del código, instalá las dependencias bloqueadas con Node 22.13 o superior y ejecutá las tareas `test` y `build`. Desplegá manualmente mediante Wrangler desde la raíz con la configuración privada. Incluí `worker/index.ts` y los archivos compilados de `dist`. Excluí el servidor local, sus datos y la demostración.
2. Antes de cargar datos, comprobá que el Worker sin configurar responde **503** incluso en la portada. En el panel del Worker, activá [Cloudflare Access](https://developers.cloudflare.com/workers/configuration/cloudflare-access/) para **All traffic**. Esto cubre producción, rutas alternativas y vistas previas. En Zero Trust, agregá en Integrations → Identity providers el método [One-time PIN](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/one-time-pin/). Seleccionalo como único método de esta aplicación y aplicá una sola política **Allow** limitada a la dirección exacta del titular. Evitá las reglas de dominio completo y cualquier regla de acceso general. Comprobá que la cuenta del laboratorio sea la única permitida antes de subir datos.
3. En los [secretos de ejecución del Worker](https://developers.cloudflare.com/workers/configuration/secrets/) guardá estos tres valores. Mantenelos fuera del navegador, el código y la compilación pública.

| Nombre | Valor |
|---|---|
| `ACCESS_TEAM_DOMAIN` | Dominio del equipo Zero Trust terminado en `.cloudflareaccess.com` |
| `ACCESS_AUD` | [Etiqueta AUD](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/) de esta aplicación de Access |
| `ALLOWED_EMAILS` | Direcciones exactas de las cuentas de edición permitidas por Access, separadas por comas |

El Worker valida firma, emisor, audiencia y cuenta. Una solicitud que llega al Worker sin credencial válida recibe 401. Una cuenta personal válida excluida de la lista recibe 403. Access puede interceptar la solicitud antes y mostrar el inicio de sesión.

## Lectura de documentos y archivos seleccionados

El secreto opcional `READER_PACKAGES` permite leer documentos y descargar adjuntos elegidos expresamente. Cada dirección exacta recibe una lista de paquetes. Este ejemplo es ficticio.

```json
{"reader@example.org":[{"studyId":"demo","revision":1,"entries":["article","table"],"files":["figure","package"]}]}
```

Usá la revisión a la que pertenecen las entradas, disponible en la copia privada de registros. Puede diferir de la revisión actual del estudio o del número editorial del documento. Cada paquete reúne al menos una nota o un hallazgo y una lista de archivos del mismo estudio. La lista de archivos puede quedar vacía. Verificá también el contenido interno de los ZIP. El primer documento abre la lectura. Se comparten todas las traducciones incluidas en el texto de cada entrada y el glosario general. Una referencia ausente, de otro estudio o de otra revisión impide presentar ese paquete completo. Los enlaces en el texto no conceden permisos adicionales.

La lectura no permite editar, aprobar, exportar el espacio ni comentar. Para habilitar discusiones sobre experimentos concretos, asigná además a esa dirección las pruebas correspondientes en `REVIEWER_TRIALS`. Las cuentas externas no pueden figurar en `ALLOWED_EMAILS`. Aplicá la regla de entrada a la aplicación específica en Cloudflare Access. Conservá estos secretos fuera del control de versiones y revisá por separado los dos permisos al quitar un acceso.

## Revisión de pruebas seleccionadas

El secreto opcional `REVIEWER_TRIALS` asigna a cada revisor una lista explícita de identificadores de experimentos. Sin este secreto nadie tiene el rol de revisión. Para compartir una prueba, abrí su enlace y tomá el identificador que sigue a `#/journal/`. Una configuración ficticia se vería así.

```json
{"reviewer@example.org":["test-a","test-b"]}
```

Guardá la configuración fuera del repositorio y permití ese correo exacto en Cloudflare Access. Reservá `ALLOWED_EMAILS` para quienes pueden editar todo el espacio. Una dirección en ambos roles o una configuración inválida bloquea el acceso hasta corregirla.

Antes de dar acceso, revisá el texto completo, las referencias y el hilo. La vista comparte el título del estudio, las pruebas elegidas y sus mensajes anteriores y futuros, incluidas las identidades de los autores. Los revisores pueden responder y comentar. También se ven los términos generales habilitados para revisión. De la autorización para comentar quedan fuera los adjuntos, el catálogo de fuentes, las etiquetas privadas, los demás registros, los permisos de edición, las aprobaciones y la exportación. Al registrar un nuevo experimento hay que elegir expresamente si se comparte.

## Catálogos de lectura

Guardá los catálogos opcionales en el almacenamiento privado de adjuntos. Respaldalos por separado del ZIP y mantenelos fuera de Git y de los archivos públicos. Ambos se consultan con los permisos de la sesión y admiten hasta 512 KiB por catálogo.

- `presentation/glossary.json` acepta hasta 300 términos. Cada término incluye un identificador estable, un grupo y el nombre y la definición en cada idioma. Usá los grupos `model`, `methods`, `measures`, `reading` o `history` (fechas). Los enlaces internos tienen el formato `#/glossary/interval`. Solo marcá `review` como verdadero si **todos** los lectores y revisores pueden leer las tres versiones y las palabras clave. Un valor ausente deja el término para los editores.
- Las estaciones son etiquetas de orientación para editores. En `presentation/labels.json` agregá filas con `field` igual a `stations`, `codes` como lista de códigos E1 a E10 y `original` igual a `JSON.stringify(['study', id, revision])`, `JSON.stringify(['entry', id])` o `JSON.stringify(['assessment', id])`. Cada revisión del estudio y cada prueba se clasifican por separado. El mapa también encuentra una rama si coincide una de sus entradas o evaluaciones. La búsqueda por código exige coincidencia exacta. El catálogo queda fuera del respaldo de registros, así que conservá su propia copia privada. Al editarlo preservá las traducciones y controlá que el contenido siga dentro de 512 KiB.
- `presentation/labels.json` permite aclarar un nombre de fuente o un método mediante `sourceName` o `sourceMethod`. La clave `original` es el resultado de `JSON.stringify([id, textoOriginal])`. Para una aclaración de lectura en una entrada inmutable, usá `readingNote` y su identificador. Los archivos descargados conservan los datos originales.

Ejemplo ficticio de glosario para editores

```json
[{
  "id": "interval", "group": "measures", "tags": ["duración"],
  "es": ["Intervalo", "Tiempo entre dos instantes."],
  "en": ["Interval", "Time between two instants."],
  "de": ["Intervall", "Zeit zwischen zwei Zeitpunkten."]
}]
```

## Verificación con datos ficticios

- Entrá con una cuenta permitida. Creá un estudio, una nota y un adjunto pequeño. Recargá y comprobá la persistencia. El límite de la aplicación es **20 MiB por archivo**.
- Desde una ventana privada sin sesión, probá la portada, `/api/state` y el enlace directo del adjunto. Repetí con una dirección ajena a la lista y en las direcciones alternativas habilitadas. Ninguna debe revelar contenido. Si algo queda abierto, desactivá la ruta y corregí la configuración antes de continuar.
- Con una cuenta de revisión, comprobá que solo se muestran las pruebas elegidas y admite comentarios y respuestas. Para retirar acceso, actualizá Access y la lista correspondiente del Worker, revocá las sesiones y repetí la prueba. Antes de usar material real, elegí **Exportar → Descargar ZIP** y [probá la recuperación en un espacio local separado](../README.md#cómo-recuperar-una-copia-en-este-equipo). Verificá la versión y el adjunto que creaste. Si registraste una fecha de inicio en una idea de prueba, comprobá que también se haya recuperado en la copia local del ZIP v6. Verificá que la respuesta a un comentario siga enlazada con su original. La exportación lee el estado y hace una solicitud por adjunto. La restauración se ejecuta en tu equipo y no modifica D1 ni KV en la nube.

## Automatización y dominio opcionales

[Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/) permite integrar GitHub con `main`. Protegé esa rama y reservá los recursos reales para versiones revisadas. El clon limpio necesita generar la configuración efectiva durante el despliegue desde parámetros privados. Conservá la publicación manual hasta verificar ese paso y las migraciones.

[Namecheap admite CNAME y delegación NS](https://www.namecheap.com/support/knowledgebase/article.aspx/579/2237/which-record-type-option-should-i-choose-for-the-information-im-about-to-enter/). Un [dominio de Workers](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) exige una zona activa en Cloudflare. El [alta parcial](https://developers.cloudflare.com/dns/zone-setups/partial-setup/) requiere Business o Enterprise y la [zona hija delegada](https://developers.cloudflare.com/dns/zone-setups/subdomain-setup/) requiere Enterprise. Otra opción es conservar el registro en Namecheap y trasladar el DNS completo después de verificar los registros web, correo y DNSSEC. Repetí las pruebas de privacidad en cada dominio nuevo.
