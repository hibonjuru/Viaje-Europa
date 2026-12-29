// Configuración pública de Supabase para sincronización en la nube y álbumes compartidos.
// Nota de seguridad: `anonKey` es una clave pública por diseño en Supabase.
// La protección real de lectura/escritura vive en las políticas RLS de `supabase/schema.sql`.
// También puedes ingresar o sobreescribir estos valores directamente desde la interfaz de la app.

window.VIAJE_CLOUD_CONFIG = {
  url: 'https://lximlzqogseokaepdbuc.supabase.co',
  anonKey: 'sb_publishable_9SgN6k8wc1KBErom78TAkQ_jqTvvIat',
  bucket: 'trip-photos'
};
