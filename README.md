# Portal Alcalá 10.0

## Publicar en GitHub Pages

1. Antes de cambiar de sitio, descargá la copia completa .alcala desde Más. Verificá que se descargó y conservá el archivo fuera de GitHub.
2. Descomprimí el ZIP. Subí el contenido al directorio que publica tu repositorio. index.html, sw.js, lux.js y la carpeta ocr deben estar al mismo nivel. Conservá .nojekyll. No subás el ZIP como único archivo.
3. Si el repositorio aún no publica, en Settings → Pages elegí Deploy from a branch, la rama de publicación y la carpeta correspondiente (por ejemplo main y /root). Guardá.
4. Abrí la URL HTTPS de Pages, permití cámara cuando la necesités y verificá que indique 10.0. Cerrá las pestañas anteriores y volvé a abrir si sigue una versión previa. No borres los datos del navegador.
5. Si cambiaste de dominio, restaurá la copia desde Más y verificá fotos y vales. Generá nuevamente los QR para la URL definitiva.

## Datos y privacidad

La app funciona como sitio estático, sin servidor de aplicación, claves ni sincronización. Las fotos y registros están en IndexedDB del navegador y origen web. Otras páginas alojadas bajo el mismo origen podrían acceder a ese almacenamiento. Usá un origen de confianza. Nunca subás respaldos, firmas, fotografías de obra ni documentos de personal al repositorio. La publicación del código puede ser pública aunque la visita anterior fuera privada.

## LUX AI

Inicio → LUX AI. Las consultas usan reglas y los datos locales. El informe es un resumen de la jornada y los pendientes actuales. Para consultar una entrega escribí Materiales del Apto 503 o Materiales nivel 5 apto 3. La proyección usa entregas netas por apartamento, sin normalizar por etapa. No equivale al consumo físico medido.

Vales de materiales → Vale detallado → Hoja firmada → Tomar foto o Galería → Leer vale. Usá texto impreso y una línea por material, por ejemplo 20 m THHN #12. El modelo OCR incluido está entrenado en inglés. Revisá nombres, ubicación, cantidades y unidades. En el registro rápido se conserva la transcripción en observaciones. Solo el vale detallado propone renglones. La fecha detectada queda en la transcripción, sin sustituir la jornada seleccionada. El dictado usa el servicio de voz del navegador con confirmación.
