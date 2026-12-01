import { LayoutGrid, CheckCircle2 } from 'lucide-react';
import ModalPortal from './ModalPortal';

const MasterBoardModal = ({
  isOpen,
  onClose,
  calledNumbers = [],
  mode = 75
}) => {
  if (!isOpen) return null;

  const maxNumber = mode === 75 ? 75 : 90;
  const called = Array.isArray(calledNumbers) ? calledNumbers : [];
  const currentNumber = called.length > 0 ? called[called.length - 1] : null;

  let currentLetter = '';
  if (mode === 75 && currentNumber) {
    if (currentNumber <= 15) currentLetter = 'B';
    else if (currentNumber <= 30) currentLetter = 'I';
    else if (currentNumber <= 45) currentLetter = 'N';
    else if (currentNumber <= 60) currentLetter = 'G';
    else currentLetter = 'O';
  }

  return (
    <ModalPortal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="840px"
      showFiligree={true}
      closeTitle="Cerrar y volver a mi cartón"
      cardStyle={{
        padding: '1.5rem 1.25rem',
        boxShadow: '0 20px 50px rgba(0,0,0,0.85), inset 0 0 30px rgba(120, 80, 40, 0.25)'
      }}
    >
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        flex: '1 1 auto',
        minHeight: 0,
        overflowY: 'auto',
        WebkitOverflowScrolling: 'touch'
      }}>

        {/* Encabezado Principal */}
        <div style={{ textAlign: 'center', marginBottom: '1rem', padding: '0 2rem' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', justifyContent: 'center' }}>
            <LayoutGrid size={22} color="#8C222C" />
            <h2 style={{
              fontFamily: 'var(--font-serif)',
              fontSize: 'clamp(1.25rem, 3.5vw, 1.7rem)',
              fontWeight: '900',
              margin: 0,
              color: 'var(--burgundy-primary)'
            }}>
              Tablero Maestro
            </h2>
          </div>

          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.5rem',
            flexWrap: 'wrap',
            marginTop: '0.35rem'
          }}>
            <span style={{ fontSize: '0.9rem', color: 'var(--text-vintage-muted)', fontStyle: 'italic' }}>
              ({called.length} extraídas de {maxNumber})
            </span>
            <span className="vintage-brass-plaque" style={{ padding: '0.2rem 0.75rem', fontSize: '0.82rem', margin: 0 }}>
              Faltan {maxNumber - called.length} bolas
            </span>
          </div>

          {/* Leyenda de colores */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '1rem',
            flexWrap: 'wrap',
            marginTop: '0.65rem',
            fontSize: '0.78rem',
            color: 'var(--text-vintage-dark)',
            fontWeight: '600'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <span style={{
                width: '14px',
                height: '14px',
                borderRadius: '50%',
                background: 'radial-gradient(circle at 35% 30%, #9E242F 0%, #691720 60%, #350A0E 100%)',
                border: '1.5px solid var(--gold-primary)',
                boxShadow: '0 0 6px rgba(212, 175, 55, 0.8)',
                display: 'inline-block'
              }} />
              <span>Última bola {currentNumber ? `(${mode === 75 ? currentLetter + '-' : ''}${currentNumber})` : ''}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <span style={{
                width: '14px',
                height: '14px',
                borderRadius: '50%',
                background: 'radial-gradient(circle at center, #2E7D32 0%, #14532D 100%)',
                border: '1.5px solid #86EFAC',
                display: 'inline-block'
              }} />
              <span>Ya extraída ({called.length})</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <span style={{
                width: '14px',
                height: '14px',
                borderRadius: '50%',
                background: 'linear-gradient(180deg, #3A1C12 0%, #220E07 100%)',
                border: '1.5px solid rgba(212, 175, 55, 0.42)',
                display: 'inline-block'
              }} />
              <span>En bolillero ({maxNumber - called.length})</span>
            </div>
          </div>
        </div>

        {/* Tablero de Caoba con Scroll Horizontal para Móviles */}
        <div style={{
          width: '100%',
          padding: '0.85rem',
          background: 'radial-gradient(circle at center, #3A1C11 0%, #200D07 100%)',
          borderRadius: '12px',
          border: '2px solid var(--gold-antique)',
          boxShadow: 'inset 0 0 20px rgba(0,0,0,0.85)',
          overflowX: 'auto',
          WebkitOverflowScrolling: 'touch',
          boxSizing: 'border-box'
        }}>
          {mode === 75 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', minWidth: '650px' }}>
              {[
                { letter: 'B', range: [1, 15] },
                { letter: 'I', range: [16, 30] },
                { letter: 'N', range: [31, 45] },
                { letter: 'G', range: [46, 60] },
                { letter: 'O', range: [61, 75] }
              ].map(({ letter, range }) => (
                <div key={letter} style={{ 
                  display: 'grid', 
                  gridTemplateColumns: 'clamp(42px, 3vw, 52px) repeat(15, 1fr)', 
                  gap: '0.3rem',
                  alignItems: 'center'
                }}>
                  {/* Letra de la Fila */}
                  <div style={{
                    aspectRatio: '1',
                    minHeight: '38px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 'clamp(1.1rem, 1.5vw, 1.5rem)',
                    fontFamily: 'var(--font-serif)',
                    fontWeight: '900',
                    borderRadius: '8px',
                    background: 'radial-gradient(circle at 35% 30%, #8C222C 0%, #5C1D24 100%)',
                    color: 'var(--gold-primary)',
                    border: '2px solid var(--gold-brass)',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.4)',
                    textShadow: '0 1px 2px rgba(0,0,0,0.8)'
                  }}>
                    {letter}
                  </div>

                  {/* 15 Bolas correspondientes */}
                  {Array.from({ length: range[1] - range[0] + 1 }, (_, i) => range[0] + i).map(num => {
                    const isCalled = called.includes(num);
                    const isLast = num === currentNumber;
                    return (
                      <div key={num} style={{
                        aspectRatio: '1',
                        minHeight: '38px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 'clamp(0.88rem, 1.15vw, 1.25rem)',
                        fontFamily: 'var(--font-serif)',
                        fontWeight: '800',
                        borderRadius: '7px',
                        background: isLast 
                          ? 'radial-gradient(circle at 35% 30%, #9E242F 0%, #691720 60%, #350A0E 100%)' 
                          : isCalled 
                          ? 'radial-gradient(circle at center, #2E7D32 0%, #14532D 100%)' 
                          : 'linear-gradient(180deg, #3A1C12 0%, #220E07 100%)',
                        color: isLast 
                          ? '#FFF2C6' 
                          : isCalled 
                          ? '#FFFFFF' 
                          : '#E8D1A7',
                        border: isLast 
                          ? '2.5px solid var(--gold-primary)' 
                          : isCalled 
                          ? '2px solid #86EFAC' 
                          : '1.5px solid rgba(212, 175, 55, 0.42)',
                        transform: isLast ? 'scale(1.12)' : isCalled ? 'scale(1.02)' : 'scale(1)',
                        zIndex: isLast ? 10 : 1,
                        boxShadow: isLast 
                          ? '0 0 14px rgba(212, 175, 55, 0.95), 0 3px 6px rgba(0,0,0,0.6)' 
                          : isCalled 
                          ? '0 2px 5px rgba(0,0,0,0.4), inset 0 1px 2px rgba(255,255,255,0.3)' 
                          : 'inset 0 1px 3px rgba(0,0,0,0.7), 0 1px 2px rgba(0,0,0,0.3)',
                        textShadow: isLast 
                          ? '0 2px 4px rgba(0,0,0,0.9)' 
                          : isCalled 
                          ? '0 1px 3px rgba(0,0,0,0.9)' 
                          : '0 1px 2px rgba(0,0,0,0.95)',
                        transition: 'all 0.2s ease'
                      }}>
                        {num}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', minWidth: '580px' }}>
              {Array.from({ length: 9 }, (_, r) => ({ rowNum: r + 1, start: r * 10 + 1, end: (r + 1) * 10 })).map(({ rowNum, start, end }) => (
                <div key={rowNum} style={{ 
                  display: 'grid', 
                  gridTemplateColumns: 'clamp(48px, 3.4vw, 62px) repeat(10, 1fr)', 
                  gap: '0.3rem',
                  alignItems: 'center'
                }}>
                  <div style={{
                    height: '100%',
                    minHeight: '38px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 'clamp(0.75rem, 0.9vw, 0.95rem)',
                    fontFamily: 'var(--font-serif)',
                    fontWeight: '900',
                    borderRadius: '7px',
                    background: 'radial-gradient(circle at 35% 30%, #8C222C 0%, #5C1D24 100%)',
                    color: 'var(--gold-primary)',
                    border: '1.5px solid var(--gold-brass)',
                    boxShadow: '0 2px 4px rgba(0,0,0,0.3)'
                  }}>
                    {start}-{end}
                  </div>

                  {Array.from({ length: 10 }, (_, i) => start + i).map(num => {
                    const isCalled = called.includes(num);
                    const isLast = num === currentNumber;
                    return (
                      <div key={num} style={{
                        aspectRatio: '1',
                        minHeight: '38px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 'clamp(0.88rem, 1.25vw, 1.35rem)',
                        fontFamily: 'var(--font-serif)',
                        fontWeight: '800',
                        borderRadius: '7px',
                        background: isLast 
                          ? 'radial-gradient(circle at 35% 30%, #9E242F 0%, #691720 60%, #350A0E 100%)' 
                          : isCalled 
                          ? 'radial-gradient(circle at center, #2E7D32 0%, #14532D 100%)' 
                          : 'linear-gradient(180deg, #3A1C12 0%, #220E07 100%)',
                        color: isLast 
                          ? '#FFF2C6' 
                          : isCalled 
                          ? '#FFFFFF' 
                          : '#E8D1A7',
                        border: isLast 
                          ? '2.5px solid var(--gold-primary)' 
                          : isCalled 
                          ? '2px solid #86EFAC' 
                          : '1.5px solid rgba(212, 175, 55, 0.42)',
                        transform: isLast ? 'scale(1.12)' : isCalled ? 'scale(1.02)' : 'scale(1)',
                        zIndex: isLast ? 10 : 1,
                        boxShadow: isLast 
                          ? '0 0 14px rgba(212, 175, 55, 0.95), 0 3px 6px rgba(0,0,0,0.6)' 
                          : isCalled 
                          ? '0 2px 5px rgba(0,0,0,0.4), inset 0 1px 2px rgba(255,255,255,0.3)' 
                          : 'inset 0 1px 3px rgba(0,0,0,0.7), 0 1px 2px rgba(0,0,0,0.3)',
                        textShadow: isLast 
                          ? '0 2px 4px rgba(0,0,0,0.9)' 
                          : isCalled 
                          ? '0 1px 3px rgba(0,0,0,0.9)' 
                          : '0 1px 2px rgba(0,0,0,0.95)',
                        transition: 'all 0.2s ease'
                      }}>
                        {num}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Pie del modal con botón de acción y tip */}
        <div style={{
          marginTop: '1.15rem',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '0.65rem'
        }}>
          <button
            type="button"
            className="btn-vintage-burgundy"
            onClick={onClose}
            style={{
              padding: '0.65rem 1.8rem',
              fontSize: '0.95rem',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              cursor: 'pointer'
            }}
          >
            <CheckCircle2 size={17} /> Volver a Mi Cartón
          </button>
          
          <p style={{
            margin: 0,
            fontSize: '0.78rem',
            color: 'var(--text-vintage-muted)',
            fontStyle: 'italic',
            textAlign: 'center'
          }}>
            💡 El tablero se actualiza en vivo conforme el anfitrión extrae cada balota.
          </p>
        </div>
      </div>
    </ModalPortal>
  );
};

export default MasterBoardModal;
