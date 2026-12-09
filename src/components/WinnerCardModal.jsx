import { useState, useMemo } from 'react';
import { Trophy, Crown, CheckCircle2, Sparkles } from 'lucide-react';
import ModalPortal from './ModalPortal';
import BingoCard75 from './BingoCard75';
import BingoCard90 from './BingoCard90';
import PatternBadge from './PatternBadge';

/**
 * Modal celebratorio para mostrar el tarjetón ganador oficial de la ronda o torneo,
 * destacando con sello las balotas oficiales extraídas dentro de la dinámica activa.
 */
const WinnerCardModal = ({
  isOpen,
  onClose,
  winners = [],
  calledNumbers = [],
  mode = 75,
  winningPattern = 'full',
  paymentMode = false,
  currentRound = 1,
  isTournamentOver = false,
  tournamentWinner = null,
  targetWins = 3,
  currentUserId = null
}) => {
  const [selection, setSelection] = useState({ key: '', index: 0 });

  const calledSet = useMemo(() => {
    return new Set((calledNumbers || []).map(Number).filter(n => !isNaN(n)));
  }, [calledNumbers]);

  if (!isOpen || !Array.isArray(winners) || winners.length === 0) return null;

  const selectionKey = `${currentRound}-${winners.map(w => w.id).join(',')}`;
  const rawIndex = selection.key === selectionKey ? selection.index : 0;
  const safeIndex = rawIndex < winners.length ? rawIndex : 0;
  const activeWinner = winners[safeIndex];
  const isMe = Boolean(currentUserId && activeWinner?.id === currentUserId);

  return (
    <ModalPortal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="540px"
      zIndex={2650}
      showFiligree={true}
      closeTitle="Cerrar vista del tarjetón ganador"
      cardStyle={{
        padding: '1.35rem 1.15rem',
        boxShadow: '0 25px 65px rgba(0, 0, 0, 0.92), inset 0 0 35px rgba(197, 155, 39, 0.25)'
      }}
    >
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        flex: '1 1 auto',
        minHeight: 0,
        overflowY: 'auto',
        WebkitOverflowScrolling: 'touch',
        paddingRight: '2px'
      }}>
        {/* Encabezado Celebratorio */}
        <div style={{ textAlign: 'center', padding: '0 1.75rem', marginBottom: '0.75rem', flexShrink: 0 }}>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            padding: '0.2rem 0.75rem',
            borderRadius: '999px',
            background: isTournamentOver
              ? 'linear-gradient(180deg, #D4AF37 0%, #AA820A 100%)'
              : 'linear-gradient(180deg, #7E252D 0%, #4D1318 100%)',
            color: isTournamentOver ? '#2A1108' : '#FFF1C5',
            border: '1.5px solid var(--gold-primary)',
            fontFamily: 'var(--font-serif)',
            fontSize: '0.76rem',
            fontWeight: '900',
            letterSpacing: '0.8px',
            textTransform: 'uppercase',
            marginBottom: '0.4rem'
          }}>
            {isTournamentOver ? <Crown size={14} /> : <Trophy size={14} />}
            <span>
              {isTournamentOver
                ? `¡Gran Campeón del Torneo! • Meta ${targetWins}`
                : `¡Bingo Ganador! • Ronda ${currentRound}`}
            </span>
          </div>

          <h2 style={{
            fontFamily: 'var(--font-serif)',
            fontSize: 'clamp(1.2rem, 4vw, 1.55rem)',
            fontWeight: '900',
            color: 'var(--burgundy-primary)',
            margin: 0,
            lineHeight: 1.2
          }}>
            {isMe
              ? '🎉 ¡Felicidades, Cantaste Bingo!'
              : winners.length > 1
              ? `Tarjetones Ganadores (${winners.length})`
              : `Tarjetón Ganador de ${tournamentWinner && isTournamentOver ? tournamentWinner : activeWinner.name}`}
          </h2>
        </div>

        {/* Selector si hay empate (múltiples ganadores simultáneos) */}
        {winners.length > 1 && (
          <div style={{
            display: 'flex',
            justifyContent: 'center',
            gap: '0.45rem',
            flexWrap: 'wrap',
            marginBottom: '0.75rem',
            flexShrink: 0
          }}>
            {winners.map((w, idx) => {
              const isSelected = idx === safeIndex;
              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => setSelection({ key: selectionKey, index: idx })}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    padding: '0.35rem 0.7rem',
                    borderRadius: '999px',
                    border: isSelected ? '2px solid var(--gold-primary)' : '1.5px solid var(--gold-brass)',
                    background: isSelected
                      ? 'linear-gradient(180deg, #7E252D 0%, #4D1318 100%)'
                      : '#FFFDF9',
                    color: isSelected ? '#FFF1C5' : 'var(--text-vintage-dark)',
                    fontFamily: 'var(--font-serif)',
                    fontWeight: '800',
                    fontSize: '0.82rem',
                    cursor: 'pointer'
                  }}
                >
                  <span>{w.isCustomAvatar ? '🎟️' : (w.avatar || '👤')}</span>
                  <span>{w.name}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Tarjeta de identidad del ganador + Dinámica */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.6rem',
          flexWrap: 'wrap',
          background: 'linear-gradient(180deg, #FAF4E5 0%, #EEDDC0 100%)',
          border: '2px solid var(--gold-brass)',
          borderRadius: '10px',
          padding: '0.55rem 0.85rem',
          marginBottom: '0.75rem',
          flexShrink: 0
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
            <div style={{
              width: '38px',
              height: '38px',
              borderRadius: '50%',
              background: 'radial-gradient(circle, #7E252D 0%, #3F1015 100%)',
              border: '2px solid var(--gold-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.35rem',
              overflow: 'hidden',
              flexShrink: 0
            }}>
              {activeWinner.isCustomAvatar ? (
                <img src={activeWinner.avatar} alt={activeWinner.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                activeWinner.avatar || '🏆'
              )}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{
                fontFamily: 'var(--font-serif)',
                fontWeight: '900',
                fontSize: '1rem',
                color: 'var(--burgundy-primary)',
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                flexWrap: 'wrap'
              }}>
                <span>{activeWinner.name}</span>
                {isMe && (
                  <span style={{
                    backgroundColor: '#15803D',
                    color: '#FFF',
                    fontSize: '0.65rem',
                    padding: '1px 6px',
                    borderRadius: '999px',
                    fontWeight: '800'
                  }}>
                    TÚ
                  </span>
                )}
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-vintage-muted)', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                <CheckCircle2 size={12} color="#15803D" />
                <span>Validado con las balotas oficiales</span>
              </div>
            </div>
          </div>

          <PatternBadge
            patternId={winningPattern}
            mode={mode}
            compact={true}
            showDescription={false}
          />
        </div>

        {/* Tarjetón Ganador (Solo lectura con casillas ganadoras selladas) */}
        <div style={{
          width: '100%',
          maxWidth: '410px',
          margin: '0 auto',
          pointerEvents: 'none'
        }}>
          {mode === 75 ? (
            <BingoCard75
              card={activeWinner.card}
              markedNumbers={calledSet}
              toggleMark={() => {}}
              calledNumbers={calledNumbers}
              winningPattern={winningPattern}
              showPatternGuide={true}
              paymentMode={paymentMode}
            />
          ) : (
            <BingoCard90
              grid={activeWinner.card}
              markedNumbers={calledSet}
              toggleMark={() => {}}
              calledNumbers={calledNumbers}
            />
          )}
        </div>

        {/* Pie informativo y botón cerrar */}
        <div style={{ marginTop: '0.9rem', textAlign: 'center', flexShrink: 0 }}>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.3rem',
            fontSize: '0.75rem',
            color: 'var(--text-vintage-muted)',
            fontStyle: 'italic',
            marginBottom: '0.65rem'
          }}>
            <Sparkles size={13} color="#C59B27" />
            <span>Las casillas en burdeos corresponden a los números acertados de la ronda.</span>
          </div>

          <button
            type="button"
            className="btn-vintage-burgundy"
            onClick={onClose}
            style={{ width: '100%', padding: '0.7rem', fontSize: '1rem' }}
          >
            Cerrar y Continuar
          </button>
        </div>
      </div>
    </ModalPortal>
  );
};

export default WinnerCardModal;
