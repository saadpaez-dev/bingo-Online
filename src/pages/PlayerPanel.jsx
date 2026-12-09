import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { doc, onSnapshot, setDoc, updateDoc, collection, addDoc, serverTimestamp, getDoc } from 'firebase/firestore';
import { db, loginAnonymously } from '../firebase';
import { generateCard75, generateCard90, validateBingo75, validateBingo90, calculateCardProgress, getPattern, getPatternRequiredNumbers } from '../utils/bingo';
import BingoCard75 from '../components/BingoCard75';
import BingoCard90 from '../components/BingoCard90';
import PatternBadge from '../components/PatternBadge';
import ChatBox from '../components/Chat/ChatBox';
import LiveCommentsOverlay from '../components/Chat/LiveCommentsOverlay';
import BingoRaceModal from '../components/BingoRaceModal';
import BingoRaceHostWidget from '../components/BingoRaceHostWidget';
import MasterBoardModal from '../components/MasterBoardModal';
import ModalPortal from '../components/ModalPortal';
import WinnerCardModal from '../components/WinnerCardModal';
import { useWinnerModalState } from '../hooks/useWinnerModalState';
import { Trophy, RefreshCw, Image as ImageIcon, Lock, CheckCircle, Clock, ShieldCheck, CreditCard, Eye, EyeOff, Flame, ChevronLeft, ChevronRight, Home, MessageCircle, LayoutGrid } from 'lucide-react';
import confetti from 'canvas-confetti';
import { useSettings } from '../context/SettingsContext';
import VintageRoulette from '../components/VintageRoulette';
import VintageCage from '../components/VintageCage';
import bgTable from '../assets/bg-table.jpg';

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

const PlayerPanel = () => {
  const { gameId: rawGameId } = useParams();
  const gameId = useMemo(() => (rawGameId || '').trim().toUpperCase(), [rawGameId]);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedRole = searchParams.get('role'); // 'spectator'
  const [name, setName] = useState('');
  const [hasJoined, setHasJoined] = useState(false);
  const [gameState, setGameState] = useState(null);
  const [playerData, setPlayerData] = useState(null);
  const [markedNumbers, setMarkedNumbers] = useState(new Set());
  const [userId, setUserId] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [retryTrigger, setRetryTrigger] = useState(0);

  const nameRef = useRef(name);
  useEffect(() => {
    nameRef.current = name;
  }, [name]);

  const userIdRef = useRef(userId);
  useEffect(() => {
    userIdRef.current = userId;
  }, [userId]);
  
  const { playSound } = useSettings();

  const [avatar] = useState(() => {
    const emojis = ['🎩', '👑', '🎲', '⚜️', '🪙', '🦊', '🦁', '🦉'];
    return emojis[Math.floor(Math.random() * emojis.length)];
  });
  const [customAvatar, setCustomAvatar] = useState(null);

  const lastCalledCountRef = useRef(-1);
  const gameStateRef = useRef(null);
  const [allPlayers, setAllPlayers] = useState([]);
  const [showRaceModal, setShowRaceModal] = useState(false);
  const [showMasterBoardModal, setShowMasterBoardModal] = useState(false);
  const [showRouletteProjection, setShowRouletteProjection] = useState(false);
  const hideProjectionTimerRef = useRef(null);
  const [selectedObservedPlayerId, setSelectedObservedPlayerId] = useState(null);
  const [invalidBingoModal, setInvalidBingoModal] = useState({ show: false, message: '', title: '' });
  const winAnimationPlayedRef = useRef(false);
  const prevApprovedRef = useRef(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const { showWinnerModal, setShowWinnerModal, winnerPlayers } = useWinnerModalState(allPlayers, gameState);
  const [showDrawAnimation, setShowDrawAnimation] = useState(() => {
    const saved = localStorage.getItem('bingo_show_draw_animation');
    return saved !== null ? saved === 'true' : true;
  });

  const toggleShowDrawAnimation = () => {
    playSound('pop');
    setShowDrawAnimation(prev => {
      const next = !prev;
      localStorage.setItem('bingo_show_draw_animation', String(next));
      if (!next) {
        setShowRouletteProjection(false);
      } else if (gameState?.activeSpin && gameState.activeSpin.number) {
        setShowRouletteProjection(true);
      }
      return next;
    });
  };

  const triggerWinAnimation = useCallback(() => {
    playSound('win');
    // Disparo único y liviano de confeti
    confetti({
      particleCount: 70,
      spread: 65,
      origin: { y: 0.6 },
      colors: ['#5C1D24', '#D4AF37', '#2E7D32', '#F4E7CB']
    });
  }, [playSound]);

  // Listener de todos los jugadores de la sala (para la Carrera al Bingo y para el Observador)
  useEffect(() => {
    if (!gameId) return;
    const playersRef = collection(db, 'games', gameId, 'players');
    const unsubscribe = onSnapshot(playersRef, (snapshot) => {
      const pList = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      setAllPlayers(pList);
    });
    return () => unsubscribe();
  }, [gameId]);

  // Sincronizar en tiempo real el progreso de la carrera fusionando las fichas locales del usuario activo
  const activePlayersForRace = useMemo(() => {
    const currentMarkedArr = Array.from(markedNumbers).map(n => Number(n)).filter(n => !isNaN(n));
    return allPlayers.map(p => {
      if (p.id === userId) {
        return {
          ...p,
          card: playerData?.card || p.card,
          markedNumbers: currentMarkedArr
        };
      }
      return p;
    });
  }, [allPlayers, userId, playerData?.card, markedNumbers]);

  // Mantener referencia actualizada de gameState para efectos
  useEffect(() => {
    gameStateRef.current = gameState;
  }, [gameState]);

  // Inicialización y auto-reconexión si el jugador ya estaba registrado en la sala (solo al montar sala)
  useEffect(() => {
    if (!gameId) return;
    let isCancelled = false;

    loginAnonymously().then(async (user) => {
      if (isCancelled) return;
      setUserId(user.uid);
      try {
        const playerSnap = await getDoc(doc(db, 'games', gameId, 'players', user.uid));
        if (playerSnap.exists() && !isCancelled) {
          const pData = playerSnap.data();
          setName(pData.name || '');
          setPlayerData(pData);
          if (Array.isArray(pData.markedNumbers) && pData.markedNumbers.length > 0) {
            setMarkedNumbers(new Set(pData.markedNumbers.map(n => Number(n)).filter(n => !isNaN(n))));
          } else {
            // Intentar restaurar desde respaldo local de la sesión
            try {
              const cached = localStorage.getItem(`bingo_marked_${gameId}_${user.uid}`);
              if (cached) {
                const parsed = JSON.parse(cached);
                if (Array.isArray(parsed) && parsed.length > 0) {
                  setMarkedNumbers(new Set(parsed.map(n => Number(n)).filter(n => !isNaN(n))));
                }
              }
            } catch (e) {}
          }
          setHasJoined(true);
          localStorage.setItem('bingo_player_active_game', gameId);
          // Reactivar presencia online en la sala
          updateDoc(doc(db, 'games', gameId, 'players', user.uid), {
            isOnline: true,
            lastSeen: Date.now()
          }).catch(() => {});
        }
      } catch (err) {
        console.error("Error auto-reconectando jugador:", err);
      }
    });

    return () => {
      isCancelled = true;
    };
  }, [gameId]);

  // Escucha del estado del juego en tiempo real (games/{gameId})
  useEffect(() => {
    if (!gameId) {
      setErrorMsg('Código de sala no válido.');
      return;
    }

    const gameRef = doc(db, 'games', gameId);
    let isSubscribed = true;

    const unsubscribe = onSnapshot(
      gameRef,
      (docSnap) => {
        if (!isSubscribed) return;
        if (docSnap.exists()) {
          // Limpiar inmediatamente cualquier error previo
          setErrorMsg('');
          const data = docSnap.data();
          setGameState(data);
          
          if (data.calledNumbers && data.status === 'playing') {
            if (lastCalledCountRef.current === -1) {
              lastCalledCountRef.current = data.calledNumbers.length;
            } else if (data.calledNumbers.length > lastCalledCountRef.current) {
              playSound('pop');
              lastCalledCountRef.current = data.calledNumbers.length;
            }
          }

          if (data.status === 'finished' && data.winners?.includes(nameRef.current)) {
            if (!winAnimationPlayedRef.current) {
              winAnimationPlayedRef.current = true;
              triggerWinAnimation();
            }
          } else if (data.status !== 'finished') {
            winAnimationPlayedRef.current = false;
          }

          // Si el anfitrión inició nueva ronda o limpió balotas (waiting con 0 balotas)
          if (data.status === 'waiting' && (!data.calledNumbers || data.calledNumbers.length === 0)) {
            setMarkedNumbers(new Set());
            lastCalledCountRef.current = 0;
            if (userIdRef.current) {
              try {
                localStorage.removeItem(`bingo_marked_${gameId}_${userIdRef.current}`);
              } catch (e) {}
            }
          }
        } else {
          // Si proviene de la memoria caché local y el servidor aún no ha respondido, no reportar error de inmediato
          if (docSnap.metadata?.fromCache) {
            return;
          }
          setErrorMsg('La sala no existe o ha sido cerrada.');
        }
      },
      (error) => {
        if (!isSubscribed) return;
        console.warn('Error en onSnapshot de la sala:', error);
        // Fallback usando getDoc directo en caso de problemas con WebSockets o bloqueadores
        getDoc(gameRef)
          .then((snap) => {
            if (!isSubscribed) return;
            if (snap.exists()) {
              setErrorMsg('');
              setGameState(snap.data());
            } else {
              setErrorMsg('La sala no existe o ha sido cerrada.');
            }
          })
          .catch((err) => {
            if (!isSubscribed) return;
            console.error('Error en fallback getDoc:', err);
            setErrorMsg('No se pudo conectar a la sala. Si tienes un bloqueador de anuncios o escudos de Brave activos, por favor desactívalos para permitir la conexión.');
          });
      }
    );

    return () => {
      isSubscribed = false;
      unsubscribe();
    };
  }, [gameId, retryTrigger, playSound, triggerWinAnimation]);

  // Listener de los datos del jugador en tiempo real
  useEffect(() => {
    if (!userId || !hasJoined) return;

    const playerRef = doc(db, 'games', gameId, 'players', userId);
    const unsubscribe = onSnapshot(playerRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setPlayerData(data);

        // Si el anfitrión inició nueva ronda o limpió fichas en estado 'waiting'
        if (Array.isArray(data.markedNumbers) && data.markedNumbers.length === 0 && gameStateRef.current?.status === 'waiting') {
          setMarkedNumbers(new Set());
          try {
            localStorage.removeItem(`bingo_marked_${gameId}_${userId}`);
          } catch (e) {}
        }

        // Sonido triunfal de desbloqueo cuando el anfitrión aprueba la inscripción
        if (data.paymentStatus === 'approved' && !prevApprovedRef.current) {
          playSound('start');
          prevApprovedRef.current = true;
        }
      }
    });

    return () => unsubscribe();
  }, [userId, hasJoined, gameId, playSound]);

  // Monitoreo de presencia en tiempo real (Heartbeat y detección de salida)
  useEffect(() => {
    if (!userId || !hasJoined || !gameId) return;

    const pingOnline = () => {
      updateDoc(doc(db, 'games', gameId, 'players', userId), {
        isOnline: true,
        lastSeen: Date.now()
      }).catch(() => {});
    };

    pingOnline();
    const heartbeatTimer = setInterval(pingOnline, 15000);

    const markOffline = () => {
      updateDoc(doc(db, 'games', gameId, 'players', userId), {
        isOnline: false,
        leftAt: Date.now()
      }).catch(() => {});
    };

    window.addEventListener('beforeunload', markOffline);
    window.addEventListener('pagehide', markOffline);

    return () => {
      clearInterval(heartbeatTimer);
      window.removeEventListener('beforeunload', markOffline);
      window.removeEventListener('pagehide', markOffline);
    };
  }, [userId, hasJoined, gameId]);

  const handleLeaveRoom = async () => {
    if (userId && gameId) {
      try {
        await updateDoc(doc(db, 'games', gameId, 'players', userId), {
          isOnline: false,
          leftAt: Date.now()
        });
        const messagesRef = collection(db, 'games', gameId, 'messages');
        await addDoc(messagesRef, {
          text: `🚪 ${name || 'Un participante'} ha salido de la sala.`,
          isReaction: false,
          isSystem: true,
          senderName: 'Sistema',
          isHost: false,
          timestamp: serverTimestamp(),
          createdAt: Date.now()
        });
      } catch (err) {
        console.warn("Error marcando salida del jugador:", err);
      }
    }
    localStorage.removeItem('bingo_player_active_game');
    navigate('/');
  };

  // Proyección de la Ruleta sobre el Cartón cuando hay un giro en tiempo real
  useEffect(() => {
    if (gameState?.activeSpin && gameState.activeSpin.number) {
      if (!showDrawAnimation) return; // Solo proyectar automáticamente si el jugador lo tiene activado
      if (hideProjectionTimerRef.current) {
        clearTimeout(hideProjectionTimerRef.current);
        hideProjectionTimerRef.current = null;
      }
      setShowRouletteProjection(true);
    }
  }, [gameState?.activeSpin, showDrawAnimation]);

  useEffect(() => {
    return () => {
      if (hideProjectionTimerRef.current) {
        clearTimeout(hideProjectionTimerRef.current);
      }
    };
  }, []);

  const handleRouletteComplete = useCallback(() => {
    if (hideProjectionTimerRef.current) clearTimeout(hideProjectionTimerRef.current);
    // Permanece visible 2.5 segundos para apreciar el número revelado y luego desaparece
    hideProjectionTimerRef.current = setTimeout(() => {
      setShowRouletteProjection(false);
    }, 2500);
  }, []);

  // Ejecución del tiro concedido al jugador por el anfitrión
  const handlePlayerSpinRoulette = async () => {
    if (!gameState || gameState.activeSpin !== null) return;
    playSound('pop');

    const gameRef = doc(db, 'games', gameId);
    const snap = await getDoc(gameRef);
    if (!snap.exists()) return;

    const freshState = snap.data();
    if (freshState.status !== 'playing') return;

    const maxNumber = freshState.mode === 75 ? 75 : 90;
    const called = freshState.calledNumbers || [];

    if (called.length >= maxNumber) return;

    let nextNum;
    const calledSet = new Set(called);
    do {
      nextNum = Math.floor(Math.random() * maxNumber) + 1;
    } while (calledSet.has(nextNum));

    const now = Date.now();
    const currentDur = freshState.spinDuration || 3;
    const currentSpins = freshState.assignedSpinner?.remainingSpins || 1;
    const nextRemaining = currentSpins - 1;

    // 1. Iniciar giro en simultáneo para toda la sala
    await updateDoc(gameRef, {
      activeSpin: {
        number: nextNum,
        spinDuration: currentDur,
        startedAt: now
      },
      lastSpinAt: now,
      assignedSpinner: nextRemaining > 0 
        ? { ...freshState.assignedSpinner, remainingSpins: nextRemaining }
        : null
    });

    // 2. Al detenerse físicamente la ruleta, oficializar el número
    const durationMs = Math.round(currentDur * 1000);
    setTimeout(async () => {
      playSound('pop');
      await updateDoc(gameRef, {
        calledNumbers: [...called, nextNum],
        activeSpin: null
      });
    }, durationMs);
  };

  const handleJoin = async (e, joinRole = 'paid') => {
    if (e) e.preventDefault();
    if (!name.trim()) return;

    const isSpectator = joinRole === 'spectator';
    const isPaymentRequired = !!gameState.paymentMode;
    const card = isSpectator ? null : (gameState.mode === 75 ? generateCard75() : generateCard90());
    
    // Si es observador no requiere pago; si es jugador de pago pasa a pending_approval; si es gratis approved
    const initialPaymentStatus = isSpectator ? 'spectator' : (!isPaymentRequired ? 'approved' : 'pending_approval');
    
    await setDoc(doc(db, 'games', gameId, 'players', userId), {
      name: name.trim(),
      avatar: customAvatar ? customAvatar : avatar,
      isCustomAvatar: !!customAvatar,
      card: card,
      bingoClaimed: false,
      isValidated: false,
      wins: 0,
      role: isSpectator ? 'spectator' : 'player',
      paymentStatus: initialPaymentStatus,
      isOnline: true,
      lastSeen: Date.now(),
      joinedAt: Date.now(),
      leftAt: null,
      markedNumbers: []
    });
    
    localStorage.setItem('bingo_player_active_game', gameId);
    setHasJoined(true);
  };

  const upgradeToPlayer = async () => {
    playSound('pop');
    const card = gameState.mode === 75 ? generateCard75() : generateCard90();
    await updateDoc(doc(db, 'games', gameId, 'players', userId), {
      card: card,
      role: 'player',
      paymentStatus: 'pending_approval'
    });
  };

  const notifyPayment = async () => {
    playSound('pop');
    await updateDoc(doc(db, 'games', gameId, 'players', userId), {
      paymentStatus: 'pending_approval'
    });
  };

  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxSize = 150;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxSize) {
            height *= maxSize / width;
            width = maxSize;
          }
        } else {
          if (height > maxSize) {
            width *= maxSize / height;
            height = maxSize;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        
        const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        setCustomAvatar(dataUrl);
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  };

  const changeCard = async () => {
    if (gameState.status !== 'waiting') return;
    const newCard = gameState.mode === 75 ? generateCard75() : generateCard90();
    setMarkedNumbers(new Set());
    if (userId && gameId) {
      try {
        localStorage.removeItem(`bingo_marked_${gameId}_${userId}`);
      } catch (e) {}
      await updateDoc(doc(db, 'games', gameId, 'players', userId), {
        card: newCard,
        markedNumbers: []
      });
    }
  };

  const toggleMark = (num) => {
    if (num === 'FREE' || num === null) return;

    const activePattern = gameState?.winningPattern || 'full';
    let requiredSet = null;
    if (gameState?.mode === 75 && activePattern !== 'full' && playerData?.card) {
      requiredSet = new Set(getPatternRequiredNumbers(playerData.card, activePattern).map(Number));
      if (!requiredSet.has(Number(num))) {
        return;
      }
    }
    
    playSound('draw');
    const numericVal = typeof num === 'string' && !isNaN(Number(num)) ? Number(num) : num;
    
    setMarkedNumbers(prev => {
      const newSet = new Set(prev);
      if (newSet.has(numericVal)) {
        newSet.delete(numericVal);
        newSet.delete(String(numericVal));
      } else if (newSet.has(num)) {
        newSet.delete(num);
        newSet.delete(numericVal);
      } else {
        newSet.add(numericVal);
      }
      let nextList = Array.from(newSet).map(n => Number(n)).filter(n => !isNaN(n));
      if (requiredSet) {
        nextList = nextList.filter(n => requiredSet.has(n));
      }

      // Guardar de inmediato con los datos reales calculados
      if (userId && gameId) {
        try {
          localStorage.setItem(`bingo_marked_${gameId}_${userId}`, JSON.stringify(nextList));
        } catch (e) {}

        updateDoc(doc(db, 'games', gameId, 'players', userId), {
          markedNumbers: nextList
        }).catch(e => console.error('Error guardando ficha marcada:', e));
      }

      return newSet;
    });
  };

  const claimBingo = async () => {
    if (gameState.status !== 'playing') {
      playSound('pop');
      setInvalidBingoModal({
        show: true,
        title: 'Partida en Pausa',
        message: 'La extracción de números no está en curso en este momento. Espera a que el anfitrión inicie la ronda.'
      });
      return;
    }

    const activePattern = gameState.winningPattern || 'full';
    const isValid = gameState.mode === 75 
      ? validateBingo75(playerData.card, gameState.calledNumbers, activePattern)
      : validateBingo90(playerData.card, gameState.calledNumbers, activePattern);

    if (isValid) {
      await updateDoc(doc(db, 'games', gameId, 'players', userId), {
        bingoClaimed: true,
        isValidated: true
      });
    } else {
      playSound('pop');
      const patternInfo = getPattern(activePattern);
      setInvalidBingoModal({
        show: true,
        title: '¡Bingo Inválido!',
        message: gameState.mode === 75 && activePattern !== 'full'
          ? `Tu cartón aún no completa la figura requerida (${patternInfo.name}: ${patternInfo.description}). ¡Revisa tus números marcados y sigue jugando!`
          : 'Tu cartón aún no cumple con la condición de victoria o te faltan números por salir en el bolillero. ¡Revisa con calma y sigue jugando!'
      });
      await updateDoc(doc(db, 'games', gameId, 'players', userId), {
        bingoClaimed: true,
        isValidated: false
      });
      setTimeout(() => {
        updateDoc(doc(db, 'games', gameId, 'players', userId), {
          bingoClaimed: false
        });
      }, 3000);
    }
  };

  const sendReaction = async (emoji) => {
    playSound('pop');
    try {
      const messagesRef = collection(db, 'games', gameId, 'messages');
      await addDoc(messagesRef, {
        text: emoji,
        isReaction: true,
        senderName: name || 'Jugador',
        avatar: playerData?.avatar || avatar,
        isCustomAvatar: !!playerData?.isCustomAvatar,
        isHost: false,
        timestamp: serverTimestamp(),
        createdAt: Date.now()
      });
    } catch (e) {
      console.error('Error enviando reacción en streaming:', e);
    }
  };

  if (errorMsg) {
    return (
      <div 
        className="dealer-page-wrapper"
        style={{
          backgroundImage: `radial-gradient(ellipse at center, rgba(30, 12, 6, 0.4) 0%, rgba(10, 4, 2, 0.82) 100%), url(${bgTable})`
        }}
      >
        <div className="app-container" style={{ alignItems: 'center', justifyContent: 'center', minHeight: '90vh', padding: '1rem' }}>
          <div className="vintage-parchment-card animate-pop text-center" style={{ maxWidth: '480px', padding: '2.5rem 2rem' }}>
            <FiligreeCorner position="top-left" />
            <FiligreeCorner position="top-right" />
            <FiligreeCorner position="bottom-left" />
            <FiligreeCorner position="bottom-right" />

            <div style={{
              width: '75px',
              height: '75px',
              borderRadius: '50%',
              margin: '0 auto 1.25rem',
              background: 'radial-gradient(circle at 35% 30%, #8b2834 0%, var(--burgundy-primary) 60%, var(--burgundy-dark) 100%)',
              border: '3px solid var(--gold-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '2.2rem',
              boxShadow: '0 6px 14px rgba(0,0,0,0.35)'
            }}>
              ⚠️
            </div>

            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.75rem', color: 'var(--burgundy-primary)', fontWeight: '900', margin: '0 0 0.6rem' }}>
              Sala no disponible
            </h2>

            <div style={{
              display: 'inline-block',
              background: 'rgba(92, 29, 36, 0.08)',
              border: '1.5px dashed var(--gold-brass)',
              borderRadius: '8px',
              padding: '0.45rem 1rem',
              marginBottom: '1rem',
              fontSize: '0.95rem',
              fontFamily: 'var(--font-sans)',
              fontVariantNumeric: 'tabular-nums',
              fontWeight: 'bold',
              color: 'var(--burgundy-primary)'
            }}>
              Código buscado: <span style={{ color: '#80141D', letterSpacing: '1.5px' }}>{gameId || 'Ninguno'}</span>
            </div>

            <p style={{ fontSize: '0.95rem', color: '#4A2810', lineHeight: 1.5, margin: '0 auto 1.5rem', maxWidth: '380px' }}>
              {errorMsg}
            </p>

            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="vintage-brass-plaque"
                onClick={() => {
                  playSound('pop');
                  setErrorMsg('');
                  setRetryTrigger(prev => prev + 1);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  padding: '0.75rem 1.4rem',
                  fontSize: '0.95rem',
                  cursor: 'pointer'
                }}
              >
                <RefreshCw size={17} /> Reintentar
              </button>

              <button
                type="button"
                className="btn-vintage-burgundy"
                onClick={() => {
                  playSound('pop');
                  navigate('/');
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  padding: '0.75rem 1.4rem',
                  fontSize: '0.95rem',
                  cursor: 'pointer'
                }}
              >
                <Home size={17} /> Volver al Inicio
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!gameState) {
    return (
      <div 
        className="dealer-page-wrapper"
        style={{
          backgroundImage: `radial-gradient(ellipse at center, rgba(30, 12, 6, 0.45) 0%, rgba(10, 4, 2, 0.8) 100%), url(${bgTable})`,
          justifyContent: 'center',
          alignItems: 'center',
          minHeight: '90vh',
          display: 'flex'
        }}
      >
        <div className="vintage-parchment-card text-center animate-pop" style={{ maxWidth: '360px', padding: '2.5rem 2rem' }}>
          <FiligreeCorner position="top-left" />
          <FiligreeCorner position="top-right" />
          <FiligreeCorner position="bottom-left" />
          <FiligreeCorner position="bottom-right" />
          <span style={{ fontSize: '2.5rem' }}>🎲</span>
          <h3 style={{ fontFamily: 'var(--font-serif)', fontWeight: 'bold', marginTop: '0.75rem', color: 'var(--burgundy-primary)' }}>
            Conectando a la Sala {gameId}...
          </h3>
          <p style={{ fontSize: '0.85rem', color: '#6A4525', marginTop: '0.25rem' }}>
            Preparando tu mesa en el Salón Vintage...
          </p>
        </div>
      </div>
    );
  }

  // =========================================================================
  // ESTADO ESPECIAL: SALA CLAUSURADA O CERRADA POR EL ANFITRIÓN
  // =========================================================================
  if (gameState.status === 'closed') {
    return (
      <div 
        className="dealer-page-wrapper"
        style={{
          backgroundImage: `radial-gradient(ellipse at center, rgba(30, 12, 6, 0.4) 0%, rgba(10, 4, 2, 0.82) 100%), url(${bgTable})`
        }}
      >
        <div className="app-container" style={{ alignItems: 'center', justifyContent: 'center', minHeight: '90vh' }}>
          <div className="vintage-parchment-card animate-pop text-center" style={{ maxWidth: '480px', padding: '2.5rem 2rem' }}>
            <FiligreeCorner position="top-left" />
            <FiligreeCorner position="top-right" />
            <FiligreeCorner position="bottom-left" />
            <FiligreeCorner position="bottom-right" />

            <div style={{
              width: '75px',
              height: '75px',
              borderRadius: '50%',
              margin: '0 auto 1.25rem',
              background: 'radial-gradient(circle at 35% 30%, #8b2834 0%, var(--burgundy-primary) 60%, var(--burgundy-dark) 100%)',
              border: '3px solid var(--gold-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '2.2rem',
              boxShadow: '0 6px 14px rgba(0,0,0,0.35)'
            }}>
              🏛️
            </div>

            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.75rem', color: 'var(--burgundy-primary)', fontWeight: '900', margin: '0 0 0.6rem' }}>
              Sala Clausurada
            </h2>

            <p style={{ fontSize: '0.96rem', color: '#4A2810', lineHeight: 1.5, margin: '0 auto 1.5rem', maxWidth: '380px' }}>
              El anfitrión ha dado por finalizada y cerrada esta sala de juego. Gracias por participar en el torneo.
            </p>

            <button
              className="btn-vintage-burgundy"
              onClick={() => {
                localStorage.removeItem('bingo_player_active_game');
                navigate('/');
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.85rem 2rem',
                fontSize: '1.05rem',
                cursor: 'pointer'
              }}
            >
              <Home size={18} /> Volver al Inicio
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // ESTADO 1: PANTALLA DE INGRESO Y REGISTRO AL TORNEO (!hasJoined)
  // =========================================================================
  if (!hasJoined) {
    return (
      <div 
        className="dealer-page-wrapper"
        style={{
          backgroundImage: `radial-gradient(ellipse at center, rgba(30, 12, 6, 0.4) 0%, rgba(10, 4, 2, 0.82) 100%), url(${bgTable})`
        }}
      >
        <div className="app-container" style={{ alignItems: 'center', justifyContent: 'center', minHeight: '90vh' }}>
          <div className="vintage-parchment-card animate-pop" style={{ maxWidth: '460px', padding: '2.5rem 2rem' }}>
          
          <FiligreeCorner position="top-left" />
          <FiligreeCorner position="top-right" />
          <FiligreeCorner position="bottom-left" />
          <FiligreeCorner position="bottom-right" />

          {/* Medallón con foto de perfil o avatar */}
          <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
            <div style={{ 
              width: '105px', 
              height: '105px', 
              margin: '0 auto 1rem',
              borderRadius: '50%',
              background: 'radial-gradient(circle at 35% 30%, #8b2834 0%, var(--burgundy-primary) 60%, var(--burgundy-dark) 100%)',
              border: '4px solid var(--gold-primary)',
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center',
              fontSize: '3.5rem', 
              overflow: 'hidden',
              boxShadow: '0 8px 18px rgba(0,0,0,0.5), inset 0 2px 4px rgba(255,255,255,0.4)',
              position: 'relative'
            }}>
              {customAvatar ? (
                <img src={customAvatar} alt="Perfil" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                avatar
              )}
              
              <label style={{
                position: 'absolute', bottom: 0, right: 0, left: 0,
                backgroundColor: 'rgba(20, 10, 5, 0.75)', color: 'var(--text-gold-emboss)',
                fontSize: '0.75rem', padding: '0.25rem', cursor: 'pointer',
                textAlign: 'center', borderTop: '1px solid var(--gold-brass)'
              }}>
                <ImageIcon size={14} style={{ margin: '0 auto' }} />
                <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleImageUpload} />
              </label>
            </div>
            
            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.75rem', color: 'var(--text-vintage-dark)', fontWeight: '800', margin: 0 }}>
              Recepción del Torneo
            </h2>
            <span className="vintage-brass-plaque" style={{ display: 'inline-block', marginTop: '0.3rem', padding: '0.15rem 0.75rem' }}>
              Sala {gameId}
            </span>
          </div>

          <form style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', alignItems: 'center' }}>
            
            {/* Input Nombre */}
            <div className="vintage-brass-slot" style={{ width: '100%', maxWidth: '340px' }}>
              <div className="slot-screw tl" />
              <div className="slot-screw tr" />
              <div className="slot-screw bl" />
              <div className="slot-screw br" />
              <div className="vintage-slot-window">
                <input 
                  type="text" 
                  className="vintage-slot-input" 
                  placeholder="ESCRIBE TU NOMBRE" 
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  maxLength={15}
                />
              </div>
            </div>

            {/* Banner si viene con invitación de Observador */}
            {requestedRole === 'spectator' && (
              <div style={{
                background: 'linear-gradient(180deg, #FAF4E5 0%, #E8D5B7 100%)',
                border: '1.5px solid var(--gold-brass)',
                borderRadius: '8px',
                padding: '0.6rem 0.85rem',
                fontSize: '0.85rem',
                color: '#3A1015',
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
                maxWidth: '340px',
                width: '100%',
                fontWeight: 'bold',
                fontFamily: 'var(--font-serif)',
                boxShadow: '0 2px 5px rgba(0,0,0,0.1)'
              }}>
                <Eye size={18} color="#8C6B23" />
                <span>Modo Observador: Podrás ver el bolillero y los cartones en tiempo real.</span>
              </div>
            )}

            {/* Opciones de Entrada */}
            {requestedRole === 'spectator' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', width: '100%', maxWidth: '340px' }}>
                <button 
                  type="button" 
                  className="btn-vintage-burgundy" 
                  disabled={!name.trim()}
                  onClick={(e) => handleJoin(e, 'spectator')}
                  style={{ width: '100%', padding: '0.85rem 0.5rem', fontSize: '1.05rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}
                >
                  <Eye size={18} /> Entrar a Observar en Vivo
                </button>
                <button 
                  type="button" 
                  className="btn btn-secondary" 
                  disabled={!name.trim()}
                  onClick={(e) => handleJoin(e, 'paid')}
                  style={{ width: '100%', padding: '0.6rem 0.5rem', fontSize: '0.88rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}
                >
                  Cambiar a Jugar con Cartón
                </button>
              </div>
            ) : gameState.paymentMode ? (
              <div 
                style={{ 
                  width: '100%', 
                  maxWidth: '340px',
                  background: 'linear-gradient(180deg, #FAF4E5 0%, #E8D5B7 100%)',
                  border: '2px solid var(--gold-brass)',
                  borderRadius: '10px',
                  padding: '1rem',
                  textAlign: 'center',
                  boxShadow: '0 3px 8px rgba(0,0,0,0.12)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', color: '#5C1D24', fontWeight: '800', fontFamily: 'var(--font-serif)', fontSize: '1.1rem' }}>
                  <Trophy size={18} />
                  <span>Torneo Oficial ({gameState.targetWins} Victorias)</span>
                </div>

                <div style={{ fontSize: '0.85rem', color: '#2C1A0E', margin: '0.4rem 0' }}>
                  Inscripción única por jugador:
                </div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.5rem', fontWeight: '900', color: 'var(--burgundy-primary)' }}>
                  {gameState.cardPrice}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-vintage-muted)', fontStyle: 'italic', marginTop: '0.3rem' }}>
                  * Cubre todas las rondas del torneo hasta disputar el premio.
                </div>

                {/* Botones de Entrada de Pago */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', marginTop: '1rem' }}>
                  <button 
                    type="button" 
                    className="btn-vintage-burgundy" 
                    disabled={!name.trim()}
                    onClick={(e) => handleJoin(e, 'paid')}
                    style={{ width: '100%', padding: '0.85rem 0.5rem', fontSize: '1.05rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}
                  >
                    <CheckCircle size={18} /> Ya realicé mi pago
                  </button>

                  <button 
                    type="button" 
                    className="btn btn-secondary" 
                    disabled={!name.trim()}
                    onClick={(e) => handleJoin(e, 'spectator')}
                    style={{ 
                      width: '100%',
                      padding: '0.65rem 0.5rem',
                      fontSize: '0.95rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.4rem',
                      fontFamily: 'var(--font-serif)',
                      fontWeight: '700'
                    }}
                  >
                    <Eye size={17} /> Solo Observador (Ver en Vivo)
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', width: '100%', maxWidth: '340px' }}>
                <button 
                  type="button" 
                  className="btn-vintage-burgundy" 
                  disabled={!name.trim()}
                  onClick={(e) => handleJoin(e, 'paid')}
                  style={{ width: '100%', padding: '0.85rem 0.5rem', fontSize: '1.05rem' }}
                >
                  Entrar a Jugar Gratis
                </button>

                <button 
                  type="button" 
                  className="btn btn-secondary"
                  disabled={!name.trim()}
                  onClick={(e) => handleJoin(e, 'spectator')}
                  style={{ 
                    width: '100%',
                    padding: '0.65rem 0.5rem',
                    fontSize: '0.95rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.4rem',
                    fontFamily: 'var(--font-serif)',
                    fontWeight: '700'
                  }}
                >
                  <Eye size={17} /> Solo Observador (Ver en Vivo)
                </button>
              </div>
            )}

          </form>
        </div>
      </div>
    </div>
    );
  }

  // =========================================================================
  // ESTADO 2: SALA DE ESPERA VIP DE VALIDACIÓN (hasJoined && !isApproved)
  // =========================================================================
  const isPaymentRequired = !!gameState.paymentMode;
  const isSpectator = playerData?.role === 'spectator';
  const isApproved = isSpectator || !isPaymentRequired || playerData?.paymentStatus === 'approved';
  const isPaymentPending = playerData?.paymentStatus === 'pending_approval';

  if (!isApproved) {
    return (
      <div 
        className="dealer-page-wrapper"
        style={{
          backgroundImage: `radial-gradient(ellipse at center, rgba(30, 12, 6, 0.4) 0%, rgba(10, 4, 2, 0.82) 100%), url(${bgTable})`
        }}
      >
        <div className="app-container" style={{ alignItems: 'center', justifyContent: 'center', minHeight: '90vh' }}>
        
        {/* Comentarios en vivo para hablar con el anfitrión mientras espera */}
        <LiveCommentsOverlay gameId={gameId} />

        <div className="vintage-parchment-card animate-pop" style={{ maxWidth: '480px', padding: '2.5rem 2rem', textAlign: 'center' }}>
          <FiligreeCorner position="top-left" />
          <FiligreeCorner position="top-right" />
          <FiligreeCorner position="bottom-left" />
          <FiligreeCorner position="bottom-right" />

          {/* Avatar del jugador */}
          <div style={{
            width: '85px',
            height: '85px',
            margin: '0 auto 1rem',
            borderRadius: '50%',
            background: 'radial-gradient(circle at 35% 30%, #8b2834 0%, var(--burgundy-primary) 60%, var(--burgundy-dark) 100%)',
            border: '3px solid var(--gold-primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '2.8rem',
            overflow: 'hidden',
            boxShadow: '0 8px 18px rgba(0,0,0,0.4)'
          }}>
            {playerData?.isCustomAvatar ? (
              <img src={playerData.avatar} alt="Perfil" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              playerData?.avatar || avatar
            )}
          </div>

          <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.6rem', fontWeight: '800', color: 'var(--text-vintage-dark)', margin: 0 }}>
            Hola, {name} 👋
          </h3>

          <div style={{ margin: '1.25rem 0', padding: '1.25rem', borderRadius: '12px', background: '#FFFDF9', border: '1.5px solid var(--gold-brass)', boxShadow: '0 4px 10px rgba(0,0,0,0.1)' }}>
            <div style={{
              width: '60px',
              height: '60px',
              margin: '0 auto 0.75rem',
              borderRadius: '50%',
              background: isPaymentPending ? '#FEF3C7' : '#FEE2E2',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: isPaymentPending ? '#D97706' : '#DC2626'
            }}>
              {isPaymentPending ? <Clock size={32} /> : <Lock size={32} />}
            </div>

            <h4 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.3rem', fontWeight: '800', margin: '0 0 0.5rem', color: '#3A1015' }}>
              {isPaymentPending ? 'Inscripción Notificada al Anfitrión' : 'Inscripción Pendiente de Pago'}
            </h4>

            <p style={{ fontSize: '0.95rem', color: '#4A2810', lineHeight: 1.4, margin: '0 0 1rem' }}>
              {isPaymentPending
                ? `El anfitrión de la sala está confirmando tu aporte (${gameState.cardPrice}). Tu cartón se cargará automáticamente en esta pantalla en cuanto te habilite.`
                : `Para habilitar tu cartón en el torneo (${gameState.cardPrice}), transfiere tu aporte y pulsa el botón de abajo.`
              }
            </p>

            {isPaymentPending ? (
              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.5rem 1rem',
                borderRadius: '999px',
                background: '#FEF3C7',
                color: '#92400E',
                fontSize: '0.85rem',
                fontWeight: 'bold',
                fontFamily: 'var(--font-serif)'
              }}>
                <Clock size={16} /> Esperando aprobación del anfitrión...
              </div>
            ) : (
              <button
                type="button"
                className="btn-vintage-burgundy"
                onClick={notifyPayment}
                style={{ width: '100%', padding: '0.85rem' }}
              >
                <CheckCircle size={18} /> Ya realicé mi pago / Confirmar
              </button>
            )}
          </div>

          <p style={{ fontSize: '0.8rem', color: 'var(--text-vintage-muted)', fontStyle: 'italic', margin: 0 }}>
            💡 Puedes usar el chat de la mesa para avisarle al anfitrión.
          </p>
        </div>

        {/* Chat disponible para avisarle al anfitrión */}
        <ChatBox
          gameId={gameId}
          currentUser={{
            name: name,
            avatar: playerData?.avatar || avatar,
            isCustomAvatar: playerData?.isCustomAvatar,
            isHost: false
          }}
        />
      </div>
    </div>
    );
  }

  // =========================================================================
  // ESTADO 3: ¡MESA DE JUEGO Y CARTÓN HABILITADO AL 100%!
  // =========================================================================
  const maxNumber = gameState.mode === 75 ? 75 : 90;
  const called = gameState.calledNumbers || [];
  const currentNumber = called.length > 0 ? called[called.length - 1] : null;
  const targetWins = gameState.targetWins || 3;
  const currentRound = gameState.currentRound || 1;

  let currentLetter = '';
  if (gameState.mode === 75 && currentNumber) {
    if (currentNumber <= 15) currentLetter = 'B';
    else if (currentNumber <= 30) currentLetter = 'I';
    else if (currentNumber <= 45) currentLetter = 'N';
    else if (currentNumber <= 60) currentLetter = 'G';
    else currentLetter = 'O';
  }

  // Turno concedido al jugador por el anfitrión para hacer girar la biela
  const isMyTurnToSpin = Boolean(
    gameState?.status === 'playing' &&
    gameState?.assignedSpinner?.playerId === userId &&
    (gameState?.assignedSpinner?.remainingSpins || 0) > 0
  );

  // Jugadores activos con cartón en la sala
  const playingPlayers = allPlayers.filter(p => p.role !== 'spectator' && p.card);
  
  // Jugador seleccionado para inspeccionar en modo observador
  const observedPlayer = playingPlayers.find(p => p.id === selectedObservedPlayerId) || playingPlayers[0] || null;
  const observedProgress = observedPlayer ? calculateCardProgress(observedPlayer.card, gameState.mode, called, gameState.winningPattern || 'full', observedPlayer.markedNumbers || []) : null;

  const currentObservedIndex = playingPlayers.findIndex(p => p.id === observedPlayer?.id);
  const handlePrevObserved = () => {
    if (playingPlayers.length <= 1) return;
    const newIdx = (currentObservedIndex - 1 + playingPlayers.length) % playingPlayers.length;
    setSelectedObservedPlayerId(playingPlayers[newIdx].id);
  };
  const handleNextObserved = () => {
    if (playingPlayers.length <= 1) return;
    const newIdx = (currentObservedIndex + 1) % playingPlayers.length;
    setSelectedObservedPlayerId(playingPlayers[newIdx].id);
  };

  return (
    <div 
      className="dealer-page-wrapper"
      style={{
        backgroundImage: `radial-gradient(ellipse at center, rgba(30, 12, 6, 0.4) 0%, rgba(10, 4, 2, 0.82) 100%), url(${bgTable})`
      }}
    >
      <div className="app-container" style={{ position: 'relative', maxWidth: '1440px', width: '100%' }}>
      
      {/* Comentarios y Reacciones en vivo estilo Streamer */}
      <LiveCommentsOverlay gameId={gameId} />

      {/* HEADER DEL JUGADOR CON MARCADOR DE TORNEO Y ACCIONES ORGANIZADAS */}
      <div className="player-header-card animate-pop">
        
        {/* ÁREA DE PERFIL: INICIO, AVATAR, NOMBRE Y SALA */}
        <div className="player-header-profile">
          <button
            onClick={handleLeaveRoom}
            className="vintage-brass-plaque compact-plaque"
            style={{
              margin: 0,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.3rem',
              padding: '0.4rem 0.55rem',
              fontSize: '0.82rem',
              flexShrink: 0
            }}
            title="Salir de la sala y volver al inicio"
          >
            <Home size={15} />
            <span className="mobile-hidden">Inicio</span>
          </button>

          <div className="player-header-avatar">
            {playerData?.isCustomAvatar ? (
              <img src={playerData.avatar} alt="Perfil" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              playerData?.avatar || avatar
            )}
          </div>

          <div style={{ minWidth: 0, flex: '1 1 0%' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
              <h2 style={{ 
                fontFamily: 'var(--font-serif)', 
                fontSize: 'clamp(1rem, 3.2vw, 1.35rem)', 
                margin: 0, 
                fontWeight: '900',
                color: 'var(--text-vintage-dark)',
                lineHeight: 1.15,
                overflowWrap: 'anywhere'
              }}>
                {name}
              </h2>
              <span className="vintage-brass-plaque compact-plaque" style={{ 
                lineHeight: 1.25,
                whiteSpace: 'nowrap'
              }}>
                Sala {gameId}
              </span>
            </div>
          </div>
        </div>

        {/* ESTADO DE RONDA Y CONECTADOS (Ancho completo en móvil, debajo de perfil en PC) */}
        <div className="player-header-status">
          <span style={{ 
            color: gameState.status === 'playing' ? '#15803D' : gameState.status === 'waiting' ? 'var(--burgundy-primary)' : 'var(--gold-dark)',
            fontWeight: '700',
            fontFamily: 'var(--font-serif)'
          }}>
            Ronda {currentRound} • {gameState.status === 'playing' ? 'En Curso' : gameState.status === 'waiting' ? 'Esperando sorteo' : 'Finalizada'}
          </span>
          <span style={{ 
            color: '#15803D',
            fontWeight: '700',
            fontFamily: 'var(--font-serif)'
          }}>
            • 👥 {allPlayers.filter(p => p.isOnline !== false && (!p.lastSeen || Date.now() - p.lastSeen <= 40000)).length} conectados
          </span>
        </div>

        {/* ÁREA DE TROFEO / META DEL TORNEO O MODO OBSERVADOR */}
        <div className="player-header-trophy">
          {isSpectator ? (
            <div style={{ textAlign: 'right' }}>
              <span className="vintage-brass-plaque compact-plaque" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.28rem', fontSize: '0.75rem', margin: 0 }}>
                <Eye size={13} /> Observador
              </span>
              <div style={{ fontSize: '0.68rem', color: '#15803D', fontWeight: 'bold', marginTop: '2px' }}>
                ● En Vivo
              </div>
            </div>
          ) : (
            <div style={{ 
              textAlign: 'right',
              background: 'radial-gradient(ellipse at center, rgba(255,255,255,0.85) 0%, rgba(245, 230, 195, 0.65) 100%)',
              border: '1.5px solid var(--gold-brass)',
              borderRadius: '10px',
              padding: '0.3rem 0.6rem',
              boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', justifyContent: 'flex-end' }}>
                <Trophy size={16} color="#C59B27" />
                <span style={{ fontFamily: 'var(--font-serif)', fontWeight: '900', fontSize: '1.15rem', color: 'var(--burgundy-primary)', lineHeight: 1 }}>
                  {playerData?.wins || 0} / {targetWins}
                </span>
              </div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-vintage-muted)', fontStyle: 'italic', marginTop: '1px', whiteSpace: 'nowrap' }}>
                Meta del Torneo
              </div>
            </div>
          )}
        </div>

        {/* ÁREA DE ACCIONES: RULETA/JAULA VISIBLE Y CARRERA AL BINGO */}
        <div className="player-header-actions">
          {/* Botón para alternar si se proyecta la Ruleta o Jaula */}
          <button
            type="button"
            onClick={toggleShowDrawAnimation}
            className="vintage-brass-plaque animate-pop"
            style={{
              cursor: 'pointer',
              padding: '0.45rem 0.65rem',
              fontSize: '0.82rem',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.4rem',
              backgroundColor: showDrawAnimation ? '#FAF4E5' : '#EFE1C6',
              color: '#3A1015',
              border: showDrawAnimation ? '1.5px solid var(--gold-primary)' : '1.5px dashed #8C6B23',
              width: '100%',
              margin: 0,
              boxSizing: 'border-box'
            }}
            title={showDrawAnimation ? `Animación activa: Se proyecta la ${gameState.drawMachine === 'cage' ? 'Jaula' : 'Ruleta'} al salir cada balota. Clic para ocultar.` : `Animación desactivada: Solo verás tu cartón directamente sin interrupciones. Clic para activar.`}
          >
            {showDrawAnimation ? <Eye size={15} color="#15803D" /> : <EyeOff size={15} color="#8D6E63" />}
            <span style={{ whiteSpace: 'nowrap' }}>
              {gameState.drawMachine === 'cage' ? 'Jaula' : 'Ruleta'}: <strong>{showDrawAnimation ? 'Visible' : 'Oculta'}</strong>
            </span>
          </button>

          {/* Botón para abrir la Carrera hacia el Bingo (Consultar rivales y cerrar) */}
          {playingPlayers.length > 0 && (
            <button
              type="button"
              onClick={() => setShowRaceModal(true)}
              className="vintage-brass-plaque animate-pop"
              style={{
                cursor: 'pointer',
                padding: '0.45rem 0.65rem',
                fontSize: '0.82rem',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.4rem',
                backgroundColor: '#FAF4E5',
                color: '#3A1015',
                width: '100%',
                margin: 0,
                boxSizing: 'border-box'
              }}
              title="Consultar cómo van tus rivales hacia el Bingo"
            >
              <Flame size={15} color="#E65100" />
              <span style={{ whiteSpace: 'nowrap' }}>
                Carrera al Bingo
              </span>
            </button>
          )}

          {/* Botón opcional para consultar el Tablero Maestro */}
          <button
            type="button"
            onClick={() => {
              playSound('pop');
              setShowMasterBoardModal(true);
            }}
            className="vintage-brass-plaque animate-pop"
            style={{
              cursor: 'pointer',
              padding: '0.45rem 0.65rem',
              fontSize: '0.82rem',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.4rem',
              backgroundColor: '#FAF4E5',
              color: '#3A1015',
              width: '100%',
              margin: 0,
              boxSizing: 'border-box'
            }}
            title="Consultar el Tablero Maestro con todas las balotas extraídas"
          >
            <LayoutGrid size={15} color="#8C222C" />
            <span style={{ whiteSpace: 'nowrap' }}>
              Tablero Maestro
            </span>
          </button>
        </div>

      </div>

      {/* =========================================================
         LAYOUT DE JUEGO RESPONSIVO: COMPUTADOR (2 COLUMNAS) / MÓVIL (1 COLUMNA)
         ========================================================= */}
      <div className="player-game-grid">
        
        {/* COLUMNA IZQUIERDA: TAPETE DE JUEGO (CARTÓN Y ACCIONES) */}
        <div className="player-card-col">

          {/* Aviso destacado arriba en móvil y PC cuando hay ganador en la ronda */}
          {gameState.status === 'finished' && winnerPlayers.length > 0 && (
            <div
              className="animate-pop"
              style={{
                width: '100%',
                maxWidth: '520px',
                margin: '0 auto 0.85rem auto',
                padding: '0.75rem 1rem',
                borderRadius: '12px',
                background: 'linear-gradient(180deg, #FAF4E5 0%, #EFE1C6 100%)',
                border: '2.5px solid var(--gold-primary)',
                boxShadow: '0 6px 18px rgba(0, 0, 0, 0.45)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.65rem',
                flexWrap: 'wrap'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
                <span style={{ fontSize: '1.45rem' }}>{gameState.isTournamentOver ? '👑' : '🏆'}</span>
                <div style={{ minWidth: 0 }}>
                  <div style={{
                    fontFamily: 'var(--font-serif)',
                    fontWeight: '900',
                    fontSize: '0.92rem',
                    color: 'var(--burgundy-primary)',
                    lineHeight: 1.2
                  }}>
                    {gameState.isTournamentOver
                      ? `¡Campeón: ${gameState.tournamentWinner || winnerPlayers.map(w => w.name).join(', ')}!`
                      : `¡Ganador Ronda ${currentRound}: ${winnerPlayers.map(w => w.name).join(', ')}!`}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-vintage-muted)' }}>
                    Revisa las balotas ganadoras de la ronda
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="btn-vintage-burgundy"
                onClick={() => {
                  playSound('pop');
                  setShowWinnerModal(true);
                }}
                style={{
                  width: 'auto',
                  padding: '0.45rem 0.9rem',
                  fontSize: '0.82rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  whiteSpace: 'nowrap'
                }}
              >
                <Eye size={14} /> Ver Tarjetón Ganador
              </button>
            </div>
          )}
          
          {/* Notificación de Turno de Ruleta Concedido al Jugador */}
          {isMyTurnToSpin && (
            <div 
              className="animate-pop"
              style={{
                maxWidth: '520px',
                margin: '0 auto 1.25rem auto',
                padding: '1.1rem 1.4rem',
                borderRadius: '14px',
                background: 'linear-gradient(180deg, #7E252D 0%, #4D1318 100%)',
                border: '2.5px solid var(--gold-primary)',
                boxShadow: '0 10px 25px rgba(0,0,0,0.55)',
                color: 'var(--text-gold-emboss)',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '0.75rem'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ fontSize: '1.6rem' }}>🎲</span>
                <div>
                  <h3 style={{ margin: 0, fontFamily: 'var(--font-serif)', fontSize: '1.25rem', color: '#FFF' }}>
                    {gameState.drawMachine === 'cage' 
                      ? '¡El Anfitrión te ha concedido el tiro de la Jaula!' 
                      : '¡El Anfitrión te ha concedido el tiro de la Biela!'}
                  </h3>
                  <p style={{ margin: 0, fontSize: '0.92rem', color: 'var(--gold-highlight)', fontWeight: 'bold' }}>
                    Tienes {gameState.assignedSpinner.remainingSpins} {gameState.assignedSpinner.remainingSpins === 1 ? 'tiro disponible' : 'tiros disponibles'}
                  </p>
                </div>
                <span style={{ fontSize: '1.6rem' }}>{gameState.drawMachine === 'cage' ? '🎰' : '🎲'}</span>
              </div>

              <button
                type="button"
                onClick={handlePlayerSpinRoulette}
                disabled={gameState.activeSpin !== null}
                className="btn-vintage-burgundy animate-pop"
                style={{
                  fontSize: '1.15rem',
                  padding: '0.75rem 2rem',
                  background: 'linear-gradient(180deg, #D4AF37 0%, #AA822A 100%)',
                  color: '#2A1108',
                  fontWeight: '900',
                  border: '2px solid #FFF',
                  boxShadow: '0 4px 15px rgba(212, 175, 55, 0.6)',
                  cursor: gameState.activeSpin !== null ? 'not-allowed' : 'pointer'
                }}
              >
                <span style={{ fontSize: '1.3rem' }}>{gameState.drawMachine === 'cage' ? '🎰' : '🎡'}</span>
                <span>
                  {gameState.activeSpin !== null 
                    ? (gameState.drawMachine === 'cage' ? 'Girando la Jaula...' : 'Girando la Biela...') 
                    : (gameState.drawMachine === 'cage' ? '¡Girar la Jaula Ahora!' : '¡Girar la Ruleta Ahora!')}
                </span>
              </button>
            </div>
          )}

          {/* CARTÓN DE BINGO O LOBBY DE OBSERVADOR */}
          <div style={{ margin: '0 auto', width: '100%' }}>
            {isSpectator ? (
              playingPlayers.length === 0 ? (
                <div className="vintage-parchment-card text-center animate-pop" style={{
                  padding: '2rem 1.5rem',
                  margin: '0.5rem auto',
                  maxWidth: '520px',
                  border: '2px dashed var(--gold-brass)',
                  background: 'linear-gradient(180deg, #FAF4E5 0%, #E8D5B7 100%)'
                }}>
                  <div style={{
                    width: '60px',
                    height: '60px',
                    borderRadius: '50%',
                    margin: '0 auto 0.75rem',
                    background: '#FEF3C7',
                    color: '#92400E',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}>
                    <Eye size={30} />
                  </div>
                  <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.4rem', fontWeight: '800', color: 'var(--text-vintage-dark)', margin: '0 0 0.4rem' }}>
                    Modo Observador en Vivo
                  </h3>
                  <p style={{ fontSize: '0.92rem', color: '#4A2810', maxWidth: '400px', margin: '0 auto 1.25rem', lineHeight: 1.4 }}>
                    Esperando que los jugadores conecten sus cartones a la mesa para comenzar a inspeccionar la partida.
                  </p>
                  {gameState.paymentMode && (
                    <button 
                      className="btn-vintage-burgundy"
                      onClick={upgradeToPlayer}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        padding: '0.85rem 1.6rem',
                        fontSize: '1.05rem',
                        boxShadow: '0 4px 12px rgba(0,0,0,0.25)'
                      }}
                    >
                      <Trophy size={18} /> Inscribirme para Jugar ({gameState.cardPrice})
                    </button>
                  )}
                </div>
              ) : (
                <div style={{ width: '100%', maxWidth: '540px', margin: '0 auto' }}>
                  
                  {/* Barra de Selección de Cartones de Jugadores */}
                  <div style={{ marginBottom: '0.75rem' }}>
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: '0.4rem',
                      padding: '0 0.25rem'
                    }}>
                      <span style={{ fontFamily: 'var(--font-serif)', fontWeight: '800', fontSize: '0.85rem', color: 'var(--text-vintage-muted)' }}>
                        👁️ SELECCIONA EL CARTÓN A INSPECCIONAR:
                      </span>
                      <span style={{ fontSize: '0.75rem', color: 'var(--burgundy-primary)', fontWeight: 'bold' }}>
                        {playingPlayers.length} Jugadores
                      </span>
                    </div>

                    {/* Chips de Jugadores */}
                    <div style={{
                      display: 'flex',
                      gap: '0.5rem',
                      overflowX: 'auto',
                      padding: '0.35rem 0.2rem',
                      scrollbarWidth: 'thin'
                    }}>
                      {playingPlayers.map(p => {
                        const isSelected = p.id === observedPlayer?.id;
                        const pProg = calculateCardProgress(p.card, gameState.mode, called, gameState.winningPattern || 'full', p.markedNumbers || []);

                        return (
                          <button
                            key={p.id}
                            onClick={() => setSelectedObservedPlayerId(p.id)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.45rem',
                              padding: '0.4rem 0.8rem',
                              borderRadius: '999px',
                              background: isSelected 
                                ? 'linear-gradient(180deg, #7E252D 0%, #3F1015 100%)' 
                                : 'linear-gradient(180deg, #FFFDF9 0%, #FAF4E5 100%)',
                              color: isSelected ? '#FAF4E5' : 'var(--text-vintage-dark)',
                              border: isSelected ? '2px solid var(--gold-primary)' : '1.5px solid var(--gold-brass)',
                              cursor: 'pointer',
                              boxShadow: isSelected ? '0 4px 10px rgba(0,0,0,0.3)' : '0 2px 4px rgba(0,0,0,0.08)',
                              flexShrink: 0,
                              transition: 'all 0.15s'
                            }}
                          >
                            <div style={{
                              width: '24px',
                              height: '24px',
                              borderRadius: '50%',
                              overflow: 'hidden',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: '0.85rem'
                            }}>
                              {p.isCustomAvatar ? (
                                <img src={p.avatar} alt={p.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                              ) : (
                                p.avatar || '👤'
                              )}
                            </div>

                            <span style={{ fontFamily: 'var(--font-serif)', fontWeight: 'bold', fontSize: '0.85rem' }}>
                              {p.name}
                            </span>

                            <span style={{
                              backgroundColor: isSelected ? 'rgba(255,255,255,0.25)' : '#E6D2AE',
                              color: isSelected ? '#FFF' : '#3A1015',
                              fontSize: '0.7rem',
                              padding: '1px 5px',
                              borderRadius: '999px',
                              fontWeight: '900'
                            }}>
                              {pProg.percentage}%
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Cabecera del Cartón Seleccionado con Navegación Anterior / Siguiente */}
                  {observedPlayer && (
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      background: 'linear-gradient(180deg, #FAF4E5 0%, #E6D2AE 100%)',
                      borderRadius: '10px',
                      border: '2px solid var(--gold-brass)',
                      padding: '0.55rem 0.85rem',
                      marginBottom: '0.75rem',
                      boxShadow: '0 2px 6px rgba(0,0,0,0.1)'
                    }}>
                      <button
                        className="btn btn-secondary"
                        onClick={handlePrevObserved}
                        disabled={playingPlayers.length <= 1}
                        style={{ padding: '0.35rem 0.65rem', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '0.2rem' }}
                        title="Ver cartón anterior"
                      >
                        <ChevronLeft size={16} /> Ant.
                      </button>

                      <div style={{ textAlign: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}>
                          <Eye size={16} color="#7E252D" />
                          <span style={{ fontFamily: 'var(--font-serif)', fontWeight: '900', fontSize: '1rem', color: '#3A1015' }}>
                            Cartón de {observedPlayer.name}
                          </span>
                          {observedProgress?.missing === 1 ? (
                            <span style={{ backgroundColor: '#B71C1C', color: '#FFF', fontSize: '0.7rem', padding: '1px 6px', borderRadius: '999px', fontWeight: 'bold', animation: 'pulse 1s infinite' }}>
                              🔥 ¡A 1 BOLA!
                            </span>
                          ) : observedProgress?.missing === 2 ? (
                            <span style={{ backgroundColor: '#FEF3C7', color: '#92400E', fontSize: '0.7rem', padding: '1px 6px', borderRadius: '999px', fontWeight: 'bold', border: '1px solid #F59E0B' }}>
                              🤞 ¡A 2 BOLAS!
                            </span>
                          ) : (
                            <span style={{ backgroundColor: '#7E252D', color: '#FFF', fontSize: '0.7rem', padding: '1px 6px', borderRadius: '999px', fontWeight: 'bold' }}>
                              {observedProgress?.percentage}%
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-vintage-muted)', fontStyle: 'italic', marginTop: '1px' }}>
                          {observedProgress?.matched} de {observedProgress?.total} bolas acertadas en vivo (Faltan {observedProgress?.missing})
                        </div>
                      </div>

                      <button
                        className="btn btn-secondary"
                        onClick={handleNextObserved}
                        disabled={playingPlayers.length <= 1}
                        style={{ padding: '0.35rem 0.65rem', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '0.2rem' }}
                        title="Ver cartón siguiente"
                      >
                        Sig. <ChevronRight size={16} />
                      </button>
                    </div>
                  )}

                  {/* Render del Cartón del Jugador Observado en Modo Solo Lectura (Estampado en Vivo) */}
                  {observedPlayer && (
                    <div style={{ position: 'relative', width: '100%', maxWidth: '520px', margin: '0 auto' }}>
                      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '0.75rem' }}>
                        <PatternBadge 
                          patternId={gameState.winningPattern || 'full'} 
                          mode={gameState.mode} 
                          compact={false} 
                        />
                      </div>
                      {gameState.mode === 75 
                        ? <BingoCard75 card={observedPlayer.card} markedNumbers={new Set(observedPlayer.markedNumbers || [])} toggleMark={() => {}} calledNumbers={called} winningPattern={gameState.winningPattern || 'full'} showPatternGuide={gameState.status === 'waiting' || (gameState.winningPattern && gameState.winningPattern !== 'full')} paymentMode={gameState.paymentMode} />
                        : <BingoCard90 grid={observedPlayer.card} markedNumbers={new Set(observedPlayer.markedNumbers || [])} toggleMark={() => {}} calledNumbers={called} />}

                      {/* Overlay de Proyección de la Ruleta y Zoom de la Biela sobre el Cartón */}
                      {showRouletteProjection && gameState.status !== 'finished' && (
                        <div 
                          className="animate-pop"
                          style={{
                            position: 'absolute',
                            top: 0,
                            left: 0,
                            right: 0,
                            bottom: 0,
                            zIndex: 100,
                            backgroundColor: 'rgba(20, 10, 5, 0.92)',
                            backdropFilter: 'blur(8px)',
                            borderRadius: '16px',
                            border: '3.5px solid var(--gold-primary)',
                            boxShadow: '0 20px 50px rgba(0, 0, 0, 0.9), inset 0 0 25px rgba(197, 155, 39, 0.35)',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: '0.75rem',
                            animation: 'fadeIn 0.25s ease'
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => setShowRouletteProjection(false)}
                            style={{
                              position: 'absolute',
                              top: '10px',
                              right: '10px',
                              background: 'rgba(0,0,0,0.6)',
                              border: '1.5px solid var(--gold-brass)',
                              borderRadius: '50%',
                              width: '30px',
                              height: '30px',
                              color: '#FFF',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              cursor: 'pointer',
                              zIndex: 110,
                              fontWeight: 'bold'
                            }}
                            title="Cerrar proyección y volver al cartón"
                          >
                            ✕
                          </button>

                          <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.45rem',
                            marginBottom: '0.35rem',
                            color: 'var(--text-gold-emboss)',
                            fontFamily: 'var(--font-serif)',
                            fontSize: '0.92rem',
                            fontWeight: '900',
                            letterSpacing: '1px'
                          }}>
                            <span>⚜️</span>
                            <span>EXTRAYENDO NÚMERO EN VIVO</span>
                            <span>⚜️</span>
                          </div>

                          {gameState.drawMachine === 'cage' ? (
                            <VintageCage
                              currentNumber={currentNumber}
                              currentLetter={currentLetter}
                              activeSpin={gameState.activeSpin || null}
                              remainingCount={maxNumber - called.length}
                              gameMode={gameState.mode}
                              spinDuration={gameState.spinDuration || 3}
                              lastSpinAt={gameState.lastSpinAt || null}
                              readOnly={true}
                              onSpinComplete={handleRouletteComplete}
                            />
                          ) : (
                            <VintageRoulette
                              currentNumber={currentNumber}
                              currentLetter={currentLetter}
                              activeSpin={gameState.activeSpin || null}
                              remainingCount={maxNumber - called.length}
                              gameMode={gameState.mode}
                              spinDuration={gameState.spinDuration || 3}
                              lastSpinAt={gameState.lastSpinAt || null}
                              readOnly={true}
                              onSpinComplete={handleRouletteComplete}
                            />
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Botón de Inscripción si decide jugar */}
                  {gameState.paymentMode && (
                    <div style={{ textAlign: 'center', marginTop: '1rem' }}>
                      <button 
                        className="btn-vintage-burgundy"
                        onClick={upgradeToPlayer}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.5rem',
                          padding: '0.75rem 1.6rem',
                          fontSize: '1rem',
                          boxShadow: '0 4px 12px rgba(0,0,0,0.25)'
                        }}
                      >
                        <Trophy size={18} /> Inscribirme para Jugar ({gameState.cardPrice})
                      </button>
                    </div>
                  )}
                </div>
              )
            ) : (
              playerData?.card && (
                <div style={{ position: 'relative', width: '100%', maxWidth: '520px', margin: '0 auto' }}>
                  <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.6rem', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
                    <PatternBadge 
                      patternId={gameState.winningPattern || 'full'} 
                      mode={gameState.mode} 
                      compact={false} 
                    />
                    {gameState.activeSpin && gameState.activeSpin.number && !showRouletteProjection && (
                      <button
                        type="button"
                        onClick={() => setShowRouletteProjection(true)}
                        className="animate-pop"
                        style={{
                          padding: '0.35rem 0.8rem',
                          borderRadius: '999px',
                          background: 'radial-gradient(ellipse at center, #D4AF37 0%, #AA820A 100%)',
                          color: '#3A1015',
                          border: '1.5px solid var(--gold-primary)',
                          fontWeight: 'bold',
                          fontSize: '0.8rem',
                          fontFamily: 'var(--font-serif)',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.4rem',
                          boxShadow: '0 2px 8px rgba(0,0,0,0.3)'
                        }}
                        title={`Ver la animación de la ${gameState.drawMachine === 'cage' ? 'Jaula' : 'Ruleta'} en vivo`}
                      >
                        <span>{gameState.drawMachine === 'cage' ? '🎰' : '🎡'}</span>
                        <span>Ver Sorteo en Vivo</span>
                        <Eye size={14} />
                      </button>
                    )}
                  </div>
                  {gameState.mode === 75 
                    ? <BingoCard75 card={playerData.card} markedNumbers={markedNumbers} toggleMark={toggleMark} calledNumbers={called} winningPattern={gameState.winningPattern || 'full'} showPatternGuide={gameState.status === 'waiting' || (gameState.winningPattern && gameState.winningPattern !== 'full')} paymentMode={gameState.paymentMode} />
                    : <BingoCard90 grid={playerData.card} markedNumbers={markedNumbers} toggleMark={toggleMark} calledNumbers={called} />}

                  {/* Overlay de Proyección de la Ruleta y Zoom de la Biela sobre el Cartón */}
                  {showRouletteProjection && gameState.status !== 'finished' && (
                    <div 
                      className="animate-pop"
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        zIndex: 100,
                        backgroundColor: 'rgba(20, 10, 5, 0.92)',
                        backdropFilter: 'blur(8px)',
                        borderRadius: '16px',
                        border: '3.5px solid var(--gold-primary)',
                        boxShadow: '0 20px 50px rgba(0, 0, 0, 0.9), inset 0 0 25px rgba(197, 155, 39, 0.35)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '0.75rem',
                        animation: 'fadeIn 0.25s ease'
                      }}
                    >
                      {/* Botón para desactivar que se vuelva a proyectar automáticamente */}
                      <button
                        type="button"
                        onClick={toggleShowDrawAnimation}
                        style={{
                          position: 'absolute',
                          top: '10px',
                          left: '10px',
                          background: 'rgba(0,0,0,0.65)',
                          border: '1.5px solid var(--gold-brass)',
                          borderRadius: '20px',
                          padding: '4px 10px',
                          color: '#FFF',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '5px',
                          cursor: 'pointer',
                          zIndex: 110,
                          fontSize: '0.75rem',
                          fontFamily: 'var(--font-serif)',
                          fontWeight: 'bold'
                        }}
                        title="Desactivar proyección automática para próximas balotas"
                      >
                        <EyeOff size={13} color="#E0C097" />
                        <span>No proyectar más</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowRouletteProjection(false)}
                        style={{
                          position: 'absolute',
                          top: '10px',
                          right: '10px',
                          background: 'rgba(0,0,0,0.6)',
                          border: '1.5px solid var(--gold-brass)',
                          borderRadius: '50%',
                          width: '30px',
                          height: '30px',
                          color: '#FFF',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                          zIndex: 110,
                          fontWeight: 'bold'
                        }}
                        title="Cerrar proyección y volver al cartón"
                      >
                        ✕
                      </button>

                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.45rem',
                        marginBottom: '0.35rem',
                        color: 'var(--text-gold-emboss)',
                        fontFamily: 'var(--font-serif)',
                        fontSize: '0.92rem',
                        fontWeight: '900',
                        letterSpacing: '1px'
                      }}>
                        <span>⚜️</span>
                        <span>EXTRAYENDO NÚMERO EN VIVO</span>
                        <span>⚜️</span>
                      </div>

                      {gameState.drawMachine === 'cage' ? (
                        <VintageCage
                          currentNumber={currentNumber}
                          currentLetter={currentLetter}
                          activeSpin={gameState.activeSpin || null}
                          remainingCount={maxNumber - called.length}
                          gameMode={gameState.mode}
                          spinDuration={gameState.spinDuration || 3}
                          lastSpinAt={gameState.lastSpinAt || null}
                          readOnly={true}
                          onSpinComplete={handleRouletteComplete}
                        />
                      ) : (
                        <VintageRoulette
                          currentNumber={currentNumber}
                          currentLetter={currentLetter}
                          activeSpin={gameState.activeSpin || null}
                          remainingCount={maxNumber - called.length}
                          gameMode={gameState.mode}
                          spinDuration={gameState.spinDuration || 3}
                          lastSpinAt={gameState.lastSpinAt || null}
                          readOnly={true}
                          onSpinComplete={handleRouletteComplete}
                        />
                      )}
                    </div>
                  )}
                </div>
              )
            )}
          </div>

          {/* REACCIONES Y BOTONES DE ACCIÓN */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem', marginTop: '1rem', width: '100%' }}>
            
            {/* Fila de Reacciones y Botón de Mensajes / Chat al lado */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', justifyContent: 'center', flexWrap: 'wrap' }}>
              {/* Barra de Reacciones para el Live Streaming */}
              <div style={{ 
                display: 'flex', 
                gap: 'clamp(0.4rem, 1.8vw, 0.85rem)', 
                padding: '0.35rem clamp(0.6rem, 2vw, 1.25rem)', 
                borderRadius: '999px',
                background: 'linear-gradient(180deg, #F4E7CB 0%, #E6D2AE 100%)',
                border: '2px solid var(--gold-brass)',
                boxShadow: '0 4px 10px rgba(0,0,0,0.3)',
                alignItems: 'center'
              }}>
                {['👏', '😂', '😲', '🎉', '❤️', '🍀'].map(emoji => (
                  <button 
                    key={emoji}
                    onClick={() => sendReaction(emoji)}
                    style={{
                      background: 'none', 
                      border: 'none', 
                      fontSize: 'clamp(1.25rem, 4.2vw, 1.6rem)', 
                      cursor: 'pointer',
                      transition: 'transform 0.15s',
                      lineHeight: 1,
                      padding: 0
                    }}
                    onMouseOver={e => e.currentTarget.style.transform = 'scale(1.3)'}
                    onMouseOut={e => e.currentTarget.style.transform = 'scale(1)'}
                    title={`Enviar ${emoji} al streaming`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>

              {/* Botón de Chat de la Mesa al lado de la barra de emojis */}
              <button
                type="button"
                onClick={() => setIsChatOpen(prev => !prev)}
                style={{
                  width: '46px',
                  height: '46px',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: isChatOpen 
                    ? 'radial-gradient(circle at 35% 30%, #D4AF37 0%, #AA820A 100%)' 
                    : 'radial-gradient(circle at 35% 30%, #8b2834 0%, var(--burgundy-primary) 65%, var(--burgundy-dark) 100%)',
                  border: '2.5px solid var(--gold-primary)',
                  color: isChatOpen ? '#3A1015' : 'var(--text-gold-emboss)',
                  boxShadow: '0 4px 12px rgba(0, 0, 0, 0.4), inset 0 1px 2px rgba(255,255,255,0.4)',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  flexShrink: 0
                }}
                onMouseOver={e => (e.currentTarget.style.transform = 'scale(1.1)')}
                onMouseOut={e => (e.currentTarget.style.transform = 'scale(1)')}
                title={isChatOpen ? "Cerrar Chat de la Mesa" : "Abrir Chat de la Mesa y Mensajes"}
                aria-label="Abrir Mensajes"
              >
                <MessageCircle size={22} />
              </button>
            </div>

            {/* Botones de acción del jugador */}
            {!isSpectator && (
              <div className="flex justify-center gap-3" style={{ width: '100%', flexWrap: 'wrap' }}>
                {gameState.status === 'waiting' && (
                  <button 
                    className="btn btn-secondary" 
                    onClick={changeCard} 
                    style={{ padding: '0.85rem 1.75rem', fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                  >
                    <RefreshCw size={18} /> Cambiar Cartón
                  </button>
                )}

                <button 
                  className="btn-vintage-burgundy" 
                  onClick={claimBingo}
                  disabled={gameState.status !== 'playing' || playerData?.bingoClaimed}
                  style={{ 
                    flex: 1,
                    minWidth: '220px',
                    maxWidth: '380px',
                    padding: '0.95rem 2rem',
                    fontSize: '1.35rem',
                    boxShadow: '0 6px 18px rgba(0,0,0,0.4)'
                  }}
                >
                  <Trophy size={24} /> 
                  {playerData?.bingoClaimed && !playerData?.isValidated ? 'Verificando...' : '¡BINGO!'}
                </button>
              </div>
            )}
          </div>

        </div>

        {/* COLUMNA DERECHA: ESTADO DE LA MESA, SORTEO Y CARRERA AL BINGO EN VIVO */}
        <div className="player-side-col">
          
          {/* Módulo 1: Tablero de la Última Balota Extraída y Proyección */}
          {gameState.status === 'playing' && (
            <div className="card text-center animate-pop" style={{
              padding: '1.25rem 1rem',
              border: '3px solid var(--burgundy-primary)',
              background: 'radial-gradient(ellipse at center, #FFFDF9 0%, #F5E8CE 100%)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.45rem', marginBottom: '0.75rem' }}>
                <span style={{ fontSize: '1.1rem' }}>⚜️</span>
                <h3 style={{
                  fontFamily: 'var(--font-serif)',
                  textTransform: 'uppercase',
                  letterSpacing: '2px',
                  fontSize: '0.92rem',
                  color: 'var(--text-vintage-dark)',
                  fontWeight: '900',
                  margin: 0
                }}>
                  Última Balota Extraída
                </h3>
                <span style={{ fontSize: '1.1rem' }}>⚜️</span>
              </div>
              
              {currentNumber ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem', margin: '0.5rem 0' }}>
                  <div style={{
                    width: '96px',
                    height: '96px',
                    borderRadius: '50%',
                    background: 'radial-gradient(circle at 35% 30%, #FFFFFF 0%, #F5E2B8 50%, #C99B27 100%)',
                    border: '3.5px solid var(--gold-primary)',
                    boxShadow: '0 8px 20px rgba(0,0,0,0.35), inset 0 2px 6px rgba(255,255,255,0.8)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    animation: 'bounceIn 0.35s ease'
                  }}>
                    {currentLetter && (
                      <span style={{
                        fontSize: '0.85rem',
                        fontWeight: '900',
                        color: 'var(--burgundy-primary)',
                        fontFamily: 'var(--font-serif)',
                        letterSpacing: '1px',
                        lineHeight: 1
                      }}>
                        {currentLetter}
                      </span>
                    )}
                    <span style={{
                      fontSize: currentLetter ? '2rem' : '2.3rem',
                      fontWeight: '900',
                      color: '#1F1610',
                      fontFamily: 'var(--font-serif)',
                      lineHeight: 1
                    }}>
                      {currentNumber}
                    </span>
                  </div>

                  <div style={{
                    fontSize: '0.82rem',
                    fontFamily: 'var(--font-serif)',
                    color: 'var(--text-vintage-muted)',
                    fontWeight: 'bold'
                  }}>
                    Quedan {maxNumber - called.length} balotas en el bolillero
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowRouletteProjection(true)}
                    className="vintage-brass-plaque"
                    style={{
                      marginTop: '0.4rem',
                      padding: '0.35rem 0.85rem',
                      fontSize: '0.78rem',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem'
                    }}
                    title="Ver la animación proyectada sobre el cartón"
                  >
                    <span>{gameState.drawMachine === 'cage' ? '🎰' : '🎡'}</span>
                    <span>{gameState.drawMachine === 'cage' ? 'Proyectar Jaula en Cartón' : 'Proyectar Ruleta en Cartón'}</span>
                  </button>
                </div>
              ) : (
                <div style={{
                  padding: '1.25rem 0.5rem',
                  fontFamily: 'var(--font-serif)',
                  fontSize: '0.92rem',
                  color: 'var(--text-vintage-muted)',
                  fontStyle: 'italic'
                }}>
                  {gameState.drawMachine === 'cage' 
                    ? 'Esperando el primer giro de la jaula...' 
                    : 'Esperando el primer giro de la biela...'}
                </div>
              )}

              {/* Historial de bolas previas como fichas de madera */}
              {called.length > 1 && (
                <div style={{ marginTop: '1rem', borderTop: '1px solid rgba(139, 107, 61, 0.25)', paddingTop: '0.75rem' }}>
                  <div style={{ fontSize: '0.75rem', fontFamily: 'var(--font-serif)', color: 'var(--text-vintage-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '0.45rem', fontWeight: 'bold' }}>
                    Balotas Anteriores
                  </div>
                  <div className="flex justify-center gap-2" style={{ flexWrap: 'wrap' }}>
                    {called.slice(-7, -1).reverse().map((num, i) => (
                      <div key={`${num}-${i}`} className="animate-pop" style={{
                        padding: '0.35rem 0.85rem',
                        background: 'linear-gradient(180deg, #FAF4E5 0%, #E6D2AE 100%)',
                        border: '1.5px solid var(--gold-brass)',
                        borderRadius: '999px',
                        fontFamily: 'var(--font-serif)',
                        fontWeight: '800',
                        color: 'var(--text-vintage-dark)',
                        boxShadow: '0 2px 5px rgba(0,0,0,0.25)',
                        fontSize: '0.9rem'
                      }}>
                        {num}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {gameState.status === 'waiting' && (
            <div className="card text-center animate-pop" style={{
              padding: '1.75rem 1.5rem',
              border: '3px solid var(--gold-brass)',
              background: 'radial-gradient(ellipse at center, var(--parchment-light) 0%, var(--parchment-base) 100%)'
            }}>
              <div style={{ fontSize: '3rem', marginBottom: '0.5rem' }}>🎟️</div>
              <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.45rem', fontWeight: '900', color: 'var(--burgundy-primary)', margin: '0 0 0.35rem' }}>
                Mesa Lista • Ronda {currentRound}
              </h3>
              <p style={{ fontSize: '0.92rem', color: '#4A2810', maxWidth: '380px', margin: '0 auto 1.25rem', lineHeight: 1.4 }}>
                El anfitrión iniciará la extracción de balotas en breve. Verifica tus números o cámbialo si prefieres otra combinación.
              </p>

              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.45rem 1rem',
                borderRadius: '999px',
                background: '#FAF4E5',
                border: '1.5px solid var(--gold-brass)',
                fontSize: '0.88rem',
                fontFamily: 'var(--font-serif)',
                fontWeight: 'bold',
                color: '#3A1015'
              }}>
                <span>👥 {playingPlayers.length} Participantes listos</span>
              </div>
            </div>
          )}

          {gameState.status === 'finished' && (
            <div className="card text-center animate-pop" style={{
              padding: '1.75rem 1.5rem',
              border: '3px solid var(--gold-primary)',
              background: 'radial-gradient(ellipse at center, #FAF4E5 0%, #EFE1C6 100%)'
            }}>
              <div style={{ fontSize: '3rem', marginBottom: '0.5rem' }}>
                {gameState.isTournamentOver ? '👑🏆' : '🏆🎉'}
              </div>
              <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.5rem', fontWeight: '900', color: 'var(--burgundy-primary)', margin: '0 0 0.4rem' }}>
                {gameState.isTournamentOver ? '¡Gran Campeón del Torneo!' : `¡Ronda ${currentRound} Finalizada!`}
              </h3>
              {gameState.winners && gameState.winners.length > 0 ? (
                <div style={{ fontSize: '1.25rem', fontWeight: 'bold', color: '#2C1A0E', margin: '0.5rem 0' }}>
                  Ganador: {gameState.winners.join(', ')}
                </div>
              ) : (
                <p style={{ fontSize: '0.9rem', color: 'var(--text-vintage-muted)' }}>Ronda concluida.</p>
              )}
              {winnerPlayers.length > 0 && (
                <button
                  type="button"
                  className="btn-vintage-burgundy"
                  onClick={() => {
                    playSound('pop');
                    setShowWinnerModal(true);
                  }}
                  style={{
                    width: 'auto',
                    margin: '0.75rem auto',
                    padding: '0.55rem 1.25rem',
                    fontSize: '0.9rem',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem'
                  }}
                >
                  <Eye size={16} /> Ver Tarjetón Ganador
                </button>
              )}
              <p style={{ fontSize: '0.85rem', color: 'var(--text-vintage-muted)', fontStyle: 'italic', margin: 0 }}>
                El anfitrión iniciará la siguiente ronda pronto...
              </p>
            </div>
          )}

          {/* Módulo 2: Carrera hacia el Bingo en Tiempo Real (Widget en vivo para escritorio) */}
          <BingoRaceHostWidget
            players={activePlayersForRace}
            calledNumbers={called}
            mode={gameState.mode}
            currentUserId={userId}
            winningPattern={gameState.winningPattern || 'full'}
          />

        </div>
      </div>

      {/* Chat Familiar en tiempo real */}
      <ChatBox
        gameId={gameId}
        defaultSide="left"
        isOpen={isChatOpen}
        onToggle={setIsChatOpen}
        hideFloatingButton={true}
        currentUser={{
          name: name,
          avatar: playerData?.avatar || avatar,
          isCustomAvatar: playerData?.isCustomAvatar,
          isHost: false
        }}
      />

      {/* Modal Desplegable de la Carrera hacia el Bingo */}
      <BingoRaceModal
        isOpen={showRaceModal}
        onClose={() => setShowRaceModal(false)}
        players={activePlayersForRace}
        calledNumbers={called}
        mode={gameState.mode}
        currentUserId={userId}
        winningPattern={gameState.winningPattern || 'full'}
      />

      {/* Modal Desplegable Opcional del Tablero Maestro para Participantes */}
      <MasterBoardModal
        isOpen={showMasterBoardModal}
        onClose={() => setShowMasterBoardModal(false)}
        calledNumbers={called}
        mode={gameState.mode}
      />

      {/* Modal Celebratorio con el Tarjetón Ganador de la Ronda / Torneo */}
      <WinnerCardModal
        isOpen={showWinnerModal && hasJoined && isApproved}
        onClose={() => setShowWinnerModal(false)}
        winners={winnerPlayers}
        calledNumbers={called}
        mode={gameState.mode}
        winningPattern={gameState.winningPattern || 'full'}
        paymentMode={gameState.paymentMode}
        currentRound={currentRound}
        isTournamentOver={!!gameState.isTournamentOver}
        tournamentWinner={gameState.tournamentWinner}
        targetWins={targetWins}
        currentUserId={userId}
      />

      {/* MODAL DE BINGO INVÁLIDO CON TEMÁTICA VINTAGE CLÁSICA */}
      <ModalPortal
        isOpen={invalidBingoModal.show}
        onClose={() => setInvalidBingoModal({ show: false, message: '', title: '' })}
        maxWidth="460px"
        zIndex={2600}
        showFiligree={true}
        showCloseButton={false}
        cardStyle={{
          padding: '2.25rem 1.75rem',
          textAlign: 'center',
          boxShadow: '0 25px 60px rgba(0, 0, 0, 0.9), inset 0 0 35px rgba(120, 80, 40, 0.25)'
        }}
      >
        {/* Sello / Escudo de Aviso Vintage */}
        <div style={{
          width: '74px',
          height: '74px',
          borderRadius: '50%',
          margin: '0 auto 1.25rem',
          background: 'radial-gradient(circle at 35% 30%, #8C222C 0%, #5C1D24 70%, #3B1015 100%)',
          border: '3px solid var(--gold-primary)',
          boxShadow: '0 8px 20px rgba(0,0,0,0.6), inset 0 2px 5px rgba(255,255,255,0.4)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: '2.4rem'
        }}>
          ⚖️
        </div>

        {/* Título de Alerta Clásica */}
        <h3 style={{
          fontFamily: 'var(--font-serif)',
          fontSize: '1.75rem',
          fontWeight: '900',
          color: 'var(--burgundy-primary)',
          margin: '0 0 0.5rem',
          letterSpacing: '1px',
          textShadow: '0 1px 2px rgba(255,255,255,0.8)'
        }}>
          {invalidBingoModal.title}
        </h3>

        <div style={{
          display: 'inline-block',
          padding: '2px 12px',
          borderRadius: '999px',
          backgroundColor: '#FDE8E8',
          color: '#9B1C1C',
          fontFamily: 'var(--font-serif)',
          fontSize: '0.8rem',
          fontWeight: 'bold',
          border: '1px solid #F8B4B4',
          margin: '0 auto 1rem'
        }}>
          Revisión del Árbitro
        </div>

        {/* Mensaje descriptivo */}
        <p style={{
          fontSize: '1rem',
          color: 'var(--text-vintage-dark)',
          lineHeight: 1.5,
          marginBottom: '1.5rem',
          padding: '0 0.5rem'
        }}>
          {invalidBingoModal.message}
        </p>

        <button
          type="button"
          className="btn-vintage-burgundy"
          onClick={() => setInvalidBingoModal({ show: false, message: '', title: '' })}
          style={{
            width: '100%',
            maxWidth: '260px',
            margin: '0 auto',
            padding: '0.75rem 1.5rem',
            fontSize: '1.05rem',
            cursor: 'pointer'
          }}
        >
          Entendido, Continuar
        </button>
      </ModalPortal>
    </div>
    </div>
  );
};

export default PlayerPanel;
