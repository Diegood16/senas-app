# Guion para grabar el GIF / video demo (15–20 s)

Objetivo: mostrar el valor real de **SeñaLink** en menos de 20 segundos sin cortes bruscos ni texto diminuto. Grabar a `1280×720` o `1280×800`, 30 fps, zoom al 100 % y tema oscuro.

## Escena por escena

| Tiempo | Sección | Acción en pantalla | Qué comunica |
| --- | --- | --- | --- |
| **0:00 – 0:04** | **Diccionario** | Abrir la portada, pulsar la letra `A` y luego la letra `J` (se ve la animación del trayecto SVG sobre la postura inicial). | Identidad propia, catálogo limpio de 6 columnas y guía visual clara. |
| **0:04 – 0:06** | **Diccionario → Academia** | Pulsar **«Practicar con mi cámara»** (o la pestaña **Academia**). | Flujo directo; la cámara sigue apagada hasta que el usuario decide. |
| **0:06 – 0:11** | **Academia (cámara + calibración)** | Pulsar **«Activar cámara»**, mostrar la palma abierta para completar el escaneo circular y hacer la letra `A` hasta llenar el anillo de progreso y confirmar. | Procesamiento 100 % local, calibración visual y evaluación real en vivo. |
| **0:11 – 0:17** | **Transcriptor** | Cambiar a **Transcriptor**, pulsar **«Comenzar»**, deletrear 2–3 letras (ej. `H-O-L-A`) viéndolas entrar en la pizarra y pulsar **«Escuchar»** o **«Copiar»**. | Utilidad práctica del deletreo continuo a texto y voz. |
| **0:17 – 0:20** | **Ajustes / Tema claro** | Abrir **Ajustes** (icono superior derecho), alternar brevemente a **Claro** y cerrar con `Esc`. | Cuidado de accesibilidad, personalización de mano/tema y acabado de producto. |

## Cómo grabarlo y convertirlo a GIF ligero

1. Arranca el build de producción en local para grabar con rendimiento real:
   ```bash
   npm run build
   npm run preview -- --port 4173 --strictPort
   ```
2. Abre `http://localhost:4173` en Brave o Chrome (`1280×800`, sin barra de marcadores).
3. Graba la ventana con OBS Studio, ScreenToGif o ShareX (15–20 s).
4. Si grabaste en `.mp4` y quieres un GIF nítido y ligero (`< 4 MB`) con `ffmpeg`:
   ```bash
   ffmpeg -i demo-raw.mp4 -vf "fps=15,scale=960:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=128[p];[s1][p]paletteuse=dither=bayer" -loop 0 docs/demo-senalink.gif
   ```
5. Enlaza el GIF resultante en la sección **Capturas** de `README.md`.
