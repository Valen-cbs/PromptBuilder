---
name: promptfold-localization
description: Aplica la regla de localización de Promptfold al crear o modificar textos visibles, nombres automáticos, mensajes o etiquetas accesibles de la interfaz.
---

# Localización de Promptfold

- Traducí cada texto nuevo a todos los idiomas declarados en src/i18n.ts. Incluí botones, estados, mensajes de error, placeholders, títulos y etiquetas accesibles.
- Reutilizá src/i18n.ts, src/interfaceText.ts o el catálogo tipado de la función que estés editando. Usá el tipo Language para exigir que el catálogo tenga entradas para todos los idiomas.
- Generá los nombres por defecto en el idioma activo. Si el nombre permanece automático, mostralo en el idioma vigente cada vez que cambie. Conservá literalmente los nombres, las descripciones y los valores que haya escrito el usuario.
- Permití que las etiquetas largas se reacomoden al ancho disponible, sobre todo en móvil.
