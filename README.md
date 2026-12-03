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
* **Tecla `ESPACIO`:** Activa el efecto Drop.
* **Tecla `M`:** Prende o apaga la música.

## Lista de assets
* **Modelos 3D:** escenario del palco en la azotea y modelos de bocinas en `public/modelos/`.
* **Ambiente:** iluminación, niebla y efectos visuales de la escena.
* **Audio (hecho con Web Audio API):** sintetizador musical a 132 BPM, activado al entrar al palco.
