# Proyecto_final
# Carta 02 · Electrónica

## Tu carta en una frase
Mi carta es **Electrónica**, y quien la abra va a **hacer scroll para pasar de una postal a una bodega rave en 3D, darle clic a 5 objetos del lugar y armar su setlist.**

## Ficha de la carta
* **Género:** Electrónica (Techno / Acid House).
* **Qué lo hace reconocible:** El beat rápido a 132 BPM, los bajos ácidos, torres grandes de bocinas, láseres en lo oscuro y un espacio tipo bodega industrial.
* **Historia de la landing:** Está basada en las bodegas abandonadas de Berlín donde se hacían fiestas underground. Empiezas viendo la cabina del DJ desde afuera por un marco, y al entrar a la pista vas viendo los equipos que arman la fiesta.
* **Desafío:** Hacer que el scroll mueva la cámara 3D para entrar a la escena y que el audio cambie de filtro al entrar.

## Sistema visual
* **Colores:**
  * `#07080C` (negro): por la oscuridad de los antros/bodegas.
  * `#1E222B` (gris): por las paredes de concreto.
  * `#00F0FF` (cian): por los láseres y luces de los equipos.
  * `#FF0055` (magenta): por las luces estroboscópicas y los glowsticks.
* **Tipografías:**
  * **Syne:** para los títulos grandes, se parece a los carteles de festivales.
  * **JetBrains Mono:** para los números y teclas, tipo pantalla de sintetizador.
  * **Space Grotesk:** para los textos normales para que se lean claro.

## Storyboard
Las 3 capturas están en la carpeta `storyboard/`:
1. **Postal (`01-postal.png`):** El marco inicial encuadrando la cabina al fondo con el botón de entrar.
2. **Entrar (`02-entrar.png`):** Al hacer scroll, el marco se abre y la cámara avanza hacia la pista.
3. **Landing (`03-landing.png`):** Ya adentro de la bodega con el texto a la izquierda, el contador arriba y los 5 botones `+`.

## Interacción
* **Scroll:** Baja para entrar a la pista 3D, sube para regresar a la carta.
* **Mouse:** Mueve un poco la cámara para dar efecto de profundidad (parallax).
* **Clic en `+`:** Abre la info de cada objeto y desbloquea su rola en el setlist.
* **Tecla `ESPACIO`:** Tira un flash de luz y mueve rápido los láseres (Drop).
* **Tecla `S`:** Abre o cierra el setlist.
* **Tecla `M`:** Prende o apaga la música.

## Lista de assets
* **Modelos 3D (hechos con formas básicas en Three.js):** bodega (piso, muros, columnas), cabina de DJ con sintetizador TB-303, mixer y tornamesas, 6 torres de bocinas, vasos de plástico y glowsticks en el piso.
* **Ambiente:** neblina oscura, cuadrícula en el piso, partículas y láseres.
* **Audio (hecho con Web Audio API):** beat a 132 BPM y sonidos al dar clic en los objetos.
