# LAP Cerebro · App de Windows

App de escritorio del estudio. Reúne los proyectos de Arquitectura, Arquitectura Interior, Visualización y Administración: plan de entregables con vistos buenos, cronograma personal, reuniones con cliente, comités internos y quién está trabajando en qué. Todo se sincroniza en vivo con el servidor de la oficina (ver `../servidor/LEEME.md`).

## A cargo de cada proyecto

Cada proyecto tiene **2 personas a cargo, máximo 3**: el **Director creativo** (siempre, en todos los proyectos), la **directora o director del proyecto** (obligatorio, otra persona) y, si hace falta, un **apoyo**. Se eligen al crear o editar el proyecto. Quien dirige y el apoyo arman el plan de entregables, lo envían a visto bueno, lo aprueban y editan el proyecto; los dos quedan como integrantes y no dan visto bueno a su propio plan. Si un proyecto viejo quedó dirigido por el Director creativo, el agente Plan avisa para elegir a quien lo dirija.

## Cómo funciona el plan de entregables

1. Quien lidera el proyecto arma el plan: fecha, qué se entrega, área, quién está al mando y para qué reunión es.
2. Lo envía a visto bueno. Cada integrante lo revisa y da su visto bueno o pide cambios.
3. Con todos los vistos buenos, quien lidera lo aprueba (el director puede aprobar sin esperar).
4. Solo entonces cada entregable pasa al cronograma personal de sus responsables, y a cada uno le llega un aviso.
5. Para cambiar un plan aprobado se crea una versión nueva, que vuelve a pedir visto bueno. Al aprobarla se actualizan las tareas sin perder su avance.

## Herramientas del estudio

Cada proyecto tiene, además de su plan y sus tareas:

- **Semáforo** (verde, amarillo, rojo) con una nota de por qué, que ve todo el estudio.
- **Licencias**: trámites de curaduría con radicado, estado, plazo para responder observaciones y vigencia. La app avisa antes de que se venza un plazo.
- **Planos**: listado con su revisión vigente (A, B, C…) y la ruta del archivo; **Envíos** registra qué planos, en qué revisión, se enviaron a quién.
- **Obra**: bitácora de visitas con avance, carpeta de fotos y pendientes que se vuelven tareas.
- **Finanzas** (solo quien lidera, Dirección y Administración): honorarios y cobros por hitos.
- **Plantillas** para arrancar el plan de entregables de cada fase.

En el panel de cada tarea: subtareas, dependencias y **revisión de imágenes**: se elige la imagen desde su carpeta (no se sube a ningún lado) y el equipo deja comentarios con pines sobre ella. Las actas de reuniones y comités tienen compromisos que se vuelven tareas.

En la sección **Estudio**: solicitudes entre áreas (al aceptarlas se vuelven tarea), ausencias, directorio de clientes y proveedores y finanzas del estudio.

**Ausencias:** a quien registró vacaciones, permiso o incapacidad no se le pueden asignar tareas ni entregables del plan que empiecen o se entreguen en esas fechas. Quien asigna ve la advertencia al elegir responsables y la app (y el servidor) no deja guardar. Si la ausencia cae en medio de una tarea larga, solo se avisa.

El botón del sol y la luna arriba cambia entre modo claro, oscuro o el del sistema.

## Oficina y agentes

**Oficina** es el estudio en pixel art, en vista isométrica. Cada persona arma su muñeco y tiene su puesto en la fila de su área; Dirección tiene su oficina de vidrio. Se camina con las flechas (o WASD) o haciendo clic en el piso.

- **Menos texto:** en la vista general cada persona es un punto de color con su estado; con el mouse encima se ve su nombre, estado y tarea. *Mostrar nombres* los deja fijos.
- **Zoom:** clic en el nombre de un área (o en Dirección, Laboratorio, Sala de juntas, Cafetería, Nuevas tecnologías) para verla aislada, con la lista de en qué está trabajando cada persona. Clic en un puesto o en una persona → *Ver su puesto y premios*. *Mi puesto* va al tuyo. Esc o *Ver toda la oficina* para volver.
- **Sala de nuevas tecnologías:** impresoras 3D trabajando, estación de realidad virtual, cortadora láser, granja de render, dron y mesa holográfica.
- **Marca:** símbolo LAP en las paredes y en el piso, *Left Angle Partnership* y la frase *// Diseño de vanguardia con perspectiva global.* en azul brillante, con los signos + y círculos del manual.
- **TV de la sala de estar:** clic en ella (o en *Ranking y anuncios*) para ver en grande los anuncios vigentes y el **ranking de la semana**: entrega a tiempo 3 puntos, agradecimiento recibido 2, pausa activa asistida 1, descanso del Pomodoro 1. El ranking también está en la pantalla de la TV.

Si el muñeco se para de su puesto, el equipo lo ve **fuera del puesto**; En reunión va a la sala de juntas, Almuerzo y En pausa a la cafetería, No molestar lleva audífonos.

**Agentes** son trece muñequitos (los seis primeros, Gestión y los seis de la 2.40, abajo) que revisan el estudio con reglas fijas: Vigía (atrasos y tareas bloqueadas), Agenda (reuniones, actas y avances de comité), Plan (planes y vistos buenos), Equipo (carga y ausencias), Trámites (licencias, planos y revisiones de imagen) y Cuentas (cobros vencidos y por facturar; solo Dirección y Administración). No usan inteligencia artificial ni internet ni consumo de ningún servicio: corren en cada PC con los datos que ya están sincronizados. Viven en el **laboratorio de agentes** de la oficina, disponibles para todos (clic en uno para ver lo que encontró), y lo urgente aparece en Inicio.

## Burbuja, estados y tocar el hombro

**Burbuja (2.25).** El muñeco de cada persona se asoma por el borde de la **pantalla principal**, siempre encima, aunque la app esté minimizada o cerrada en la bandeja (junto al reloj). Es una ventana pequeña del tamaño del muñeco: lo que hay alrededor queda libre. **Clic** en el muñeco abre el menú (estados, Pomodoro, pausa activa, agua, silenciar, ocultar); **doble clic** abre la app; **arrastrarlo** lo lleva a cualquier borde de la pantalla principal. Los avisos salen en una ventana aparte al lado del muñeco: máximo 3 a la vista (lo urgente, los toques y los descansos siempre arriba), «+N avisos más» abre la campana y **Cerrar todos** los quita. Los normales se cierran solos a los 10 s. Si algo no responde, el ícono junto al reloj tiene **Cerrar los avisos de la burbuja** y **Mostrar la burbuja**. Si una ventana de la burbuja se cuelga o se cae, se vuelve a abrir sola. Se esconde mientras alguien presenta o tiene algo a pantalla completa. Además: aviso de Windows, parpadeo y número sobre el ícono de la barra de tareas.

**Estados.** Disponible, No molestar (audífonos), En reunión (va a la sala de juntas), Almuerzo (va a la cafetería) y Fuera (sale de la oficina). Se eligen en la burbuja, en la barra superior o en el perfil. Las reuniones agendadas en la app ponen «En reunión» solas a la hora de inicio y lo quitan al terminar. En No molestar y En reunión los avisos solo suman al contador, sin globito ni sonido; **lo urgente pasa igual**: cambios de fecha de tareas y reuniones, y los mensajes directos de Dirección. Volver caminando al puesto deja a la persona Disponible.

**Sonido.** Un tono suave para lo normal y otro más notorio para lo urgente. Se silencia desde la burbuja o el perfil; lo urgente suena igual.

**Tocar el hombro.** Clic en otra persona en la oficina (o en su perfil) → Tocar el hombro, con un mensaje corto opcional. Le llega a su burbuja con el **nombre completo** de quien toca y tres botones: Voy, En 10 min, Ahora no; la respuesta vuelve a quien tocó. Todos los avisos que nombran a alguien usan nombre y apellido.

## Bienestar, premios y celebraciones

**Pomodoro.** Desde la burbuja o el botón *Pomodoro* de arriba: bloques de 25/5, 50/10 o 90/20 (cada 4 bloques, un descanso largo). Mientras trabajas quedas en No molestar y la burbuja muestra la cuenta regresiva. **El descanso es clave:** suena aunque el sonido esté silenciado, su globito no se cierra solo e insiste cada 2 minutos; se puede pedir 5 minutos más una sola vez. En el descanso quedas "En pausa" y tu muñeco va a la cafetería.

**Pausas activas.** Dirección fija las horas para todo el estudio (Tu perfil → Pausas activas de todo el estudio) y cada quien puede sumar las suyas. A esa hora (lunes a viernes) aparece a todos un aviso a pantalla completa, encima de cualquier programa (Revit, Chrome…) aunque la app esté minimizada, con el fondo difuminado y los colores de la marca, con **Asistir** u **Omitir pausa activa** (y quién ya se sumó); si estás en una reunión, espera a que termine. Los descansos del Pomodoro usan el mismo aviso (Tomar el descanso, +5 min, +10 min u Omitir descanso). Solo lo asistido cuenta para la racha, los premios y el ranking. "Empezar" abre seis ejercicios guiados con tu muñeco (cuello, brazos, hombros, espalda, vista 20-20-20 y caminar).

**Cierre del día.** A la hora que elijas (por defecto 6 p. m.) se pregunta cuánto avanzaste en tus tareas y qué sigue mañana. Actualiza las tareas y queda guardado; en el comité, el botón *Traer mis cierres del día* llena tu avance.

**Racha de bienestar (privada).** En Mi semana: pausas y descansos de la semana, meta de 8 y semanas seguidas cumpliéndola. Solo la ves tú.

**Premios del muñeco.** Planta (5 entregas a tiempo), taza (10 pausas activas), trofeo de la semana (meta de bienestar), cuadro (20 entregas a tiempo), lámpara (3 semanas con la meta) y gorra (40 entregas a tiempo). Se ven en tu puesto de la oficina.

**Celebraciones y cumpleaños.** Confeti en la app y en la burbuja al terminar una tarea a tiempo o cuando se aprueba un plan; en la oficina sale confeti sobre quien termina una tarea. Cada quien pone su cumpleaños (día y mes) en el perfil: ese día tiene globos en su puesto, el equipo recibe un aviso y la app lo celebra al abrir.

**Pantalla de la oficina (TV).** Oficina → *Pantalla de la oficina*: la oficina en grande, la hora, las reuniones de hoy, las entregas de la semana, quién está y los cumpleaños. Para una TV fija, crea una cuenta y que Dirección le ponga el rol *Pantalla de la oficina*: abre siempre así y no aparece como persona.

## Equipo: agradecimientos, anuncios, bienvenida y duraciones reales

**Agradecimientos.** Desde el perfil de un compañero o haciendo clic en su muñeco en la oficina: *Dar las gracias*. Le llega a su burbuja con confeti y queda en Equipo. Con 5 agradecimientos su muñeco gana la medalla de compañerismo.

**Anuncios de Dirección.** Equipo → *Publicar un anuncio*, con fecha hasta la que se muestra. Llega a la burbuja de todos, queda arriba en la app y en la pantalla de la oficina. Si se marca *importante*, suena aunque estén en No molestar.

**Bienvenida.** En Inicio, una lista guiada (armar el muñeco, cumpleaños, conocer la oficina, cambiar el estado, marcar en qué trabajas, ver Mi semana) que se marca sola. Se puede ocultar.

**Cuánto tardan las cosas de verdad.** Con las tareas terminadas, la app calcula cuántos días hábiles toma cada tipo de trabajo (mediana), cuánto se planea y qué tan seguido se entrega a tiempo: Línea de tiempo → *Duraciones*, para todo el estudio o por persona. Al crear una tarea con tipo y fecha de inicio sugiere una entrega realista (con el historial de la persona si tiene al menos 3 de ese tipo) y avisa si quedó corta. Es estadística simple, sin IA.

**Agua.** Opcional en el perfil: un globito suave cada 45 a 120 minutos en horario laboral, botón *Tomé un vaso* y un vaso junto al muñeco de la burbuja que se llena durante el día. Cuenta en tu bienestar privado.

## Respaldo del estudio

En el PC servidor, **Tu perfil → Respaldo del estudio**: se elige una carpeta en un disco externo o en el NAS y una vez al día se guarda ahí una copia completa (las últimas 30). Hay botones para respaldar ahora, abrir la carpeta y restaurar cualquier respaldo; al restaurar, los datos de ese momento quedan guardados aparte en el PC servidor. Si el respaldo falla o lleva más de 2 días sin hacerse, Dirección recibe un aviso y ve un letrero arriba en la app.

## Mi semana y línea de tiempo

**Mi semana** muestra lo que vence en la semana (por día), lo atrasado, lo bloqueado esperando a otros, quién te espera a ti, las reuniones y quién del equipo no estará. Dirección ve además las entregas y atrasos de todo el estudio y la carga de cada persona. Cada lunes llega un aviso con el resumen y la app lo ofrece al abrir la primera vez en la semana.

**Línea de tiempo** junta todos los proyectos en un calendario: por proyecto (con entregas, reuniones con cliente y plazos de licencias) o por persona (tareas, ausencias y carga por semana, en amarillo desde 4 tareas y en rojo desde 6). Escalas de semanas, meses o trimestre y filtro por área. Por ahora es para mirar: las fechas se cambian en cada tarea.

## Actualizaciones

En tu perfil, abajo, está la versión instalada y el botón **Buscar actualizaciones**, que muestra si está buscando, el porcentaje de descarga o el error si algo falla. Los errores también quedan en `%APPDATA%\LAP Cerebro\actualizaciones.log`.

## Instalar en cada PC

1. Descarga `LAP-Cerebro-Setup-x.y.z.exe` desde *Releases* (o desde la ejecución más reciente de *Actions* → artefacto `LAP-Cerebro-Setup`).
2. Ábrelo. Como el instalador no tiene firma digital paga, Windows puede mostrar **"Windows protegió su PC"**: haz clic en **Más información → Ejecutar de todas formas**.
3. Al abrir la app, busca sola el servidor del estudio en la red y se conecta. Si es el primer PC, ofrece **Usar este PC como servidor del estudio**: elígelo en el PC que siempre está prendido (ver `../servidor/LEEME.md`).
4. Crea tu cuenta con tu correo @laparq.com y elige tu equipo.
5. Desde ese momento la app se abre sola al prender el PC y te deja conectado con el equipo. Cerrar la ventana la deja en la bandeja junto al reloj, para que sigas apareciendo conectado; para salir del todo, clic derecho en el ícono → Salir. El arranque automático se puede apagar en Tu perfil (en el PC servidor conviene dejarlo encendido).

## Actualizaciones automáticas

Cada PC busca versiones nuevas en *Releases* de GitHub al abrir la app y cada 4 horas. La descarga ocurre en segundo plano y la app muestra el aviso **«LAP Cerebro x.y.z está lista»** con el botón **Reiniciar y actualizar**. Si nadie lo pulsa, se instala sola la próxima vez que se cierre la app.

Para publicar una versión nueva: sube el número de `version` en `package.json` y, en GitHub, ve a *Actions → App de Windows y servidor → Run workflow*, marca **Publicar** y ejecútalo (o sube un tag con ese número, por ejemplo `v2.1.1`). GitHub Actions arma el instalador y lo publica en *Releases*; desde ahí cada PC se actualiza sola. Solo se actualizan solos los PC que ya tienen la 2.1.0 o posterior; la 2.0 se instala a mano una última vez.

## Integración con Windows y Google

- **Abrir carpeta**: el botón de carpeta junto a cada ruta la abre en el Explorador. Por seguridad solo abre carpetas; si la ruta es un archivo, lo muestra seleccionado y nunca lo ejecuta.
- **Elegir…**: al editar un render, elige la carpeta con el explorador de Windows en vez de escribir la ruta.
- Avisa si la carpeta de un render guardado no existe desde ese PC (unidad de red desconectada o ruta mal escrita).
- La sesión se guarda cifrada con la protección de datos de Windows, atada a tu cuenta de Windows.
- Los avisos (tareas asignadas, planes por revisar, reuniones, recordatorios) llegan como notificaciones de Windows; al hacer clic abren lo que corresponde.
- En cada reunión, **Agendar en Google Calendar** abre tu calendario con todo ya llenado: título, fecha, invitados y el contenido que se revisará. Al guardarla, Google le agrega el enlace de Meet; pégalo en la reunión para que todo el equipo lo tenga a mano.
- Funciona sin internet: tipografías y librerías van dentro de la app. Solo necesita llegar al servidor de la oficina.

## Desarrollo

```bash
npm install
```

```bash
npm run vendor
```

```bash
npm run bundle-server
```

```bash
npm start
```

El instalador se arma en GitHub Actions (`.github/workflows/windows.yml`) en una máquina Windows. Para publicar una versión, sube un tag:

```bash
git tag v2.1.1 && git push origin v2.1.1
```

| Archivo | Para qué sirve |
|---|---|
| `main.js` | Ventana, bandeja, arranque con Windows, sesión cifrada, avisos, actualizaciones y carpetas. |
| `host.js` | El servidor dentro de la app y la búsqueda del servidor en la red. |
| `server-bundle/` | Se arma al construir: PocketBase y las reglas de `../servidor` que viajan dentro del instalador. |
| `preload.js` | Puente mínimo entre la interfaz y Windows. |
| `src/js/core.js` | Áreas, estados, fases, fechas y utilidades. |
| `src/js/store.js` | Conexión, sincronización en vivo, consultas y acciones. |
| `src/js/ui.js`, `src/js/sheets.js` | Piezas comunes: tablero, cronograma, archivo y formularios. |
| `src/js/views-*.js`, `src/js/app.js` | Las pantallas y el marco de la app. |
| `src/vendor/` | PocketBase, Preact y htm, y las tipografías Hanken Grotesk y Geist Mono (licencia OFL). |
| `build/icon.ico` | Ícono de la app, con el símbolo de LAP. |

La tipografía corporativa Whyte es de pago; la app usa Hanken Grotesk como sustituta con los mismos pesos (Light, Book, Medium). Con una licencia de escritorio de Whyte se puede cambiar en `src/styles.css`.

## Libretas y actas de obra (2.20)

- **Libretas** (menú lateral): cada persona tiene **Mi libreta**, su página personal con notas, pendientes propios y bloques vivos (mis tareas, reuniones de la semana, próximas entregas, mis proyectos). Puede crear más libretas:
  - **Página**: bloques como en Notion. `/` para elegir el tipo (título, lista, casilla, destacado, imagen, enlace…), atajos `#`, `-`, `1.`, `[]`, `>`, `---`; `@` para mencionar a una persona (le llega un aviso) o un proyecto. Se pegan imágenes con Ctrl+V. Los bloques se reordenan arrastrando.
  - **Tablero libre** (mini Miro): notas de colores, textos, imágenes, enlaces y marcos donde se quiera; rueda para acercar, arrastrar el fondo para moverse, soltar o pegar imágenes.
  - Plantillas: notas de reunión, pendientes, brief de cliente, checklist antes de entregar, referentes, lluvia de ideas, moodboard.
  - **Compartir**: la dueña elige quién puede **ver** y quién puede **editar**. Quien edita no puede borrarla ni compartirla. Aparece en *Compartidas conmigo* y llega un aviso.
- **Actas de obra** (proyecto → Obra): numeradas por proyecto; datos de la visita, avance, asistentes del equipo y externos, temas, compromisos del equipo (se vuelven tareas) y de contratistas o cliente, pendientes del acta anterior, fotos con nota, firmas en pantalla y **PDF con la marca LAP**. Al cerrarla ya no se cambia, salvo Dirección.
- **Entregar** en cada tarea, junto a «Estoy trabajando en esto»: la marca como terminada.

## Gestión: presupuestos, costos, pagos, caja, horas y rentabilidad (2.21)

**Quién la ve.** El área nueva **Gestión** (en el perfil de cada persona) junto con Dirección y Administración ven el menú *Gestión* y la pestaña *Finanzas* completa de cada proyecto. Quien lidera un proyecto ve la parte de su proyecto. El resto del equipo no ve valores.

**Pestañas de Gestión**
- **Tablero:** contratado, cobrado, lo que nos deben (y lo vencido), por facturar, lo que debemos a proveedores, gastos fijos, caja al cierre del mes y horas del mes (con las extra). Semáforo de los proyectos, flujo de caja, rentabilidad por proyecto y lo que dice el agente de Gestión.
- **Mapa de proyectos:** una tarjeta por proyecto con el semáforo y barras de entregas, cobrado, pagado a proveedores, costos y horas.
- **Estado de pagos:** cliente (contrato, facturado, pagado, nos debe, por facturar) y proveedores (contratos, adicionales, pagado, les debemos).
- **Presupuesto y costos:** presupuesto por capítulo contra lo gastado. Se importa desde Excel.
- **Flujo de caja:** ingresos y egresos por mes, reales y proyectados, con el saldo. Suma los cobros, los pagos a proveedores, los gastos fijos y los movimientos que se registren o importen.
- **Gastos fijos:** arriendo, servicios, nómina, software… Se reparten entre las horas trabajadas para que la rentabilidad incluya lo que cuesta la oficina.
- **Horas y rentabilidad:** horas de cada persona y de cada proyecto, en horario y extra, con su costo. Aquí se pone el **costo por hora** de cada persona.
- **Ajustes:** horario (8:45 a 6:00), almuerzo (1:15 a 2:00 de lunes a jueves), **recargo de la hora extra** (se pone a mano), saldo inicial de caja, margen objetivo y si se reparten los gastos fijos.

**Proveedores.** El cliente le paga al estudio el 100 % y el estudio les paga a los proveedores. Cada contrato lleva sus pagos y, **aparte**, sus adicionales (solo los aprobados suman a lo que se debe).

**Importar Excel.** Botón *Importar Excel*: se elige qué es (presupuesto, control de costos o flujo de caja), el proyecto, el archivo y la hoja. La app encuentra la fila de títulos y adivina las columnas; se pueden corregir antes de importar. En el presupuesto, las filas sin cantidades son títulos de capítulo y los subtotales se saltan. Entiende números como `$ 1.234.567,89` y fechas `05/11/2026`.

**Horas automáticas.** Mientras alguien tiene una tarea con «Estoy trabajando en esto» y la app abierta, cada minuto cuenta para el proyecto de esa tarea. Antes de las 8:45, después de las 6:00, en el almuerzo o el fin de semana cuenta como **extra** (y cuesta más con el recargo). No cuenta si la persona lleva más de 10 minutos sin tocar el computador ni si está en almuerzo, pausa o fuera. El viernes cada uno elige en su perfil si almuerza de 12 a 1 o de 1 a 2.

**Semáforo.** Cada proyecto se mide en entregas, cobros, costos, horas y margen; el color general es el peor de los cinco.

**Premio de la semana.** El lunes se guarda quién ganó el ranking de la semana anterior. Esa persona lleva una corona en su muñeco toda la semana y aparece arriba del ranking.

## Bot de Telegram (2.22)

Para usar Cerebro desde el celular, por ejemplo en obra, sin depender del computador.

**Conectarlo (una sola vez, Dirección).** En Telegram, buscar **@BotFather**, enviarle `/newbot`, ponerle nombre (por ejemplo "LAP Cerebro") y copiar la clave que entrega. En Cerebro: tu perfil → **Telegram** → pegar la clave → **Conectar**. La clave queda solo en el servidor; nadie del equipo la puede ver. No hay que abrir el NAS a internet: el servidor le pregunta a Telegram cada pocos segundos si hay mensajes.

**Vincular cada persona.** Perfil → Telegram → **Vincular mi Telegram** → **Abrir Telegram** → tocar *Iniciar*. Si no abre, buscar el bot y enviarle el código que aparece (vence en 30 minutos).

**Qué se puede hacer (etapa 1)**
- 📋 **Mis tareas**: ver las tareas abiertas, marcar "Estoy trabajando en esto" y **Entregar** (pide confirmación). Solo las tareas asignadas a uno.
- 🟢 **Mi estado**: Disponible, No molestar, En reunión, Almuerzo, En pausa, **En obra** o Fuera.
- 🔔 **Avisos**: llegan al celular. Por defecto solo cuando la persona no está en el computador (se puede cambiar a *Siempre* o *Nunca* en el perfil). Con "No molestar" llegan en silencio, salvo lo urgente. Cuando alguien te toca el hombro se responde con *Voy*, *En 10 min* o *Ahora no*.

**Etapa 2 (2.23): obra.** Quien es de Arquitectura, Arquitectura Interior o Dirección ve además en el menú del chat:
- 📝 **Acta de obra**: se elige el proyecto y el bot pregunta paso a paso: clima, asistentes (`Nombre - cargo - empresa`, uno por línea), avance, temas, compromisos (`Qué - responsable - fecha`) y fotos con su descripción. Si el responsable de un compromiso es alguien del estudio, se le crea la tarea. El acta queda como **borrador** numerado en la pestaña Obra; las firmas y el PDF se hacen en Cerebro. Si ese día ya hay un borrador de la misma persona en el proyecto, se sigue ese.
- 📷 **Fotos de obra**: fotos sueltas con su descripción; quedan en la galería *Fotos de obra* de la pestaña Obra del proyecto.
- 📌 **Pendiente**: lo que falta en obra se vuelve una tarea para quien dirige el proyecto (con aviso), para dentro de una semana. Se puede mandar con foto.
- Escribir **cancelar** deja lo que se esté haciendo (el acta queda como borrador).

**Etapa 3 (2.24): dinero.** Quien es de Administración, Gestión o Dirección ve además:
- 💸 **Gasto**: se elige el proyecto (o *De la oficina*) y se manda la foto de la factura con el pie `valor - qué es - proveedor - factura`; luego se toca el tipo (material, mano de obra…). Va a los costos del proyecto o, si es de la oficina, a la caja como egreso. El valor se puede escribir como `350.000`, `350k` o `1,5 millones`.
- 💵 **Pago a proveedor**: proyecto → contrato → del contrato o de un adicional → `valor - concepto - factura`, con foto del comprobante si se quiere. Responde cuánto se le sigue debiendo y avisa si se le pagó de más.
- 🧾 **Cobro recibido**: se elige el cobro pendiente del cliente y se marca como pagado hoy.
- 📊 **Consultar**: resumen de un proyecto (cliente, proveedores, presupuesto) o resumen general.
- La foto de la factura o del comprobante queda guardada: en Gestión, los gastos y pagos con 📎 la muestran al abrirlos.

Próxima etapa: aprobaciones y resumen del día para Dirección.

## Festivos, días hábiles y premio del ranking (2.26)

**Festivos de Colombia.** Cerebro conoce los festivos (fijos, los de la Ley Emiliani que pasan al lunes y los de Semana Santa). Se usan así:
- **Ausencias** en **días hábiles** (lunes a viernes sin festivos). Al registrar una se ve cuántos días hábiles son y qué festivos caen en medio; escribir un número de días hábiles calcula la fecha final (útil para vacaciones).
- Al poner una tarea que empieza o se entrega en festivo o fin de semana, aparece un aviso.
- En Mi cronograma y en la Línea de tiempo los festivos se ven marcados.
- En Gestión, un festivo trabajado cuenta como hora extra.

**Premio del ranking.** Administración o Dirección ponen el premio, **de la semana o del mes** (por ejemplo "almuerzo pagado"). Mientras no esté puesto, les aparece una franja en Inicio, un aviso cada mañana (también por Telegram) y un hallazgo del agente de Equipo. El premio se ve arriba del ranking (en la app, la oficina y la TV). Al cerrar el período, quien más puntos tenga lo gana, recibe la celebración con el texto del premio y lleva corona durante el período siguiente. En modo mensual, el ranking suma los puntos de las semanas del mes.

## Ausencias por horas y tareas con hora (2.27)

- **Tareas con hora (opcional).** Junto a la fecha de inicio y de entrega hay un campo de hora. Se ve en las listas ("Hoy · 4:30 pm") y una entrega de hoy cuya hora ya pasó se marca atrasada.
- **Ausencias por horas.** En Ausencias, "Sale a las" (el primer día, desde esa hora) y "Llega a las" (el último día, hasta esa hora). Vacíos = todo el día, como antes.
- **Choques.** Si la tarea empieza o se entrega mientras la persona no está (con hora, o un día completo), Cerebro **no deja asignarla**. Si ese día la persona sale o llega a cierta hora y la tarea no tiene hora, solo **avisa** a quien asigna, para que le ponga hora o confirme.
- **Telegram: 🕔 Me ausento** (para todos). Día (hoy, mañana o escrito, como `25/11`) → todo el día, "Salgo a las…" o "Llego a las…" (botones o escrita, como `3:30 pm`) → tipo. El bot avisa qué entregas propias chocan y deja **cancelar** la ausencia.

## Muñeco, premios, pausas y cumpleaños (2.28)

- **Más colores para el muñeco**: 12 colores de ropa nuevos (Taupe, Vinotinto, Verde oliva, Azul marino, Terracota, Mostaza, Lavanda, Menta, Beige, Salmón, Petróleo y Gris oscuro) y 4 de pelo (Caoba, Platinado, Taupe y Morado).
- **Premios de la semana** (se reinician cada lunes): Trofeo de la semana, Rayo de puntualidad (3 entregas a tiempo), Estrella del equipo (2 agradecimientos) y Gota de agua (meta de agua 3 días).
- **Premios para siempre** (no se pierden): planta, taza, cuadro, lámpara, medalla, gorra y, nuevos, **gafas** (25 pausas activas) y **bufanda** (10 semanas cumpliendo la meta) para el muñeco.
- **Pausa activa con más ejercicios**: estiramiento lateral, sentadillas, marcha en el puesto, muñecas y manos, brazo cruzado y puntillas, además de los de antes. Cada pausa arma una rutina distinta de 6 ejercicios según el día y la hora, y el muñeco hace cada movimiento.
- **Cumpleaños**: desde 10 días antes, todo el equipo (menos quien cumple) ve al abrir la app una ventana grande en el centro con el muñeco de la persona: "No olvides el cumpleaños de…, es en N días". No bloquea: se cierra con Entendido, Esc o clic afuera, y vuelve a salir al día siguiente.

## Más de un apoyo por proyecto (2.28.2)

- En el formulario del proyecto, **A cargo del proyecto** va en este orden: Director creativo (siempre), Dirige el proyecto, Apoyo y, debajo, **＋ Agregar apoyo** para sumar más personas (Apoyo 2, Apoyo 3…). Cada apoyo extra se quita con ✕.
- Todos los apoyos tienen los mismos permisos que quien dirige: editan el proyecto, arman y aprueban el plan, ven las finanzas del proyecto y reciben sus avisos (también en Telegram). Nadie puede repetirse ni ser apoyo y director del proyecto a la vez.

## Nómina y contratos con el cliente (2.29)

- **Gestión → Nómina**: de cada persona, salario base y variable (salario = base + variable) y descuentos (préstamos, anticipos…) con "＋". Cerebro calcula:
  - prestaciones y aportes de ley **solo sobre la base** (cesantías, intereses, prima, vacaciones, pensión, ARL, caja; salud, SENA e ICBF si LAP no está exonerada) y el auxilio de transporte si gana hasta 2 mínimos;
  - el **costo mensual para LAP** y el **costo por hora de cada mes**: lunes a jueves de 8:45 am a 6:00 pm (45 min de almuerzo) y viernes de 7:30 am a 4:30 pm (1 h de almuerzo), sin festivos. El almuerzo lo paga LAP, así que su costo se reparte en las horas trabajadas;
  - lo que se paga: salario + auxilio − salud y pensión del empleado − descuentos, en el mes y en cada quincena.
- El costo de las horas de cada proyecto usa el costo por hora del mes en que se trabajó. Gastos fijos muestra lo que cuesta LAP al mes con la nómina.
- **Contrato con el cliente** (Finanzas del proyecto → Calculadora), a LAP o a JC:
  - **Diseño**: valor + IVA = valor total; − retención en la fuente, ReteIVA y ReteICA = monto a recibir. Adicionales con "＋", cada uno con su IVA y sus retenciones.
  - **Obra (AIU)**: costo directo + administración % + imprevistos % + utilidad % + IVA sobre la utilidad = valor total; − retenciones = monto a recibir.
- **Gestión → Ajustes**: horario del viernes aparte, porcentajes de ley de la nómina (mínimo y auxilio de 2026 por defecto) y los % de IVA y retenciones para LAP y JC, en diseño y en obra.
- Arreglo: los costos por hora, las horas registradas a mano y los materiales no se estaban cargando en la app.

## Jornada, reuniones, clientes y plazos realistas (2.30)

- **Marcar la tarea es obligatorio** en el horario de LAP. Si alguien está Disponible o No molestar y no tiene tarea marcada, sale una ventana en el centro que no se cierra hasta que elige una tarea, crea una nueva o dice que está en reunión, en pausa o fuera. No sale en el almuerzo, en ausencias ni fuera del horario.
- **¿Asististe a la reunión?** A los 40 minutos de empezar una reunión, a cada invitado se le abre la app con la pregunta. Si responde Sí, lo lleva directo al acta; si No, queda anotado.
- **Cierre del día con proyectos.** Si casi no se marcaron tareas (menos de 1 hora medida), el cierre pide en qué proyectos se trabajó: medio día o todo el día. Esas horas cuentan en Gestión. También se puede marcar "Hoy almorcé trabajando en el puesto": cuenta como hora extra del proyecto.
- **Reuniones que se repiten**: al agendar, "Se repite" cada semana, cada 15 días o cada mes, hasta una fecha. Al editar una, se puede aplicar el cambio a las siguientes; al borrarla, "solo esta" o "esta y las siguientes". Los invitados reciben un solo aviso por la serie.
- **Directorio: clientes** solo con nombre o razón social, identificación (CC, NIT o CE) y proyectos asociados.
- **Plazos realistas**: no se puede guardar una entrega más corta de lo que esa persona suele tardar en ese tipo de tarea (por ejemplo, un render para el mismo día si suele tardar 3 días). Usa el historial propio desde 3 tareas terminadas de ese tipo y, antes, el del estudio. El aviso dice cuál es la fecha más cercana posible. Los días se cuentan hábiles, sin festivos.

## Clientes del directorio en los proyectos (2.30.1)

- Al crear o editar un proyecto, el **cliente se elige del directorio** (ya no se escribe a mano). Si no existe, "＋ Nuevo cliente…" lo crea ahí mismo con su nombre o razón social y CC/NIT. El proyecto queda solo en "Proyectos asociados" del cliente.
- Los proyectos de antes conservan el nombre del cliente que tenían; al editarlos, Cerebro pide elegirlo del directorio.
- Cada cliente tiene su **carpeta de documentos** (RUT, cámara de comercio…): una carpeta de la red o de Dropbox, o un enlace https. Su tarjeta en el directorio la abre con "Documentos (RUT…)"; si falta, lo indica. Cerebro solo guarda la ruta o el enlace, no toca los archivos.

## Por qué no se ve el muñeco (2.30.2)

- Si "Mostrar la burbuja" está activado pero el muñeco no se ve, el menú del ícono junto al reloj ahora dice por qué: hay una app en **pantalla completa** (render, presentación, video o juego; vuelve solo al salir de ella) o **no hay sesión iniciada** en LAP Cerebro.

## Retenciones por concepto, UVT y ReteICA de Bogotá (2.31)

- **Gestión → Ajustes → Contratos con clientes**:
  - valor de la UVT del año (2026: $52.374), IVA y ReteIVA (% del IVA);
  - tabla editable de **conceptos de retención en la fuente** con su tarifa y su base mínima en UVT (Cerebro muestra la base en pesos): honorarios y consultoría (11% persona jurídica, 10% natural), servicios generales (4% / 6%, desde 2 UVT), contratos de construcción y urbanización (2%, desde 10 UVT), compras generales (2,5% / 3,5%, desde 10 UVT), arrendamientos, transporte de carga, aseo y vigilancia; se agregan más con "＋";
  - **ReteICA (SHD)**: tipos de cliente con su tarifa por mil.
- **Directorio → cliente**: si está inscrito en Bogotá (practica ReteICA), su tipo de cliente para la tarifa, y si practica ReteIVA.
- **Contrato con el cliente**: "Retenciones que aplica": concepto de retención en la fuente (por defecto honorarios en diseño y construcción en obra), ReteIVA y ReteICA, que se marcan solos según el cliente y se pueden cambiar.
- **Cálculo**: la retención en la fuente y el ReteICA van sobre el valor antes de IVA; en obra, sobre el subtotal AIU (costo directo + A + I + U) sin el IVA de la utilidad. El ReteIVA va sobre el IVA. Si un pago es menor que la base mínima del concepto, no se retiene y el desglose lo dice.
- Las tarifas vienen con los valores más comunes; confírmenlas con el contador.

## Pausa activa en todas las pantallas y bloqueada hasta terminar (2.32)

- El aviso de la pausa activa (y el del descanso del Pomodoro) sale en **todas las pantallas** del computador, cada una con su fondo difuminado. Ningún programa se puede poner encima, y Escape o Alt+F4 no lo cierran.
- Al tocar **Asistir**, las pantallas **siguen bloqueadas** y la rutina se hace ahí mismo: el muñeco haciendo cada ejercicio, el tiempo que falta y los pasos.
- **"Terminar y volver a trabajar"** solo se activa cuando se acaba el tiempo, y hasta tocarlo no se puede volver a trabajar.
- La pausa solo suma a la racha, los premios y el ranking si se hace completa y se toca Terminar. "Salir sin terminar" queda para emergencias y **no suma puntos**.
- Lo mismo pasa con la pausa que se empieza a mano desde el muñeco.

## Anuncios de cualquiera del equipo, en el centro de la pantalla (2.33)

- **Cualquiera del equipo** publica un anuncio con el botón "📣 Anuncio para todos" (en Inicio y en Equipo): texto y hasta qué fecha se muestra.
- A los demás se les **abre la app** y el anuncio sale en una **ventana grande en el centro**, con el muñeco de quien lo publicó. Se cierra con "Entendido" y no vuelve a salir. También llega a la burbuja y queda en la TV de la oficina hasta la fecha.
- Cada quien edita o quita sus propios anuncios. Marcar un anuncio como **importante** (suena aunque estén en No molestar) y editar los de otros sigue siendo de Dirección.

## Arreglo: el estado vuelve después de la pausa activa (2.33.1)

- Al tocar "Terminar", el estado vuelve al de antes de la pausa y Cerebro revisa a los 4 y a los 15 segundos que de verdad cambió; si no, lo vuelve a intentar.
- Si la app se cierra o se reinicia a mitad de una pausa activa, al volver a abrirla el estado ya no se queda en "En pausa": vuelve solo al de antes.
- Si un Pomodoro termina su bloque en medio de una pausa activa, su aviso de descanso espera a que acabe la pausa en vez de taparla.

## Adicionales también en obra (2.33.2)

- En los contratos de **obra (AIU)** ya se pueden agregar adicionales con "＋", igual que en diseño. De cada adicional se pone su **costo directo**; Cerebro le aplica los mismos % de administración, imprevistos y utilidad del contrato, el IVA sobre su utilidad y las mismas retenciones, y suma todo al monto a recibir.

## Pestañas, contrato de diseño y obra, pagos en efectivo y visto bueno del plan (2.34)

- **Pestañas**, como en un navegador: cada proyecto, reunión, acta o libreta que se abre queda en su pestaña, arriba de la app. Inicio y las demás secciones van en la pestaña principal. Al volver a una pestaña queda donde estaba (por ejemplo, en Finanzas del proyecto, a la misma altura). Se cierran con ✕ o con clic del medio; Ctrl+Tab pasa a la siguiente. Se recuerdan al volver a abrir la app.
- **Contrato con el cliente por diseño y por obra a la vez**: en la calculadora se marca "Se contrató el diseño" y/o "Se contrató la obra (AIU)". Cada uno con su empresa (LAP o JC), sus adicionales y sus retenciones. En Finanzas del proyecto se ven los dos y el total.
- **Pagos en efectivo**: "Se paga en efectivo" en el diseño o en la obra, y la casilla "Efectivo" en cada adicional. Ese valor va sin IVA ni retenciones.
- **Cobros del cliente por diseño y por obra**: cada cobro dice si es de diseño o de obra, y el panel del cliente muestra contrato, pagado, lo que debe y lo que falta por facturar de cada uno.
- **Visto bueno del plan**: el plan se envía solo a los integrantes que tienen entregables asignados en él. Quien está en el proyecto para supervisar, o sin tareas en ese plan, no tiene que dar visto bueno.

## Oficina: cafetería, letreros, "Mi puesto" y premios (2.35)

- **Cafetería**: el sofá, la mesa, la barra y la lámpara se dibujan cada uno a su profundidad, así que quien está en la barra o en la mesa se ve por delante y ya no queda tapado.
- **Letreros de las áreas** más pequeños y discretos, al lado de cada fila de puestos (antes del primero), para que no tapen los puestos ni el clic. Siguen sirviendo para acercarse.
- **Mi puesto**: el botón abre un espacio propio en grande: escritorio, silla, ventana, el muñeco (con gafas, bufanda o gorra si las ganó) y todos los premios en su lugar: el cuadro en la pared, la planta grande en la esquina, la lámpara y la taza en el escritorio, y trofeos y medallas en la repisa. Lo que falta por ganar se ve como una silueta, y al lado la lista con lo que falta para ganarlo.
- **Visitar el puesto** de alguien: desde el menú de la persona o el panel de su puesto en la oficina.
- **Premios iguales a lo prometido**: en los escritorios de la oficina y en "Mi puesto" se dibujan con el mismo pixel art del panel de premios.

## Chat interno (2.36)

- **Chat** en el menú lateral, con el número de conversaciones sin leer.
- **1 a 1** con cualquiera del equipo ("＋ Nuevo" → Con una persona, o "Escribirle" desde su perfil o desde su muñeco en la oficina) y **grupos** que crea cada quien (nombre e integrantes; quien lo crea puede agregar o quitar personas, y cualquiera puede salirse).
- **Grupo del proyecto**: no se crea solo. En el proyecto aparece "Crear chat del proyecto" para quienes están en él; quien lo pide lo crea con todo el equipo del proyecto y el Director creativo, y quien entra después al proyecto entra al grupo.
- Mensajes **en vivo**, con día y hora, "escribiendo…" y "Visto" en los 1 a 1. Enter envía y Shift+Enter baja de línea.
- **Adjuntar** imágenes (se ven en el chat) y archivos de hasta 25 MB (también pegando una captura), y **enlazar** una tarea, un proyecto o una reunión, que queda como enlace clickeable.
- **Editar y borrar** los mensajes propios (pasa el mouse sobre el mensaje). El editado dice "editado"; el borrado queda como "Mensaje eliminado".
- **Avisos**: sonido, aviso de Windows y globito en el muñeco cuando llega un mensaje, salvo en No molestar, reunión o pausa (el mensaje queda sin leer).
- **Privacidad**: cada conversación y sus archivos solo los ven sus integrantes. Nadie más, ni Dirección; el servidor lo impide.

## El plan se aprueba solo, pestañas legibles y actualización obligatoria (2.37)

- **Plan de entregables**: cuando el último integrante da su visto bueno, el plan se aprueba solo y cada entregable pasa de una vez al cronograma de su responsable (antes quedaba esperando a que quien dirige tocara "Aprobar"). Los planes que ya tenían todos los vistos buenos se aprueban solos en los siguientes 10 minutos.
- **Pestañas** y **chat** se leen bien en el tema oscuro.
- **Actualización obligatoria**: cuando hay una versión nueva lista, sale una ventana en el centro que no se puede cerrar, con el botón "Actualizar ahora". La app busca versiones nuevas cada 30 minutos (antes, cada 4 horas).

## Quién da visto bueno al plan (2.37.3)

- Dan visto bueno **solo quienes tienen entregables asignados en ese plan, menos quien lo armó**: al crearlo, ya lo está aprobando. Quien dirige o es apoyo y no tiene entregables en el plan no tiene que darlo. Cuando todos los que tienen entregables lo aceptan, el plan se aprueba solo y pasa a los cronogramas.

## Resumen de lo nuevo al actualizar (2.37.2)

- La ventana de "Actualización obligatoria" muestra un resumen corto de lo que trae la versión nueva. Sale de app/NOVEDADES.md (una línea "- …" por cambio), que se actualiza con cada versión y queda como notas del release.

## Responder el chat desde el muñeco (2.38)

- Cuando llega un mensaje y la app no está al frente, el globito del muñeco muestra **de quién es** ("Mensaje de Víctor Viz", o el nombre del grupo), **los últimos mensajes** que escribió y un campo **"Responder a…"**. Enter envía (Shift+Enter baja de línea) y el globito confirma "✓ Enviado a …". "Abrir chat" lleva a la conversación completa.
- Si la persona escribe varias veces seguidas, los mensajes se juntan en el mismo globito (sin borrar lo que estás escribiendo). El globito no se cierra mientras escribes la respuesta.

## Tamaño de las tareas, ajustes rápidos y carga de cada persona (2.39)

- **Tamaño** de cada tarea y de cada entregable del plan: **Ajuste rápido**, **Normal** (por defecto; lo de antes queda así) o **Grande**. El plazo realista se calcula con lo que esa persona suele tardar en ese tipo **y tamaño** de tarea.
- **Ajuste rápido**: no se bloquea por plazo (puede ser para el mismo día), pero:
  - si se le asigna a otra persona, ella lo **confirma** ("Sí, es un ajuste" / "No, es más grande"). Si dice que no, pasa a normal, la entrega se mueve a lo que suele tardar y se le avisa a quien la asignó;
  - **Dirección define por área qué tipos nunca pueden ser ajuste rápido** (Equipo → "Qué nunca puede ser «ajuste rápido»"). Viene marcado: Render en Visualización;
  - si al terminarlo tardó **más de un día hábil**, se reclasifica solo como normal y se avisa a quien lo pidió.
- **Para el mismo día**: si se le asigna a otra persona, hay que escribir **por qué es urgente**.
- **Carga**: al asignar, Cerebro suma lo que la persona ya tiene comprometido (lo que suele tardar en cada tarea abierta, menos lo que ya avanzó) y, si con la nueva tarea no le alcanzan los días hábiles hasta alguna entrega, no deja guardarla: dice con qué tarea choca y que hay que mover una fecha, asignarla a otra persona o pedirle a quien dirige que decida qué va primero.
- **A la vista**: el agente de Equipo avisa cuando en un proyecto hay varios "ajustes" que no lo eran o cuando alguien pide muchas entregas para el mismo día; Gestión → Tablero muestra las **entregas exprés** del mes por proyecto y por quién las pidió.

## Actualizaciones cada 10 minutos (2.39.1)

- La app busca versiones nuevas 15 segundos después de abrirla y luego cada 10 minutos (antes, cada 30). Cuando encuentra una, la descarga y sale la ventana obligatoria con el resumen de lo nuevo.

## Seis agentes nuevos (2.40)

Siguen siendo reglas fijas, sin inteligencia artificial ni consumo de ningún servicio. El laboratorio de la oficina ahora tiene las consolas en tres columnas para que quepan todos.

- **Cliente:** proyectos sin reunión con el cliente hace más de 3 semanas (y sin ninguna agendada), compromisos de reuniones con el cliente atrasados, envíos «para aprobación» de hace más de 10 días sin reunión ni envío después, proyectos sin cliente del directorio y clientes sin CC/NIT o sin carpeta de documentos.
- **Obra** (proyectos en fase Obra): más de 14 días sin visita ni acta, sin fotos de la semana, actas en borrador, compromisos del acta vencidos, adicionales del proveedor con más de 7 días sin respuesta, avance de obra 15 puntos o más por debajo del tiempo transcurrido y capítulos que ya van entre el 90% y el 105% del presupuesto.
- **Ritmo** (solo lo ve Dirección): 3 o más de las últimas 4 semanas con 3 h extra o más, 4 o más entregas exprés recibidas en 30 días, dos semanas trabajando sin pausas activas y más de un año sin vacaciones (o sin vacaciones registradas si lleva más de 6 meses en Cerebro).
- **Archivo:** proyectos sin carpeta, entregables terminados sin ruta y proyectos sin el contrato en la calculadora (esto último solo Dirección y Administración).
- **Calendario:** entregas y reuniones de las próximas 3 semanas que caen justo después de un puente o festivo, dos personas de la misma área de vacaciones a la vez y entregas de quien sale de vacaciones en las próximas 3 semanas que vencen apenas regresa.
- **Cierre:** cuando un proyecto se cierra o pasa su entrega final revisa lo que queda: tareas abiertas, cobros sin pagar, entregables sin ruta, licencias aprobadas sin vigencia, documentos del cliente y **fotos finales** (campo nuevo en los datos del proyecto: carpeta o enlace de las fotos). A Dirección y Administración les da además el resumen de cierre: duración real contra la planeada, horas contra las presupuestadas y margen final.

## Agentes que caminan por la oficina (2.41)

El laboratorio (y la oficina de Dirección encima) es más ancho: las consolas van en cuatro columnas con pasillos entre filas. Cada robot trabaja en su consola y cada tanto sale a «revisar» algo: el puesto de alguien a quien le encontró un pendiente (lo que ves depende de lo que te toca a ti), o el lugar de su oficio: Obra y Cierre a la maqueta, Agenda, Plan y Cliente a la sala de juntas, Trámites y Archivo a la biblioteca, Calendario a la TV, Ritmo a la cafetería, Cuentas y Gestión a las filas de Administración y Gestión. Allí se queda unos segundos (tres puntos sobre la cabeza) y vuelve. Nunca sale más de un tercio a la vez. Es solo animación: no cambia ningún dato, y clic en un robot (donde esté) abre lo que encontró.

## Dos direcciones: oficina y fuera (2.42)

La app recuerda dos direcciones del servidor: la de la red de la oficina y la de fuera (la de Tailscale, por ejemplo `100.81.128.5:8090`). Al abrir prueba las dos a la vez y entra por la que responda, empezando por la última que sirvió. Si se pierde la conexión, a los pocos segundos revisa si la otra responde y se pasa sola, sin cerrar la sesión; un aviso dice por cuál quedó conectada.

- **Dirección** la guarda una sola vez en **Tu perfil → Desde fuera de la oficina → Configurar**. Queda en los ajustes del estudio y cada PC la aprende sola la próxima vez que se conecta en la oficina.
- En un PC nuevo (por ejemplo el de la casa), en **Conectar → Escribir la dirección a mano** hay un segundo campo opcional para la dirección de fuera.
- Para entrar desde fuera, Tailscale tiene que estar abierto y conectado en ese PC.

## Fase Liquidación (2.43)

Los proyectos tienen una fase nueva, **Liquidación**, entre Obra y Cerrado: la obra ya se entregó y se están cerrando cuentas (cobros finales, actas, documentos). Se elige en los datos del proyecto → Fase. El agente **Cierre** empieza a revisar la lista de cierre (tareas abiertas, cobros sin pagar, entregables sin ruta, fotos finales…) desde que el proyecto entra en Liquidación, sin esperar a que se cierre. El servidor del NAS recibe la fase al actualizarse solo (máximo 30 min, o reiniciando el contenedor).

## Respaldo en el NAS (2.44)

Cuando el servidor está en el NAS, él mismo hace el respaldo completo una vez al día (y al arrancar, si ya pasó un día), lo deja en la carpeta `cerebro/respaldos` del NAS (últimas 30 copias) y lo registra. Dirección lo ve en **Tu perfil → Respaldo del estudio** y deja de recibir el aviso de «más de 2 días sin respaldo». Para tener copia fuera del NAS, se recomienda Hyper Backup de Synology hacia un disco USB o la nube (ver `servidor/nas/LEEME.md`).

## Bloque 1: abrir al instante, deshacer y Telegram que suena (2.45)

- **Abrir al instante:** la app de escritorio guarda en el PC una copia de los datos, cifrada con la protección de Windows y atada a tu cuenta. Al abrir muestra esa copia de inmediato (arriba dice «Poniéndose al día») y en uno o dos segundos queda «En vivo». Si el servidor no responde, igual ves lo último conocido con el aviso «Sin conexión» y se reconecta sola. Al cerrar sesión la copia se borra.
- **Deshacer:** Ctrl+Z (fuera de un campo de texto) deshace la última acción: cambios de tareas y reuniones, tareas creadas, entregadas o borradas, y lo guardado en las herramientas. Guarda las últimas 30 acciones de la sesión. Al borrar o entregar una tarea aparece el botón «Deshacer» en el aviso de abajo. Un registro borrado vuelve igual, con su mismo enlace (los adjuntos no se recuperan).
- **Telegram:** de lunes a viernes a las 7:40 a. m. llega «☀️ Tu día» con sonido: lo atrasado, lo que vence hoy y mañana (el viernes, lo del lunes) y las reuniones de hoy. No llega en festivos ni de vacaciones o incapacidad. Se apaga en Tu perfil → Telegram. En el bot, «☀️ Mi día» lo muestra cuando quieras. «Probar el sonido» manda un mensaje con sonido para revisar el celular: si no suena, casi siempre es porque Telegram está abierto en el PC o el chat del bot está silenciado.

## Bloque 2: tareas ágiles (2.46)

- **Acciones en lote:** en cualquier lista de tareas, Ctrl+clic (o la casilla que aparece a la izquierda al pasar el mouse) selecciona varias; en el tablero también con Ctrl+clic. Abajo aparece una barra para **mover fechas** (+1 día, +1 semana, −1 día o una fecha exacta; cada tarea conserva su duración), **reasignar** a una persona, cambiar el **estado**, **entregar** o **borrar**. Todo queda como un solo «Deshacer» (Ctrl+Z). Esc quita la selección. Las reglas de siempre se respetan (ausencias, plazos realistas, permisos): las tareas que no se pueden mover se saltan y el aviso dice cuántas.
- **Arrastrar y soltar:** en **Mi semana** cada día de la semana es una zona: arrastra una tarea (o varias seleccionadas) al día nuevo y su entrega se mueve conservando la duración. En los cronogramas (Mi cronograma, proyecto, área) las barras de las tareas se arrastran: mueven inicio y entrega; el borde derecho de la barra cambia solo la entrega. Mientras arrastras, la barra muestra las fechas nuevas.
- **Pasos dentro de la tarea:** en la ficha de la tarea, «Pasos» es una lista de chequeo (planta, cortes, fachadas…). El avance de la tarea se calcula solo con los pasos hechos y en las listas se ve «✓ 2/5». Las **subtareas** siguen existiendo para trabajo aparte con su propio responsable.
- **Comentarios con @menciones:** en la ficha de cada tarea hay comentarios. Al escribir @ aparece la lista del equipo; a quien mencionas le llega el aviso «te mencionó en…» (también por Telegram según su configuración) y a los responsables de la tarea, «comentó en…». Ctrl+Enter envía. Cada quien puede borrar sus comentarios.

## Bloque 3: Mi día y horas (2.47)

- **Mi día** (menú lateral, debajo de Inicio): se abre solo la primera vez que entras cada día. Muestra lo atrasado, lo que vence hoy o está en curso, lo que alguien te pidió desde ayer, tus reuniones de hoy y cuántas horas llevas contadas. Cada tarea tiene **▶ Empezar**, que marca que trabajas en ella y empieza a contar el tiempo.
- **Lo que le pediste a otros:** las tareas abiertas que tú creaste y asignaste a otra persona, agrupadas por persona y con las atrasadas primero. Está en Mi día y en Mi semana.
- **Horas propuestas en el cierre del día:** el cierre muestra lo que se midió solo con tus tareas, por proyecto. Si falta para completar tu jornada, propone repartir esas horas entre los proyectos que moviste hoy (tareas tocadas o entregadas, reuniones) en pasos de un cuarto de hora. Cambias el proyecto o las horas si no es así y guardas. Avisa si el total pasa tu jornada.

## Bloque 4: números para la gestión (2.48)

Lo ven Dirección, Administración y Gestión, en **Gestión**.

- **Rentabilidad en vivo:** cada proyecto activo con sus horas gastadas contra las presupuestadas (la raya negra en la barra es el avance de las tareas), el avance, el margen de hoy y el **margen al cierre**: lo que quedaría si el proyecto sigue al mismo ritmo (se calcula desde el 10 % de avance). Rojo si pasó las horas o va a cerrar con pérdida, amarillo si va por debajo de la meta o gastó el 80 % de las horas con menos avance. «Solo en riesgo» filtra los que necesitan atención.
- **Aviso del 80 %:** cuando un proyecto gasta el 80 % de sus horas presupuestadas y el avance va más atrás, el agente de Gestión lo avisa (en Agentes y en el número rojo de Gestión).
- **Carga del equipo:** una tabla con cada persona y las próximas 4 semanas: cuántas tareas abiertas tiene, cuántos días puede trabajar (sin festivos ni ausencias), en cuántos proyectos y cuántas atrasadas. Arriba dice quién tiene espacio en el mes y quién está sobrecargado en las próximas 2 semanas. Al pasar el mouse por una casilla se ven las tareas. Se puede filtrar por área.

## Bloque 5: proyectos ordenados (2.49)

- **Plantillas de proyecto:** en **Gestión → Plantillas**, Dirección, Gestión o Administración arman una plantilla por cada tipo de proyecto de LAP (vivienda, interiorismo, obra…). Cada fila es un entregable con su fase, área, tipo y los días (desde/hasta contados desde el inicio del proyecto). Se puede empezar con las básicas de cada fase y ajustarlas, duplicar una plantilla o dejarla inactiva. Al **crear un proyecto** se elige la plantilla y el plan de entregables queda armado en borrador desde la fecha de inicio: quien dirige ajusta fechas, asigna personas y lo manda a visto bueno como siempre. En la pestaña Plan de un proyecto también se puede cargar una plantilla (toda o solo una fase). Mientras no haya plantillas, el agente de Gestión lo recuerda.
- **Bitácora de decisiones:** cada proyecto tiene la pestaña **Decisiones**. Se registra qué se decidió, el tema, la fecha, quién lo aprobó, dónde quedó (reunión, correo, WhatsApp, llamada, visita) y un soporte (asunto del correo, ruta del PDF…). Se puede enlazar con la reunión y buscar. Cada quien edita o borra lo suyo; Dirección, todo.
- **Planos: quién tiene qué:** en la pestaña Planos, la vista **Quién tiene qué** muestra, por cada persona a la que se le han enviado planos, si la revisión que tiene es la vigente. Si no, dice «A-101 tiene A, vigente B» y el botón **Reenviar actualizados** abre el envío ya armado con las revisiones vigentes. Al registrar un envío, avisa si un plano está en proceso o sin aprobar.

## Bloque 6: obra y cliente (2.50)

Todo está en la pestaña **Obra** de cada proyecto.

- **Cronograma de obra por hitos:** cada hito tiene fecha de inicio y de cumplimiento, cuánto pesa en el avance de la obra (%) y, para quien ve finanzas, qué porcentaje del contrato de obra (o qué valor fijo) se le cobra al cliente al cumplirlo. «Cargar hitos típicos de obra» arma 10 hitos (preliminares, cimentación, estructura… entrega) con pesos y pagos de ejemplo para ajustar. Arriba se ve el avance **real** (hitos cumplidos) contra el **programado** (hitos que ya debían estar), y los atrasados salen en rojo. Los manejan quienes están a cargo del proyecto y Gestión; el equipo los ve sin valores.
- **Pagos amarrados a hitos:** al marcar un hito como cumplido, el servidor crea el cobro al cliente (pendiente de facturar, tipo obra) y avisa a Dirección, Administración, Gestión y a quien dirige el proyecto.
- **Comparador de cotizaciones:** se registran las cotizaciones de cada cosa (carpintería de cocina, ventanería…) con proveedor, valor, IVA, plazo, vigencia, qué incluye y el archivo. Se ven lado a lado: la más baja en verde, cuánto más cuestan las otras y qué porcentaje del capítulo del presupuesto representan. **Elegir** marca la elegida, descarta las demás y (para Administración/Gestión/Dirección) ofrece crear el contrato con el proveedor.
- **Informe semanal al cliente:** botón **Informe semanal al cliente** → se elige el periodo y un mensaje opcional, y sale un PDF con la imagen de LAP: avance (real y programado), hitos y tareas cumplidas, visitas, decisiones de la semana, próximos pasos de dos semanas (hitos, entregas y reuniones) y las fotos de obra del periodo (las de Telegram y las de las actas).

## Bloque 7: comercial (2.51)

Sección **Comercial** en el menú (Estudio), para Dirección, Gestión y Administración. Quien sea responsable de una oportunidad también la ve.

- **Embudo:** columnas Prospecto, Reunión, Propuesta enviada y Negociación (con «Ver ganadas y perdidas», también esas dos). Las tarjetas se arrastran de una etapa a otra; cada una muestra cliente, tipo, valor, probabilidad y los días que lleva en la etapa (en rojo desde 3 semanas). Arriba: lo que está en juego, el valor ponderado por probabilidad, la tasa de cierre de los últimos 12 meses y lo ganado en el año. Abajo: por qué se pierden y de dónde llegan las que se ganan. El agente de Gestión avisa de oportunidades quietas y de propuestas que vencen en 5 días.
- **Perdida:** pide el motivo (precio, tiempos, alcance, otro estudio, no respondió, desistió) para aprender del embudo.
- **Propuesta de honorarios:** en la oportunidad, pestaña **Propuesta de honorarios**: alcance, valor del diseño (con el valor por m²), fases con su porcentaje y semanas, obra por AIU, forma de pago, vigencia y lo que no incluye. **Propuesta en PDF** le pone el consecutivo PRO-año-número y sale con la imagen de LAP, lista para firmar; si estaba en prospecto o reunión, pasa a «Propuesta enviada».
- **Ganada → proyecto:** al marcarla ganada se abre la hoja del proyecto con nombre, cliente, fase y notas; se elige la plantilla y quién lo dirige. Si el cliente no estaba en el directorio, se agrega. El contrato del cliente (diseño y obra) queda cargado en Finanzas con los valores de la propuesta.

## Bloque 8: equipo y celular (2.52)

- **Base de conocimiento:** **Estudio → Conocimiento**. Artículos por categoría (normas y licencias, detalles constructivos, proveedores recomendados, lecciones aprendidas, cómo hacemos las cosas, normas de dibujo, software), con contenido, ruta en la red (solo el texto), enlace y etiquetas. Todos leen y aportan; cada quien edita lo suyo y Gestión, Administración y Dirección todo (y pueden fijar lo esencial arriba). Los artículos salen también en el buscador de arriba.
- **Encuesta de cierre:** cuando un proyecto pasa a Liquidación o se cierra, a cada persona del equipo le llega un aviso. En la pestaña **Cierre** del proyecto se califica cómo salió y cómo quedó el cliente, y se escribe qué salió bien, qué no y qué cambiar. La ven quien la escribe, quien dirige el proyecto, Gestión, Administración y Dirección: promedios, quién falta y un botón para guardar cada respuesta como lección aprendida en la base de conocimiento.
- **Bienvenida (onboarding):** en **Gestión → Bienvenida** se ajustan los pasos de la primera semana y se asigna la lista a la persona nueva, con su padrino o madrina. La persona ve **Bienvenida** en el menú y un aviso en Mi día hasta completarla; Gestión ve el avance de cada quien.
- **Modo celular para obra:** el servidor entrega una página para el teléfono en `http://<servidor>:8090/movil/` (en la oficina con la dirección de la red; en la obra con la de Tailscale). Se entra con el mismo correo y contraseña. Tiene: tareas de hoy (marcar hecha), fotos de obra (se achican antes de subir), visita de obra con avance, pendiente para alguien del equipo y firma del acta abierta del proyecto con el dedo. En el Cerebro, el botón **Desde el celular** (pestaña Obra) y la Bienvenida muestran los enlaces. En el celular se puede «Agregar a la pantalla de inicio».

### 2.52.1

- Arreglo: en el Inicio salía cortado un bloque «Tu primera semana»; vuelve a salir la bienvenida al Cerebro de siempre.
- El menú lateral se desplaza y la tarjeta de tu perfil queda siempre abajo, en cualquier tamaño de ventana.

### 2.52.2

- **ReteICA por tarifa:** en el contrato del cliente y en el directorio se elige la tarifa (7,66, 8,66 o 9,66 por mil) o «Otra (escribirla)» y se escribe. Ya no aparecen «Persona jurídica», «Gran contribuyente», etc. Los clientes y contratos que tenían un tipo de antes quedan en 9,66 (la tarifa que tenían). En **Gestión → Ajustes** se puede cambiar la lista de tarifas que se ofrecen.

### 2.53.0 — Tablero libre con herramientas de dibujo

- **Herramientas** (barra de arriba del tablero, con atajo de teclado): seleccionar (V), pincel (P), resaltador (H), línea (L), flecha (A), rectángulo (R), círculo (O), rombo (D), triángulo (G) y borrador (E, borra trazos, líneas y flechas al pasarlo por encima). Con **Mayús** la línea queda recta (cada 45°) y la forma proporcional. **Esc** vuelve a seleccionar.
- **Estilo:** 9 colores de tinta (la «tinta» sigue el tema claro u oscuro), 4 grosores, línea punteada (a rayas) y relleno para las formas. Si hay algo seleccionado, el cambio se le aplica; si no, queda para lo próximo que se dibuje. Las flechas pueden tener punta en los dos extremos.
- **Formas con texto:** doble clic dentro de una forma para escribirle (por ejemplo «Sala»).
- **Iconos:** 36 iconos para marcar (✅ ❌ ⚠️ ⭐ 💡 📌 🏠 🚪 🪟 🌳…); se agrandan con la esquina.
- **Anotación:** una tarjeta con el nombre de quien la escribe y la fecha, para comentar sobre el tablero.
- **Ordenar:** Duplicar (Ctrl+D), Al frente y Atrás. Todo se mueve, se cambia de tamaño y se borra (Supr) como las notas, y se puede deshacer con Ctrl+Z.
- El servidor agrega el campo `forma` a `libreta_items` (migración `1766500000_tablero_dibujo.js`).

### 2.54.0 — Chat en burbujas con notas de voz (parte 1 del chat nuevo)

- **Burbujas:** tus mensajes van a la derecha en azul y los de los demás a la izquierda; los seguidos de la misma persona se agrupan. En los grupos sale el nombre de quien escribe, cada persona con su color.
- **Al pasar el mouse por un mensaje:** 😀 reaccionar (6 rápidas o ＋ para más; una reacción por persona y se quita tocándola de nuevo), ↩ responder citando, 📌 fijar, y ⋯ para copiar, editar o borrar.
- **Responder citando:** el mensaje nuevo lleva la cita; al tocarla se va al mensaje original.
- **Fijados:** quedan en una franja arriba de la conversación (hasta 10; con «Siguiente» se pasan). Cualquiera de la conversación puede fijar o quitar.
- **Notas de voz:** con el campo vacío, el botón redondo es un micrófono: se toca, se habla y se envía con ➤ (o Cancelar). Máximo 5 minutos. Se escuchan en la misma burbuja y se puede adelantar tocando las barras. Windows tiene que permitir el micrófono a las apps de escritorio (Configuración → Privacidad → Micrófono).
- **✓ y ✓✓:** ✓ enviado; ✓✓ cuando ya lo leyeron (en grupos, cuando lo leyeron todos).
- **Lista de chats:** filtros Todos, No leídos, Proyectos, Grupos y Directos (recuerda el último que usaste).
- Servidor: campos nuevos en `mensajes` (respondeA, reacciones, fijado, voz, duracion) y las rutas `/api/lap/chat/reaccion` y `/api/lap/chat/fijar`, que revisan que la persona esté en la conversación. Migración `1766600000_chat_burbujas.js`.

### 2.55.0 — Canales por proyecto y panel de detalles (parte 2 del chat nuevo)

- **Columna de proyectos:** a la izquierda del chat hay un botón por proyecto (con su código y los mensajes sin leer). El botón de arriba vuelve a todos los chats con sus filtros; con ＋ se abre el chat de otro de tus proyectos.
- **Canales por proyecto:** cada proyecto tiene #general y se pueden abrir #obra, #cliente-decisiones, #render o uno propio («＋ Otro canal»). Todos los canales tienen a los mismos integrantes del proyecto y se actualizan solos cuando alguien entra o sale del proyecto.
- **Borrar un canal:** quien lo creó o Dirección, desde la cabecera. El #general no se borra.
- **Panel de detalles** (botón «Detalles», recuerda si lo dejaste abierto): en los chats de proyecto muestra el avance, la fase, la próxima entrega y las tareas abiertas (al tocarlas se abren); en todos, los mensajes fijados, las fotos y archivos recientes y los integrantes. En los directos, la tarjeta de la persona.
- Servidor: campo `canal` en `chats`; el nombre del canal se guarda sin tildes ni espacios (ej. «Estructura Ñandú» → `estructura-nandu`). No se pueden cambiar los integrantes de un chat de proyecto a mano. Migración `1766700000_chat_canales.js`.

### 2.56.0 — Comandos con «/» y tarjetas en el chat (parte 3 del chat nuevo)

- **Al escribir «/»** sale el menú de comandos (con ↑ ↓ se elige, Enter lo abre; también se puede escribir `/tarea Render fachada` y Enter). Cada uno abre un formulario corto encima de la barra de escribir:
  - **/tarea:** nombre, para quién (gente del chat), entrega y, fuera de un proyecto, a qué proyecto va. Se crea la tarea de verdad y queda una tarjeta con su estado, «Abrir» y, para quien la tiene, «Marcar hecha».
  - **/aprobar:** qué hay que aprobar y a quién se le pide (por defecto, a Dirección si está en el chat). La tarjeta tiene **✓ Aprobar** y **Pedir cambios** (pide escribir qué cambiar). Solo responden las personas a quienes se les pidió, nunca quien la pidió; la respuesta queda en la tarjeta y como mensaje citando el pedido.
  - **/decision** (solo en chats de proyecto): tema, qué se decidió, quién lo aprobó, fecha y dónde quedó. Se guarda en la **bitácora de decisiones del cliente** del proyecto y queda la tarjeta en el chat.
  - **/reunion:** tema, fecha, hora, duración y si es con cliente. Invita a toda la gente del chat y queda en Reuniones.
- Las tareas mencionadas en la conversación salen primero en el panel de Detalles.
- Servidor: campo `aprobacion` en `mensajes` (nace siempre pendiente y solo con gente del chat) y la ruta `/api/lap/chat/aprobar`. Migración `1766800000_chat_tarjetas.js`.

### 2.56.1 — Chat fijo, emojis 3D y arreglos de la columna de proyectos

- **Emojis en 3D** (Fluent Emoji de Microsoft, licencia MIT; ver `src/emoji/LICENCIA.txt`): se ven en los mensajes, las reacciones, el selector de emojis, la vista previa de la lista y las tarjetas. Son imágenes incluidas en la app (≈1.500), así que se ven igual en todos los PC; un emoji que no esté queda como el del sistema. Los emojis de Apple (iPhone) no se pueden usar: son de Apple y solo vienen en sus equipos.
- **Botones de la barra de escribir** (emoji, adjuntar, enlazar, micrófono, enviar) y de la barra del mensaje (reaccionar, responder, fijar, más) ahora son iconos de línea.
- **Chat fijo:** el chat ocupa lo que queda de la ventana; la página ya no se desplaza, solo la conversación, la lista y el panel de detalles por dentro.
- **＋ de la columna de proyectos:** muestra en la lista tus proyectos activos sin chat para abrir su #general (antes se abría un menú que quedaba escondido).
- Modo oscuro: la columna de proyectos, el buscador y las tarjetas ya no salen en blanco; la columna no muestra barra de desplazamiento.

### 2.56.2 — Contador sin cortar en la columna de proyectos

- El globito rojo con los mensajes sin leer (en «Todos los chats» y en cada proyecto) se veía cortado; ahora se ve completo.

### 2.57.0 — Google Calendar

- Tu perfil → Google Calendar → «Conectar Google Calendar»: cada persona conecta su cuenta @laparq.com una vez.
- Las reuniones que agenda una persona conectada se crean en su Google Calendar con enlace de Meet e invitan a los asistentes por correo. Moverlas o cancelarlas en el Cerebro las actualiza en Google; los cambios hechos en Google vuelven al Cerebro cada 5 minutos.
- Dirección carga una vez el archivo JSON del cliente OAuth («LAP Cerebro Escritorio») en la misma sección; el secreto queda solo en el servidor.

### 2.58.0 — Reuniones de Google Calendar dentro del Cerebro

- Al conectar Google (y una vez al día) se traen todas las reuniones de hoy a 90 días del calendario de la persona; cada 5 minutos, lo que cambió. No se traen la ubicación de trabajo, «fuera de la oficina», «tiempo de concentración» ni las reuniones rechazadas.
- Las que la persona organiza se pueden mover desde el Cerebro (solo título, hora y lugar; invitados y descripción no se tocan). Las que organiza otra persona solo se cambian desde Google.
- Una reunión con varias personas del equipo queda una sola vez. Las que tienen invitados de fuera de LAP quedan como «cliente».
- «Sincronizar ahora» en Tu perfil → Google Calendar envía y trae en el momento.

### 2.59.0 — Reuniones en vista cronograma

- Reuniones → Vista: Lista, Semana (por horas) o Mes. Funciona con «Las mías» y «Todas». La elección se recuerda en cada PC.

### 2.60.0 — Exportar la semana y director de área

- Mi semana: sección y métrica «En curso» (tareas y entregables de plan que empezaron y vencen después de la semana).
- «Exportar mi semana» (Mi semana y botón Exportar de los cronogramas): PNG o PDF; copiar imagen, guardar o enviar por el chat. Semana anterior, actual o próxima; de uno mismo, de un proyecto, o de otra persona o un equipo para Dirección, Gestión, Administración y el director del área. Sábado y domingo solo si hay algo. Sin chats ni finanzas.
- Cronogramas con opción «1 semana».
- Director de área (solo Arquitectura y Arquitectura Interior), guardado en ajustes clave «areas»; lo cambian Dirección, Gestión o Administración.
- Resumen del lunes con detalle de entregas, en curso y reuniones; resumen del equipo para cada director de área.

### 2.60.1 — Mi semana día por día

- Cada tarea abierta aparece en cada día entre su inicio y su entrega (desde hoy en la semana actual). Métrica «Para trabajar esta semana».
- Aviso de entregables de plan sin responsable para quien dirige el proyecto y Dirección.

### 2.60.2 — Tarea de plan o suelta

- Las filas de tarea muestran «Del plan vN» (y «reemplazado» si ese plan ya no es el vigente). En Mi semana, «Tarea suelta» para las demás.

### 2.60.3 — Entregables en planes sin aprobar

- Mi semana lista los plan_items asignados a la persona en planes en borrador o en aprobación.
- aprobarSiCompleto avisa (urgente) a quien dirige el proyecto si la aprobación automática falla, con el motivo.
- Las tareas largas no ocupan sábado ni domingo salvo que venzan ese día.

### 2.60.4 — Entregables de un plan nuevo que quedaban terminados

- pasarPlanACronogramas: si la tarea de esa planKey se terminó antes de la fecha de inicio del entregable, se le quita la planKey (queda terminada) y se crea una tarea nueva.
- POST /api/lap/planes/{id}/repasar: crea las tareas que faltan (también las de entregables unidos a una tarea terminada) y corrige responsables en un plan aprobado, sin avisos. Botón en la pestaña Plan cuando hay desfase.

### 2.60.5 — Reparar el plan sin fallar

- repasarPlan sin transacción única: cada entregable por separado, con saveNoValidate de respaldo; devuelve `errores` por entregable.
- Mensajes en español para rutas /api/lap/ que el servidor aún no tiene (404) o errores genéricos.

## 2.60.6 — Visor de imágenes del chat
- `js/chat-visor.js`: visor a pantalla completa montado en `#visor-root` (fuera de `.app`, para quedar sobre la barra de título). `L.verImagenChat(m)` lo abre desde los mensajes y desde «Archivos recientes».
- Dibujo en `<canvas>` (mínimo 1600 px de ancho, máximo 2400): pincel, flecha, rectángulo, círculo, texto; Deshacer / Borrar todo.
- La imagen comentada se envía con `chatEnviar(chat, { texto, archivo, respondeA })`.

## 2.61.0 — Varias tareas a la vez
- Campo nuevo `users.tareasActivas` (JSON, migración 1767200000). `taskId` sigue siendo la primera de la lista; `q.activas(u)` usa la lista solo si empieza por `taskId` (compatibilidad con versiones anteriores).
- `act.toggleWorking(id, on)` suma o quita una tarea; `act.setWorking(id)` las reemplaza por una.
- Medición automática (gestion.js): cada minuto se reparte entre las tareas activas; se guardan minutos enteros y las fracciones se redondean al detener la tarea o al cerrar la app.
- Telegram: `activasDe(u)` / `ponerActivas(u, lista)`.

## 2.62.0 — Importar desde Miro
- `servidor/pb_hooks/miro-lib.js` + ruta `POST /api/lap/miro/importar` { tablero, token, titulo }. Lee `/v2/boards/{id}`, `/items` y `/connectors` (API REST v2, paginada de a 50); crea una libreta tipo tablero del usuario.
- sticky_note → nota (color aproximado), text → texto, shape → forma (rect/elipse/rombo/triángulo), frame → marco, card → nota, image → imagen (se descarga al NAS), connector → flecha/línea recta. Lo demás se cuenta en `omitidos`.
- La clave no se guarda. `LAP_MIRO_API` permite apuntar a un servidor de prueba.

## 2.62.1 — Ver todo en tableros grandes
- Zoom mínimo del tablero 0,02 (`ZMIN`); «Ver todo» usa el 96 % central de los elementos cuando hay más de 25.

## 2.62.2 — Escala al importar de Miro
- miro-lib: escala k = 16 / tamaño de letra mediano (textos y formas), o 200 / ancho mediano de notas; las notas no bajan de ~120 px. `escala` en el cuerpo la fuerza.

## 2.63.0 — Agilidad, clientes y finanzas
- Pestañas de sección (`sec:…`) con `L.abrirEnPestana(hash)`; menú contextual `.ctx-menu`, Ctrl+clic y clic del medio.
- `L.Commitments` con `guess` y `onProject` (reuniones sin proyecto); `L.adivinarProyecto(texto)`.
- `saveTask` no entrega con checklist incompleto; Telegram «tc» igual.
- Google: ocurrencias de una reunión repetitiva comparten `serie = "g" + md5(recurringEventId)`.
- `contactos.comercial` (migración 1767300000), `L.nombreCliente`, `L.sincronizarCliente`, aviso de cruces en Directorio.
- Migración 1767400000: `proyecto_finanzas.mobiliario`, `cobros.trm` y tipo «mobiliario», `contratos.retenciones` / `conIva`, `pagos_proveedor.notas`.
- gestion.js: `calcParte` (mobiliario AIU/comisión, adicionales sin AIU o con % propios, moneda/TRM), `trmDe`, `cliente()` con total/retenciones/pagado/saldo por parte, `calcProv`, `proveedores()` con retenciones y saldo, `rentabilidad()` con retenciones y gastos fijos siempre.
- Hojas nuevas `g-contrato-prov` y `g-pago-prov`.
- Administración y Gestión: si falta el salario de alguien del equipo, la vista principal pide ponerlo (`L.SalariosPendientes`).

## 2.63.1 — Salarios por año
- `tarifas.anio` e `historial` (migración 1767500000). `G.salarioEn(uid, año)` da el salario que regía ese año; `nomina()` y `tarifa()` lo usan, así las horas de cada año se cuestan con el salario de ese año.
- Desde el 1 de enero, `G.salarioVencido(uid)` marca los salarios del año anterior y Administración/Gestión ven el pedido «Salarios de AAAA». Al guardar el nuevo, el anterior pasa al historial.

## 2.63.2 — Pausa activa y reuniones
- `L.enReunionAhora()`: estado «reunion» o una reunión agendada ahora (asistente, con hora, ±2 min antes). La pausa se corre y no repite el aviso mientras dure.

## 2.63.3 — Miro: marcos
- miro-lib: los padres que no llegan en `/items` se piden con `/items/{id}`; la posición de un hijo se toma relativa al padre salvo que diga `canvas_center`. La respuesta trae `huerfanos`, `padresPedidos` y `diagnostico` (tipo, posición, tamaño, padre, tamaño de letra).

## 2.64.0 — Miro: réplica exacta
- Estilo exacto por elemento en `forma.st` (fs, col, bg, fo, bw, ta, va, ff, fw, nw, rot, tfs); el tablero lo aplica con la clase `.bi-exacto`. `colorOf`/`inkOf` aceptan hex.
- Formas nuevas `rect0` (esquinas rectas), `rrect`, `paralelogramo`. Líneas/flechas con varios puntos (codos y curvas) y texto en el medio.
- miro-lib: escala 1 por defecto (igual que Miro), colores de notas de Miro, tamaño de letra de notas estimado para que el texto quepa, conectores `elbowed`/`curved`.

## 2.64.1 — Clave de Miro guardada
- Colección `miro_config` sin reglas (migración 1767600000). Rutas `GET/POST/DELETE /api/lap/miro/clave` (guardar o quitar: Dirección, Gestión, Administración; al guardar se prueba contra Miro). `importar` usa la guardada si no llega otra.

## 2.64.2 — Diagnóstico de Miro guardado
- `libretas.importInfo` (migración 1767700000) guarda el diagnóstico de la importación: posición, tamaño, padre (y si se encontró), caja calculada y llaves de cada elemento.

## 2.64.3 — Miro: tablas
- miro-lib: con tablas en el tablero, los elementos en (0,0) sin padre (contenido de celdas, que la API no ubica) y los `table_text` no se crean; cada `table` queda como `imagen` vacía del tamaño de la tabla. Respuesta con `tablas` y `enTablas`.
- Tablero: una imagen vacía se llena con doble clic (elegir archivo) o pegando con Ctrl+V cuando está seleccionada (hasta 6000 px).

## 2.65.0 — Tablas en el tablero
- `libreta_items.tipo = "tabla"` y campo `archivos` (migración 1767800000). `forma` = { cols, rows (fracciones), head, celdas: { "f-c": { t, img } } }; las imágenes de las celdas en `archivos`.
- `TablaCeldas` (edición de celdas, bordes arrastrables), `L_TABLA` (filas, columnas, imagen, texto, pegar TSV), `soltarEnCelda` (arrastrar un elemento a una celda).
- miro-lib: cada `table` → `tabla` 4×4; lo que la API deja en (0,0) va a una cuadrícula en un marco a la derecha («bandeja»).

## 2.65.1 — Proveedores: descuentos y AIU
- `contratos.descuentos` [{descripcion, valor, fecha}], `modoImp` (sin|iva|aiu) y `aiu` {a,i,u} (migración 1767900000). `calcProv`: valor + adicionales aprobados − descuentos; con AIU suma A+I+U e IVA sobre U; las retenciones van sobre el valor antes de IVA.
- Finanzas del proyecto: buscador de proveedores y, por proveedor, detalles de contrato y de pagos plegables.
