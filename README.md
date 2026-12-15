# DroidDesk Media Rojo

Sitio web independiente de consulta para el catálogo Rojo. El catálogo comienza vacío y vive únicamente en `catalog.json`; las imágenes futuras se guardarán bajo `images/` o usarán URLs remotas expresamente autorizadas.

## Prueba local

Requiere Python 3 instalado. Desde esta carpeta, inicia:

```powershell
py -m http.server 8080 --bind 127.0.0.1
```

Abre `http://127.0.0.1:8080/`. Para probar la ruta de un sitio GitHub Pages de proyecto, inicia el servidor desde la carpeta padre que contiene este proyecto y abre `http://127.0.0.1:8080/droiddesk-media-rojo/`. Detén el servidor con `Ctrl+C`.

## Catálogo

`catalog.json` contiene las listas independientes `categories`, `genres` y `media`. Cada medio dispone de sus arrays `categories`, `genres` y `sources`; las rutas de imágenes locales deben ser relativas y permanecer dentro de `images/`.

No hay catálogo, imágenes multimedia ni asociaciones importadas de Verde. GitHub Pages sirve este sitio desde la rama `main`, en la raíz del repositorio.
