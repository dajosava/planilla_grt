Rediseño visual estilo Taipy

1. Sistema visual y shell global





Sustituir en [src/app/globals.css](src/app/globals.css) la paleta navy/verde por tokens carbón (fondo, superficie, borde, texto) y un acento rojo/naranja independiente de los colores semánticos de éxito, advertencia y error.



Actualizar tipografía, densidad, radios, botones, campos, tablas, tabs, alertas, modales, estados de carga y focos, preservando reglas especiales de impresión.



Adaptar [src/components/layout/admin-shell.tsx](src/components/layout/admin-shell.tsx) al sidebar/topbar compacto de la referencia: navegación activa naranja, búsqueda, indicadores, modo colapsado, drawer y navegación móvil.



Ajustar metadatos/tema y tipografía en [src/app/layout.tsx](src/app/layout.tsx).

2. Primitivas compartidas





Rediseñar [src/components/admin-ui.tsx](src/components/admin-ui.tsx), [src/components/ui/kpi-card.tsx](src

