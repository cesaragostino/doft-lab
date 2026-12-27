# DOFT Lab

Bitácora de investigación en español, inglés y alemán para trabajar solo o con colaboradores. Cada estudio parte de una pregunta. La bitácora registra las ideas, los experimentos y los resultados en el orden en que aparecieron. Los hallazgos tienen su propio índice, incluidos los resultados negativos e inconclusos.

![Vista general del laboratorio con datos ficticios](docs/preview.png)

## Probarlo en tu equipo

Usá Node.js 22.13 o posterior y npm. La primera instalación necesita conexión a internet.

```sh
npm ci
npm run demo
```

Abrí la [demostración local](http://127.0.0.1:8790). Los cinco estudios son ficticios. Probá abrir *Relojes internos*, agregar una hipótesis y registrar un hallazgo. Los cambios se conservan en la demo.

Para empezar con un espacio vacío, ejecutá `npm run dev` en otra terminal y abrí [tu laboratorio local](http://127.0.0.1:8787). Para parar cada servicio usá Ctrl+C. Para volver a abrirlo repetí el comando de ese espacio.

| Espacio | Acceso | Datos |
| --- | --- | --- |
| Local | Una identidad local, sin login | `.wrangler/localapp/` |
| Demo | Una identidad local, sin login | `.wrangler/demo/` |
| Copia restaurada | Una identidad local, sin login | `.wrangler/restores/<nombre>/` |
| Colaboración opcional | Cloudflare Access y lista de correos | D1 y Workers KV propios de ese espacio |

Los servicios locales escuchan en `127.0.0.1`. Cualquier persona o programa con acceso al servicio en ese equipo puede leer o escribir. La aplicación no añade cifrado al disco. Evitá exponer esos puertos o reenviarlos a Internet.

## Cómo se trabaja

- **Mapa.** En Vista general, desplegá un estudio para leer la pregunta y abrir sus pruebas, entradas, archivos y fuentes. Elegí el tiempo nominal para comparar mediciones y seguí el enlace de una fuente para ver su registro exacto. Al volver con el navegador se conserva la selección durante la sesión. Usá **Recientes** para revisar lo último que cambió.
- **En desarrollo.** Abrí una idea pendiente y elegí **Iniciar desarrollo**. La fecha de inicio se puede corregir. El contador muestra días de calendario transcurridos desde ese inicio. Volver a **En espera** borra la fecha y permite iniciar otro período. Varias ideas pueden avanzar a la vez. Cambiar el foco o la prioridad conserva las fechas.
- **Estudios.** Escribí la pregunta, la intuición y, cuando lo tengas, el criterio para evaluar la idea. Cada edición genera otra versión. Podés revisar las anteriores y sus aprobaciones en Historial.
- **Balance del estudio.** Al elegir **Cerrado**, indicá si se logró el objetivo. Usá **Parcial** si solo se respondió una parte, **Fallido** si falló el método e **Inconcluso** si faltó evidencia para decidir. Descartar una hipótesis puede cumplir el objetivo. El balance se ve en el mapa, la lista, el detalle y el historial. Podés filtrar por balance en Estudios. Volver a abrir el estudio deja la evaluación anterior en su historial.
- **Ideas.** Abrí una idea para dejar una pregunta en la lista. Podés buscar por título, tema, texto y motivo de prioridad. El primer experimento o hallazgo registrado desde que surgió la idea la pasa a Realizadas y queda enlazado. Las notas, hipótesis, firmas y cambios de estado conservan la idea pendiente. Este seguimiento es independiente del resultado científico y de la revisión editorial.
- **Acuerdo.** El laboratorio local crea estudios individuales. Con una sola cuenta de edición habilitada, los estudios de la nube también son individuales. Cuando haya dos o más cuentas de edición, podés elegir el tipo al crear cada estudio. Si es conjunto, dos cuentas distintas deben aprobar la misma versión para registrar experimentos o hallazgos. Mientras tanto se puede discutir con notas, hipótesis y comentarios. Una edición, incluso un cambio de estado, requiere renovar el acuerdo. Las aprobaciones registran la identidad y la fecha. El acuerdo de la aplicación se refiere al protocolo del estudio. La revisión editorial de una ficha y sus adjuntos se hace antes de la carga.
- **Bitácora.** Una entrada queda vinculada a la versión vigente. Para corregir un resultado, agregá otra entrada. Podés usar Markdown, tablas y ecuaciones como `$t_B=f(t_A)$`.
- **Pruebas.** En un estudio, abrí **Pruebas → Nueva prueba**. Conservá una pregunta por experimento. Indicá si hubo un indicio a favor, un resultado negativo, ninguna señal detectable o una prueba inconclusa. Resumí el resultado y sus límites. Incluí el método, los datos y la referencia de origen. La prueba también aparece en Bitácora. Los experimentos anteriores conservan su texto y quedan sin clasificar. Registrar una prueba cuenta como trabajo realizado. Los hallazgos y la evaluación de pronósticos se registran aparte.
- **Discusión.** Abrí una prueba para comentar o elegí **Responder** debajo de un mensaje. La cita lleva al original. **Actualizar** trae los mensajes nuevos y mantiene el borrador mientras siga abierta la vista. Cada aporte queda asociado a la prueba, con su autor y su fecha. Para corregirlo, escribí una respuesta. Los comentarios se guardan como texto en el idioma original y no cuentan como aprobaciones. El enlace de cada prueba requiere acceso al Lab.
- **Premisas y resultados.** En un experimento o hallazgo nuevo, elegí la plantilla opcional de tablas. Indicá la fuente, qué se incluyó, los tiempos y los criterios de medición. Registrá después los recuentos, el denominador y la lectura del Lab. La vista previa muestra el resultado antes de guardar.
- **Fuentes.** Registrá cada fuente con versión, ubicación, método y, si está disponible, huella SHA-256. Para una medición con reloj, indicá el tick absoluto, su duración, los ticks por registro, la unidad, el tiempo nominal y la tolerancia. El tiempo efectivo es el tick multiplicado por su duración. El desvío se compara en valor absoluto con la tolerancia, sin redondear. El paso de registro puede diferir de la distancia entre muestras elegidas. Vinculá la fuente a cada versión de estudio que la utilice. Una corrección se registra por separado. A partir de doce mediciones, la vista de comparación abre el último corte nominal. Podés recorrer los demás, consultar los documentos sin reloj o buscar en todo el catálogo.
- **Descargas en Fuentes.** El nombre en la tabla abre el detalle de la fuente y su procedencia. Podés obtener un registro, el corte temporal visible o el catálogo como CSV. La búsqueda limita el CSV del catálogo a las coincidencias y el contador indica cuántas filas se descargarán. Los CSV conservan los textos originales y los decimales de cada fuente. Incluyen las referencias a los archivos. El botón de ZIP descarga el paquete que ya está adjunto al estudio. Si hay varios, elegí el archivo por su nombre.
- **Informe UMF.** El índice incluye todo hallazgo, incluso los pendientes de revisión. Elegí la versión del manuscrito para ver la evaluación más reciente de cada hallazgo y su historial. Para registrar una prueba de pronóstico se pide información inicial, horizonte, métrica, modelo de comparación y datos reservados. Una observación retrospectiva puede quedar como «Sin prueba de pronóstico». El informe conserva el resultado original del Lab y cuenta cada hallazgo una vez por versión de UMF.
- **Idiomas.** La selección ES, EN o DE cambia la interfaz y las etiquetas de las exportaciones. Podés incluir versiones paralelas de una pregunta o entrada. Empezá el texto con una línea `<!-- lang:es -->` y encabezá la segunda versión con `<!-- lang:de -->` o `<!-- lang:en -->`. La vista muestra el idioma elegido o, si falta, la primera versión. La exportación conserva el contenido completo.
- **Glosario.** Buscá en los tres idiomas, filtrá por tema o abrí el enlace de un término para compartirlo con alguien autorizado. El glosario y las etiquetas son catálogos opcionales y privados. [Cómo configurarlos y respaldarlos](docs/cloudflare.md#catálogos-de-lectura).
- **Nombres traducidos.** La búsqueda incluye los nombres en todos los idiomas disponibles. Para añadirlos, guardá un catálogo JSON privado bajo la clave `presentation/labels.json` en el mismo almacenamiento que los adjuntos. Por ejemplo, `[{"field":"title","original":"Ensayo","de":"Versuch","en":"Trial"}]`. Se compara el campo y el texto exacto. Si falta una traducción, se muestra el original. El catálogo admite hasta 5.000 filas y 512 KiB. Los campos admitidos están en `record-labels.ts`. Respaldá ese archivo JSON por separado. La edición y las exportaciones conservan los originales.
- **Repositorio.** Desde el estudio o una entrada podés abrir sus archivos adjuntos o explorar el contenido de un ZIP en el navegador. Permite ampliar figuras, filtrar tablas CSV y líneas de código, copiar el enlace interno y descargar tanto el archivo original como el paquete completo. Cada vista muestra la huella SHA-256 calculada sobre los bytes recibidos. El enlace conserva los permisos del laboratorio. El código y el HTML se muestran como texto. Las tablas conservan los decimales escritos en el archivo. Cada paquete se lee por separado, sin mezclar versiones.
- **Archivos.** Adjuntá figuras o datos seleccionados y citalos desde el editor. Se admiten PNG, JPEG, WebP, PDF, CSV, TXT, Markdown, JSON, ZIP y NPZ de hasta 20 MiB cada uno. El laboratorio no se conecta al servidor de simulación.
- **DOFT.space.** Abrí los accesos al sitio público desde el menú lateral. Cada enlace abre otra pestaña y conserva la vista del Lab. Las etiquetas ES y EN indican el idioma de destino.
- **Búsqueda.** Usá ⌘K o Ctrl+K para buscar en estudios, entradas y archivos. Los estudios fijados y el idioma se guardan en ese navegador.

### Cómo ordenar las propuestas

1. En **Ideas → Pendientes → Ordenar prioridades**, elegí **Priorizar** junto a las ideas que querés ordenar. Usá las flechas para indicar cuál conviene abordar primero. Las demás siguen en **Sin priorizar**. **Quitar prioridad** devuelve una idea a ese grupo sin borrarla.
2. En **Agregar motivo**, explicá por qué conviene trabajar en esa idea ahora o qué paso permite dar después. Por ejemplo, «Calibrar el sensor primero nos permite comparar las dos series». El motivo es opcional y admite hasta 1.000 caracteres, incluidos los marcadores de idioma.
3. Para destacar la prioridad principal, marcá **Foco**. Queda primera y aparece en **Vista general** con su motivo. Puede haber un solo foco o ninguno. Cuando la idea pasa a **Realizadas**, el equipo elige el próximo foco.
4. Elegí **Guardar orden** para compartir la lista con el equipo. Si alguien guardó cambios mientras editabas, recargá y revisá el orden antes de volver a guardarlo.

Cambiar el orden, el foco o los motivos conserva las versiones y las aprobaciones de los estudios. Priorizar una idea no implica aprobarla ni registrar resultados.

## Separación y respaldo

Git contiene el código, las migraciones y ejemplos ficticios. Guardá fuera del repositorio las credenciales, las exportaciones y cualquier dato de trabajo. Nunca fuerces la inclusión de archivos ignorados.

### Cómo guardar una copia completa

Elegí **Exportar → Descargar ZIP** y esperá a que el navegador termine la descarga. **El ZIP contiene datos privados, incluidos los correos de los autores, y se guarda sin cifrar.** Guardalo en un lugar privado y conservá el original para poder restaurarlo. La copia refleja el último estado guardado cuando comenzó la descarga. No incluye borradores abiertos, credenciales, idioma ni estudios fijados en el navegador.

Podés descomprimir una segunda copia y abrir `bitacora.md` con un lector de Markdown. Mantené la carpeta `attachments/` a su lado para que funcionen los enlaces a los adjuntos. El Markdown muestra las prioridades vigentes con los títulos originales y los motivos en el idioma elegido cuando están disponibles.

El ZIP v6 conserva el resultado y los límites de las pruebas, los mensajes y la relación entre cada respuesta y el comentario original. En `bitacora.md` las respuestas citan el número del mensaje dentro de cada prueba.

`records.json` conserva los estudios, versiones anteriores, entradas, conversaciones, aprobaciones, nombres originales de los archivos, fuentes, vínculos y evaluaciones de pronóstico. También incluye la última lista de prioridades guardada con su orden, foco, motivos en todos los idiomas disponibles, revisión, autor y fecha. Para cada idea con seguimiento de desarrollo, guarda la fecha de inicio o un valor nulo si volvió a espera, junto con la revisión, el autor y la fecha del último cambio.

`manifest.json` enumera los tamaños y las sumas SHA-256. Las descargas individuales de JSON y Markdown siguen disponibles para consultar los registros sin adjuntos.

### Cómo recuperar una copia en este equipo

Desde la carpeta del proyecto con las dependencias instaladas, reemplazá la ruta de ejemplo por la del ZIP original. Elegí un nombre nuevo para la copia local.

```sh
npm run verify -- "/ruta/doft-lab-fecha.zip"
npm run restore -- "/ruta/doft-lab-fecha.zip" ensayo
npm run restored -- ensayo
```

Abrí la [copia local](http://127.0.0.1:8788). Revisá una entrada, su historial y algún archivo. Para cerrarla usá Ctrl+C. Para volver a abrir la misma copia repetí sólo el último comando.

- `verify` comprueba la estructura, las referencias y el contenido de todos los archivos sin escribir en el laboratorio. Las sumas permiten detectar daños. Usá sólo copias de origen confiable porque el ZIP carece de firma.
- `restore` repite las comprobaciones, crea un espacio separado y compara lo que recuperó con el ZIP. Rechaza nombres ya usados. Si omitís el nombre, genera uno e indica cómo abrirlo.
- `restored` abre el espacio recuperado en este equipo. Los cambios se conservan por separado del laboratorio habitual y de la nube. Los autores y las aprobaciones se mantienen como historial. Las nuevas acciones pertenecen a la cuenta local, que por sí sola no puede aprobar dos veces una versión conjunta.

Podés verificar y restaurar los seis formatos ZIP de DOFT Lab. Los respaldos nuevos usan la versión 6. Los formatos 1 a 5 se recuperan con el balance del estudio sin evaluar. En las versiones 1 a 4 los experimentos se recuperan sin clasificación ni conversaciones. Al recuperar las versiones 1 a 3, la lista de desarrollo queda vacía. El Lab conserva las prioridades que hubiera y deja las fechas de inicio sin asignar.

| Formato | Qué recuperás |
| --- | --- |
| 1 | Estudios, historial, entradas, aprobaciones y archivos. Las listas de fuentes, vínculos, evaluaciones y prioridades quedan vacías. |
| 2 | Todo lo anterior más las fuentes, los vínculos y las evaluaciones. Las ideas pendientes quedan sin priorizar. |
| 3 | Todo lo de la versión 2 más la última lista compartida de prioridades, con el foco y los motivos guardados. |
| 4 | Todo lo de la versión 3 más el último registro de desarrollo de cada idea, incluidas las que volvieron a espera. |
| 5 | Todo lo de la versión 4 más las pruebas con su resultado, resumen, alcance y fuente, y los hilos de conversación. |
| 6 | Todo lo de la versión 5 más el balance de cada estudio cerrado y de sus versiones anteriores. |

Cada adjunto admite hasta 20 MiB, cada documento JSON de registros o Markdown hasta 128 MiB y el índice hasta 16 MiB. La descarga depende de la memoria disponible en el navegador. Si falla la lectura de un adjunto, reintentá la exportación completa después de verificar la sesión y el archivo. Para una copia adicional del espacio local, detené el servicio y respaldá su carpeta de datos junto con la versión del código.

## Colaboración privada

Seguí la [guía de despliegue y verificación](docs/cloudflare.md). Si actualizás una instalación previa, guardá primero una copia completa. Antes de activar esta versión del Worker, aplicá en D1 las migraciones pendientes en orden hasta [`0007_study_outcome.sql`](migrations/0007_study_outcome.sql) inclusive. La última migración agrega el balance opcional de cierre en los estudios y su historial. Los espacios locales, la demo y las copias restauradas aplican las migraciones al iniciarse.

**Todas las cuentas de edición de una instancia pueden leer todos sus estudios y adjuntos y editar sus protocolos**, incluidos los individuales. Las cuentas externas reciben acceso al glosario general. La lectura de documentos y archivos seleccionados se configura por separado de la participación en discusiones de pruebas concretas. Agregar documentos o pruebas al estudio no los comparte automáticamente. Para separar grupos de edición, usá una instancia independiente con base y almacenamiento propios para cada grupo. El laboratorio personal queda separado. Los adjuntos del piloto usan [Workers KV](https://developers.cloudflare.com/kv/platform/pricing/), con 1 GB incluido por cuenta en Workers Free. El límite por adjunto de la aplicación se mantiene en 20 MiB. El repositorio público no despliega la aplicación automáticamente.

El visor de paquetes acepta ZIP sin cifrar, almacenados o comprimidos con Deflate, de hasta 1000 entradas, 20 MiB por archivo y 64 MiB en total al descomprimir. Los límites de la vista previa de texto son 2 MiB y 100.000 líneas. Para los CSV se admiten hasta 100.000 filas, 128 columnas y 1.500.000 celdas. Ante un formato incompatible sigue disponible la descarga del ZIP original.

## Comprobaciones

- `npm test` comprueba permisos, revisiones, acuerdos, adjuntos y validación con SQLite en memoria. También prueba las copias ZIP, la cancelación y la detección de archivos alterados.
- `npm run build` comprueba los tipos del cliente y el servidor y compila la interfaz.
- `npm run dev:smoke` inicia una instancia de prueba aislada en el puerto 8791. Con Chrome instalado, ejecutá `npm run test:ui` en otra terminal.
- `node tools/preview.mjs` toma capturas de la demo en escritorio, tableta y móvil mientras se ejecuta `npm run demo`. Las guarda en `test-results/`, fuera de Git.
