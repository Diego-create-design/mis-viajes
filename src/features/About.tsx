import { ModalShell } from '../components/ui';
import { useUI } from '../state/ui';

export function About() {
  const { closeModal } = useUI();
  return (
    <ModalShell title="Acerca de" onClose={closeModal}>
      <div className="about">
        <p>
          <strong>Mis viajes</strong> es una app personal para registrar los países y ciudades que has visitado. No tiene cuentas ni servidor: todo se
          guarda en este dispositivo (IndexedDB) y solo sale de él si exportas una copia.
        </p>

        <h3>Datos y créditos</h3>
        <ul>
          <li>
            <strong>Fronteras de países:</strong>{' '}
            <a href="https://www.naturalearthdata.com/" target="_blank" rel="noopener">
              Made with Natural Earth
            </a>
            . Datos de dominio público (admin 0, escala 1:50m), simplificados para la app.
          </li>
          <li>
            <strong>Ciudades:</strong>{' '}
            <a href="https://www.geonames.org/" target="_blank" rel="noopener">
              GeoNames
            </a>{' '}
            (cities15000, filtrado a Europa y capitales del mundo), bajo licencia{' '}
            <a href="https://creativecommons.org/licenses/by/4.0/deed.es" target="_blank" rel="noopener">
              CC BY 4.0
            </a>
            .
          </li>
          <li>
            <strong>Mapa detallado al hacer zoom:</strong> ©{' '}
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">
              colaboradores de OpenStreetMap
            </a>
            , datos bajo licencia ODbL. Las teselas solo se cargan con conexión y al acercarse a nivel de ciudad.
          </li>
          <li>
            <strong>Motor del mapa:</strong>{' '}
            <a href="https://maplibre.org/" target="_blank" rel="noopener">
              MapLibre GL JS
            </a>{' '}
            (licencia BSD-3).
          </li>
        </ul>

        <h3>Privacidad</h3>
        <p>
          La app no envía tus datos a ningún sitio. Con conexión, al hacer zoom se piden imágenes del mapa a los servidores de OpenStreetMap, que ven tu
          dirección IP como al visitar cualquier web.
        </p>
        <p className="muted">Versión {__APP_VERSION__}</p>
      </div>
    </ModalShell>
  );
}
