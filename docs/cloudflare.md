# Publicación privada en Cloudflare

El primer piloto puede usar [workers.dev](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) sin cambiar el DNS. El repositorio público contiene código y ejemplos ficticios. La base y los adjuntos se crean vacíos. Cada archivo que se comparte queda en la nube y los destinatarios pueden conservar una copia.

## Preparación

Se necesita una cuenta con Zero Trust activado y permisos para administrar Workers, Access, D1 y R2. Revisá la facturación y los límites de cada servicio. Protegé con segundo factor la cuenta administradora y los buzones autorizados.

1. Creá una base D1 y un contenedor [R2 privado](https://developers.cloudflare.com/r2/buckets/public-buckets/) exclusivos del laboratorio. Dejá desactivados el acceso público por `r2.dev` y los dominios del contenedor.
2. Copiá `wrangler.example.jsonc` a `wrangler.jsonc` en el entorno privado de despliegue. Completá nombre e identificador de la base y nombre del contenedor. Conservá los enlaces `DB`, `BUCKET` y `ASSETS`, con `run_worker_first` activado y `preview_urls` desactivado. Dejá la configuración efectiva fuera de Git.
3. Aplicá en la base remota las [migraciones de D1](https://developers.cloudflare.com/d1/reference/migrations/) pendientes, empezando por `migrations/0001_lab.sql`. Verificá las tablas de estudios, historial, entradas, archivos y aprobaciones.

## Primera publicación manual

1. Elegí una revisión del código, instalá las dependencias bloqueadas con Node 22.13 o superior y ejecutá las tareas `test` y `build`. Desplegá manualmente mediante Wrangler desde la raíz con la configuración privada. Incluí `worker/index.ts` y los archivos compilados de `dist`. Excluí el servidor local, sus datos y la demostración.
2. Antes de cargar datos, comprobá que el Worker sin configurar responde **503** incluso en la portada. En el panel del Worker, activá [Cloudflare Access](https://developers.cloudflare.com/workers/configuration/cloudflare-access/) para **All traffic**. Esto cubre producción, rutas alternativas y vistas previas. Configurá [One-time PIN](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/one-time-pin/) y una política **Allow** limitada a direcciones exactas. Para uso individual empezá sólo con tu correo.
3. En los [secretos de ejecución del Worker](https://developers.cloudflare.com/workers/configuration/secrets/) guardá estos tres valores. Mantenelos fuera del navegador, el código y la compilación pública.

| Nombre | Valor |
|---|---|
| `ACCESS_TEAM_DOMAIN` | Dominio del equipo Zero Trust terminado en `.cloudflareaccess.com` |
| `ACCESS_AUD` | [Etiqueta AUD](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/) de esta aplicación de Access |
| `ALLOWED_EMAILS` | Las mismas direcciones permitidas por Access, separadas por comas |

El Worker valida firma, emisor, audiencia y cuenta. Una solicitud que llega al Worker sin credencial válida recibe 401. Una cuenta personal válida excluida de la lista recibe 403. Access puede interceptar la solicitud antes y mostrar el inicio de sesión.

## Verificación con datos ficticios

- Entrá con una cuenta permitida. Creá un estudio, una nota y un adjunto pequeño. Recargá y comprobá la persistencia. El límite de la aplicación es **20 MiB por archivo**.
- Desde una ventana privada sin sesión, probá la portada, `/api/state` y el enlace directo del adjunto. Repetí con una dirección ajena a la lista y en las direcciones alternativas habilitadas. Ninguna debe revelar contenido. Si algo queda abierto, desactivá la ruta y corregí la configuración antes de continuar.
- Todos los invitados comparten el espacio. Para retirar acceso, actualizá ambas listas, revocá las sesiones y repetí la prueba. Antes de usar material real, ensayá la restauración de una copia privada de D1 y de los objetos R2.

## Automatización y dominio opcionales

[Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/) permite integrar GitHub con `main`. Protegé esa rama y reservá los recursos reales para versiones revisadas. El clon limpio necesita generar la configuración efectiva durante el despliegue desde parámetros privados. Conservá la publicación manual hasta verificar ese paso y las migraciones.

[Namecheap admite CNAME y delegación NS](https://www.namecheap.com/support/knowledgebase/article.aspx/579/2237/which-record-type-option-should-i-choose-for-the-information-im-about-to-enter/). Un [dominio de Workers](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) exige una zona activa en Cloudflare. El [alta parcial](https://developers.cloudflare.com/dns/zone-setups/partial-setup/) requiere Business o Enterprise y la [zona hija delegada](https://developers.cloudflare.com/dns/zone-setups/subdomain-setup/) requiere Enterprise. Otra opción es conservar el registro en Namecheap y trasladar el DNS completo después de verificar los registros web, correo y DNSSEC. Repetí las pruebas de privacidad en cada dominio nuevo.
