import { useState, useMemo, useCallback } from 'react';
import { resolveWinnerPlayers } from '../utils/bingo';

/**
 * Hook compartido para resolver los jugadores ganadores de la ronda y abrir
 * automáticamente el tarjetón ganador una única vez por ronda finalizada,
 * permitiendo cerrarlo y reabrirlo manualmente sin efectos en cascada.
 */
export const useWinnerModalState = (playersList, gameState) => {
  const [override, setOverride] = useState({ winKey: '', open: null });

  const winnerPlayers = useMemo(
    () => resolveWinnerPlayers(playersList, gameState),
    [playersList, gameState]
  );

  const activeWinKey = (gameState?.status === 'finished' && winnerPlayers.length > 0)
    ? `${gameState.currentRound || 1}-${winnerPlayers.map(w => w.id).join(',')}`
    : '';

  const showWinnerModal = Boolean(activeWinKey) && (
    override.winKey === activeWinKey && override.open !== null
      ? override.open
      : true
  );

  const setShowWinnerModal = useCallback((nextOpen) => {
    setOverride(prev => {
      const resolved = typeof nextOpen === 'function'
        ? Boolean(nextOpen(Boolean(activeWinKey) && (prev.winKey === activeWinKey && prev.open !== null ? prev.open : true)))
        : Boolean(nextOpen);
      return { winKey: activeWinKey, open: resolved };
    });
  }, [activeWinKey]);

  return { showWinnerModal, setShowWinnerModal, winnerPlayers };
};
