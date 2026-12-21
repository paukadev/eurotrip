import { Link } from "react-router";
import type { StayHeaderInfo } from "../../data/derive";
import styles from "./StayNav.module.css";

export function StayNav({ info }: { info: StayHeaderInfo }) {
  if (!info.hasPrev && !info.hasNext) return null;

  return (
    <nav className={styles.nav} aria-label="Navegação entre destinos">
      {info.hasPrev ? (
        <Link to={`/destino/${info.prevSlug}`}>
          <span className={styles.arrow} aria-hidden="true">←</span>
          <span className={styles.label}>Anterior</span>
          {info.prevName && (
            <>
              {" "}<span className={styles.sep} aria-hidden="true">·</span>{" "}
              <span className={styles.city}>{info.prevName}</span>
            </>
          )}
        </Link>
      ) : (
        <span />
      )}
      {info.hasNext ? (
        <Link className={styles.next} to={`/destino/${info.nextSlug}`}>
          <span className={styles.label}>Próximo</span>
          {info.nextName && (
            <>
              {" "}<span className={styles.sep} aria-hidden="true">·</span>{" "}
              <span className={styles.city}>{info.nextName}</span>
            </>
          )}
          <span className={styles.arrow} aria-hidden="true">→</span>
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
