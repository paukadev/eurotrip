import { Link } from "react-router";
import styles from "./NotFoundPage.module.css";

export function NotFoundPage() {
  return (
    <div className={styles.wrapper} role="status">
      <span className={styles.station} aria-hidden="true" />
      <p className={styles.message}>Destino não encontrado.</p>
      <Link className={styles.home} to="/">
        Voltar para a home
      </Link>
    </div>
  );
}
