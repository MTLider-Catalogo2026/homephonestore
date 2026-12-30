// ═══════════════════════════════════════════════════════════════════
// CONFIG TENANT: Home Phone Store
// Archivo: clientes/homephonestore/config.js
// Actualizado: 30 mayo 2026 (multi-almacén ACTIVADO: Bodega + Tienda. El POS vende
//                            desde Tienda. SANDBOX: mod_inventario/mod_finanzas siguen
//                            en true para pruebas; revertir antes de dar acceso a Adrián.)
// ═══════════════════════════════════════════════════════════════════

// ─── Identificación ─────────────────────────────────────────────────
window.TENANT_SLUG        = 'homephonestore';
window.TENANT_NAME_LARGO  = 'Home Phone Store';
window.TENANT_NAME_CORTO  = 'HP Store';
// window.APP_VERSION ← REMOVIDA INTENCIONALMENTE: la versión la dicta el index.html del template.
// Si la pones aquí, cuando suba una v4.x nueva este tenant quedará congelado en la versión vieja.

// ─── Branding ───────────────────────────────────────────────────────
window.TENANT_COLOR        = '#6900EF';   // morado HP Store
window.TENANT_COLOR_RGB    = '105, 0, 239';
window.TENANT_COLOR_2      = '#0000FF';   // azul HP Store
window.TENANT_COLOR_2_RGB  = '0, 0, 255';

// ─── Conexión Supabase del tenant ──────────────────────────────────
window.SB_URL              = 'https://bzvbvugwagcforvztcoh.supabase.co';
window.SB_KEY              = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJ6dmJ2dWd3YWdjZm9ydnp0Y29oIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzgwOTczMTksImV4cCI6MjA5MzY3MzMxOX0.-nQF-Z-HfLJlpFACAranf3Yp4eaq-HbR7nayReaxG4s';
window.TENANT_SUPABASE_REF = 'bzvbvugwagcforvztcoh';

// ─── VAPID para push notifications ─────────────────────────────────
window.VAPID_PUBLIC_KEY    = '';   // (solo si plan tiene push enriquecidas)

// ─── FEATURE FLAGS — Plan Gating ───────────────────────────────────
// Estos flags definen qué módulos y features ve este tenant.
// Para activar/desactivar:
//   1. Cambia true/false aquí
//   2. Actualiza también la tabla tenants del proyecto MTLider master
//      (myhhfgpyzzyqumzyjsbl) para mantener sincronía con cobranza
//
// Estado HP Store: SANDBOX TEMPORAL — Inventario activado para pruebas internas.
//                  ⚠️ Antes de dar acceso a Adrián, revertir mod_inventario a false
//                  y limpiar datos de prueba de tablas compras/compras_items/movimientos.
window.TENANT_FEATURES = {
  // Módulos add-on (cobrados aparte de la mensualidad base)
  mod_inventario:     true,    // $1,200/mes  — Kardex, stock, compras  [⚠️ SANDBOX TEMPORAL]
  mod_finanzas:       true,    // $700/mes    — CxC, CxP, gastos, flujo caja  [⚠️ SANDBOX TEMPORAL]
  mod_rma:            false,   // $400/mes    — devoluciones, garantías
  mod_cfdi:           false,   // $700/mes    — facturación electrónica
  mod_multialmacen:   true,    // $500/mes    — multi-sucursal (Bodega + Tienda; POS vende de Tienda)
  mod_tienda:         true,    // $299/mes    — tienda en línea pública (/tienda/homephonestore/) + conexión Mercado Libre
  mod_syncerp:        false,   // $800/mes    — sync Odoo/Contpaq
  mod_pos:            true,

  // Features de plan base (vienen incluidas según plan_tipo)
  feat_social:        false,   // Feed social tipo Instagram   — Intermedio+
  feat_efimeros:      false,   // Catálogo efímero (ofertas)   — Pro+
  feat_pushrich:      false,   // Push enriquecidas (imagen)   — Intermedio+
  feat_multivendedor: false,   // Multi-vendedor + comisiones  — Intermedio+
  feat_aiventas:      false,   // IA marketing                 — Pro+
};
