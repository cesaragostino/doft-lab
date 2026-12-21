# DOFT Lab

Bitácora de investigación en español e inglés para trabajar solo o con colaboradores. Cada estudio parte de una pregunta. La bitácora registra las ideas, los experimentos y los resultados en el orden en que aparecieron. Los hallazgos tienen su propio índice, incluidos los resultados negativos e inconclusos.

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
| Colaboración opcional | Cloudflare Access y lista de correos | D1 y Workers KV propios de ese espacio |

Los servicios locales escuchan en `127.0.0.1`. Cualquier persona o programa con acceso al servicio en ese equipo puede leer o escribir. La aplicación no añade cifrado al disco. Evitá exponer esos puertos o reenviarlos a Internet.

## Cómo se trabaja

- **Estudios.** Escribí la pregunta, la intuición y, cuando lo tengas, el criterio para evaluar la idea. Cada edición genera otra versión. Podés revisar las anteriores y sus aprobaciones en Historial.
- **Acuerdo.** El laboratorio local crea estudios individuales. Con una sola cuenta habilitada, los estudios de la nube también son individuales. Cuando haya dos o más cuentas autorizadas, podés elegir el tipo al crear cada estudio. Si es conjunto, dos cuentas distintas deben aprobar la misma versión para registrar experimentos o hallazgos. Mientras tanto se puede discutir con notas, hipótesis y comentarios. Una edición, incluso un cambio de estado, requiere renovar el acuerdo. Las aprobaciones registran la identidad y la fecha.
- **Bitácora.** Una entrada queda vinculada a la versión vigente. Para corregir un resultado, agregá otra entrada. Podés usar Markdown, tablas y ecuaciones como `$t_B=f(t_A)$`.
- **Archivos.** Adjuntá figuras o datos seleccionados y citalos desde el editor. Se admiten PNG, JPEG, WebP, PDF, CSV, TXT, Markdown, JSON, ZIP y NPZ de hasta 20 MiB cada uno. El laboratorio no se conecta al servidor de simulación.
- **Búsqueda.** Usá ⌘K o Ctrl+K para buscar en estudios, entradas y archivos. Los estudios fijados y el idioma se guardan en ese navegador.

## Separación y respaldo

Git contiene el código, las migraciones y ejemplos ficticios. Guardá fuera del repositorio las credenciales, las exportaciones y cualquier dato de trabajo. Nunca fuerces la inclusión de archivos ignorados.

**Exportar** descarga un JSON con los registros, las versiones y las aprobaciones, o un Markdown con los estudios actuales y su bitácora. Los adjuntos se enumeran y se descargan aparte. Las exportaciones pueden contener correos e información privada.

Para respaldar el espacio local completo, detené el servicio y copiá toda la carpeta `.wrangler/localapp/` a una ubicación privada junto con el identificador de la versión del código. Conservá una copia antes de actualizar o limpiar el repositorio. Probá restaurarla en otro clon de la misma versión. El JSON todavía no tiene importador.

## Colaboración privada

Seguí la [guía de despliegue y verificación](docs/cloudflare.md). **Todos los miembros de una instancia pueden leer todos sus estudios y adjuntos y editar sus protocolos**, incluidos los individuales. Usá una instancia independiente con base y almacenamiento propios para cada grupo con acceso diferente. El laboratorio personal queda separado. Los adjuntos del piloto usan [Workers KV](https://developers.cloudflare.com/kv/platform/pricing/), con 1 GB incluido por cuenta en Workers Free. El límite por adjunto de la aplicación se mantiene en 20 MiB. El repositorio público no despliega la aplicación automáticamente.

## Comprobaciones

- `npm test` comprueba permisos, revisiones, acuerdos, adjuntos y validación con SQLite en memoria.
- `npm run build` comprueba los tipos del cliente y el servidor y compila la interfaz.
- `npm run dev:smoke` inicia una instancia de prueba aislada en el puerto 8791. Con Chrome instalado, ejecutá `npm run test:ui` en otra terminal.
- `node tools/preview.mjs` toma capturas de la demo en escritorio, tableta y móvil mientras se ejecuta `npm run demo`. Las guarda en `test-results/`, fuera de Git.
