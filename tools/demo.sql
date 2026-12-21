-- Entirely fictional. Only loaded by npm run demo into a separate local store.
INSERT OR IGNORE INTO studies (id,title,question,topic,status,createdAt,updatedAt,author,revision) VALUES
('rings','Relojes internos','¿Dos redes atraviesan los mismos cambios en el mismo orden, aunque avancen a ritmos distintos?','Tiempo relacional','active',strftime('%FT%TZ','now','-24 days'),strftime('%FT%TZ','now','-2 hours'),'local@localhost',1),
('paths','Geometría de las trayectorias','¿Qué recorridos se conservan cuando cambia la densidad de los enlaces?','Geometría','review',strftime('%FT%TZ','now','-19 days'),strftime('%FT%TZ','now','-1 day'),'local@localhost',1),
('resonance','Resonancia y estabilidad','¿Hay frecuencias de entrada que prolongan la coherencia entre dos osciladores?','Oscilaciones','active',strftime('%FT%TZ','now','-15 days'),strftime('%FT%TZ','now','-2 days'),'local@localhost',1),
('memory','Memoria de la red','¿Qué parte de la historia puede recuperarse con un único registro?','Dinámica','idea',strftime('%FT%TZ','now','-6 days'),strftime('%FT%TZ','now','-3 days'),'local@localhost',1),
('sample','Umbral de detección','¿Podemos distinguir una señal de una fluctuación local?','Medición','closed',strftime('%FT%TZ','now','-5 days'),strftime('%FT%TZ','now','-4 days'),'local@localhost',1);

INSERT OR IGNORE INTO entries (id,studyId,title,body,kind,verdict,author,createdAt) VALUES
('a','rings','Comparación de dos relojes','Generamos dos series de prueba con los mismos eventos y frecuencias de muestreo distintas.

| Evento | Reloj A | Reloj B |
| --- | --- | --- |
| Inicio | 0 | 0 |
| Primer máximo | 3 | 6 |
| Segundo máximo | 8 | 16 |

La siguiente prueba introduce un cambio de orden deliberado.','experiment',NULL,'local@localhost',strftime('%FT%TZ','now','-2 hours')),
('b','paths','El orden se conserva al cambiar de escala','Al multiplicar todas las distancias por una constante positiva, el orden de los vecinos se conserva en el ejemplo sintético.','finding','observation','local@localhost',strftime('%FT%TZ','now','-1 day')),
('c','resonance','Una banda de frecuencias compartida','Si ambos osciladores reciben una frecuencia próxima a su frecuencia natural, proponemos medir el tiempo que mantienen una diferencia de fase acotada.','hypothesis',NULL,'local@localhost',strftime('%FT%TZ','now','-2 days')),
('d','memory','Preguntas para la próxima medición','- ¿Qué cambia si duplicamos la ventana?
- ¿Cuánto aporta la fase inicial?','note',NULL,'local@localhost',strftime('%FT%TZ','now','-3 days')),
('e','sample','Los registros breves dejan dudas','El ejemplo tiene pocas muestras para estimar con precisión la tasa de error.','finding','inconclusive','local@localhost',strftime('%FT%TZ','now','-4 days')),
('f','rings','El ritmo de una secuencia','Buscamos una relación creciente $t_B = f(t_A)$. Una inversión entre dos eventos bien separados merece estudiarse por separado.','hypothesis',NULL,'local@localhost',strftime('%FT%TZ','now','-5 days')),
('g','rings','Prueba con una secuencia invertida','En la secuencia de prueba, al intercambiar los eventos 2 y 3 se conserva la cantidad de cambios pero se pierde el orden.','finding','supported','local@localhost',strftime('%FT%TZ','now','-6 days')),
('h','paths','Cómo definir una trayectoria','Usamos una red ficticia de cinco nodos y registramos todos los trayectos posibles entre dos extremos.','note',NULL,'local@localhost',strftime('%FT%TZ','now','-8 days'));
