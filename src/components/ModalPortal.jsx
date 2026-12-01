import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

const FiligreeCorner = ({ position }) => (
  <svg
    className={`filigree-corner ${position}`}
    viewBox="0 0 60 60"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
  >
    <path
      d="M5 5 C 18 5, 32 10, 42 22 C 34 22, 28 28, 28 36 C 20 28, 14 18, 5 14 Z"
      fill="#C59B27"
      opacity="0.85"
    />
    <path
      d="M5 5 L 5 45 C 8 36, 14 30, 20 22 C 28 14, 36 8, 48 5 Z"
      stroke="#8C6B23"
      strokeWidth="2"
      fill="none"
    />
    <circle cx="16" cy="16" r="3.5" fill="#D4AF37" stroke="#573E11" strokeWidth="1" />
  </svg>
);

/**
 * Portal modal anclado directamente a document.body para garantizar
 * que position: fixed responda siempre al viewport real en cualquier dispositivo,
 * sin verse afectado por animaciones o transforms en contenedores padre.
 */
const ModalPortal = ({
  isOpen,
  onClose,
  maxWidth = '540px',
  zIndex = 2500,
  showCloseButton = true,
  closeTitle = 'Cerrar',
  showFiligree = false,
  cardStyle = {},
  children
}) => {
  useEffect(() => {
    if (!isOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && onClose) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return createPortal(
    <div
      className="vintage-modal-backdrop"
      style={{ zIndex }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="vintage-parchment-card vintage-modal-card animate-pop"
        style={{
          maxWidth,
          border: '3px solid var(--gold-primary)',
          ...cardStyle
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {showFiligree && (
          <>
            <FiligreeCorner position="top-left" />
            <FiligreeCorner position="top-right" />
            <FiligreeCorner position="bottom-left" />
            <FiligreeCorner position="bottom-right" />
          </>
        )}

        {showCloseButton && onClose && (
          <button
            type="button"
            onClick={onClose}
            style={{
              position: 'absolute',
              top: '10px',
              right: '10px',
              background: 'rgba(255, 253, 249, 0.75)',
              border: '1px solid rgba(140, 107, 35, 0.35)',
              cursor: 'pointer',
              color: 'var(--text-vintage-dark)',
              padding: '5px',
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 25
            }}
            title={closeTitle}
            aria-label={closeTitle}
          >
            <X size={20} />
          </button>
        )}

        {children}
      </div>
    </div>,
    document.body
  );
};

export default ModalPortal;
