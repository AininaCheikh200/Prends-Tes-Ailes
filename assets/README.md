# Images sources

Déposez ici les images originales (JPEG, PNG, WebP, AVIF, TIFF, SVG), puis lancez `npm run optimize-images`.
Les versions AVIF et WebP redimensionnées sont écrites dans `src/img/` avec `src/img/images.js`.

Réglages facultatifs par image dans `assets/images.json` :

```json
{ "hero.jpg": { "widths": [640, 1280], "sizes": "(min-width: 64rem) 62rem, 100vw" } }
```

N'ajoutez que des images dont l'équipe détient les droits ou dont la licence autorise l'usage, et notez la source et la licence ici.
