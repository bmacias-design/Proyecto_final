# Proyecto_final
# Electrónica

Mi carta es **Electrónica**: al entrar, la experiencia pasa de la carta del tarot a un palco 3D en una azotea, con música electrónica y controles para explorar el escenario.

## Ficha de la carta
* **Género:** Electrónica (Techno / Acid House).
* **Qué lo hace reconocible:** El beat rápido a 132 BPM, los bajos electrónicos, las bocinas y un palco abierto en una azotea.
* **Historia de la landing:** La carta de La Templanza introduce un escenario 3D en una azotea. Al entrar, la música acompaña la exploración del palco.
* **Desafío:** Animar la carta con scroll, iniciar el audio al entrar y permitir explorar la escena con cámara y teclado.

## Sistema visual
* **Colores:**
  * `#07080C` (negro): para dar profundidad a la escena.
  * `#1E222B` (gris): inspirado en los materiales del palco.
  * `#00F0FF` (cian): como acento de la carta y la interfaz.
  * `#FF0055` (magenta): como contraste para la iluminación.
* **Tipografías:**
  * **Syne:** para los títulos grandes, se parece a los carteles de festivales.
  * **JetBrains Mono:** para los números y teclas, tipo pantalla de sintetizador.
  * **Space Grotesk:** para los textos normales para que se lean claro.

## Storyboard
La experiencia muestra la carta al inicio y, después de la transición, el escenario 3D del palco en la azotea.

## Interacción
* **Scroll:** En la portada, desplaza la carta para ampliarla y voltearla. Ya dentro del palco, el scroll no regresa a la portada.
* **Clic derecho + arrastrar:** Gira la cámara para mirar alrededor.
* **Teclas `W`, `A`, `S`, `D`:** Mueven la cámara por el escenario.
* **Teclas o botones `1`, `2`, `3`:** Cambian la canción de Marshmello en la escena 2, Daft Punk en la escena 3 y Skrillex en la escena 4.
* **Tecla `T`:** Cambia los colores de ambos cascos y activa glitter detrás de los personajes, en las esquinas de la escena 3; en la escena 4 conserva el efecto visual de Skrillex.
* **Tecla `A` (escena 3):** Alterna la gravedad de las cabezas Daft Punk; cuando caen, mantenlas agarradas con el botón izquierdo para cargarlas, arrástralas y suéltalas para lanzarlas con impulso.
* **Tecla `Y` (escena 3):** Cambia aleatoriamente la posición de las dos cabezas.
* **Mantén `X`:** La distorsión visual dura mientras mantienes la tecla; al soltarla termina.
* **Tecla `Q` (escenas 3 y 4):** Activa o desactiva el modo disco, con derretido continuo y ruido tipo cinta. En la escena 3 las cabezas rebotan al ritmo; en la escena 4 se distorsionan las letras y el fondo al pulso de la música.
* **Teclas `Z`, `C`:** Alentan y aceleran el ritmo visual con un efecto breve de mezcla y derretido.
* SoundCloud no permite filtrar el audio de sus pistas desde esta API; el modo disco añade ruido y oscilación de cinta como ambiente, pero no altera la señal original de la canción.
* **Movimiento del mouse (escena 4):** Mueve la cámara/parallax con más amplitud.
* **Mantén y arrastra el botón izquierdo sobre una de las tres `i` de Skrillex:** Mueve esa letra de forma independiente.
* **Clic derecho (escena 4):** Cambia los colores del fondo y los elementos.
* Al elegir otra pista, la anterior se detiene. La música se detiene al salir de cada escena.
* Los reproductores se mantienen fuera de pantalla; no se muestra una playlist.
* **Tecla `ESPACIO`:** Activa el efecto Drop.
* **Tecla `M`:** Pausa o reanuda el audio actual.

## Lista de assets
* **Modelos 3D:** escenario del palco en la azotea y modelos de bocinas en `public/modelos/`.
* **Ambiente:** iluminación, niebla y efectos visuales de la escena.
* **Audio:** la primera canción de cada escena musical comienza automáticamente; las pistas oficiales de Marshmello, Daft Punk y Skrillex se reproducen desde SoundCloud. Los efectos musicales sintetizados se desactivaron y los reproductores permanecen ocultos.
