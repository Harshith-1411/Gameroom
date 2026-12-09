import { useState, useEffect, useCallback, useRef } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import socket from './socket/socket';
import './index.css';

import AppShell from './components/AppShell';
import Home from './pages/Home';
import CreateRoom from './pages/CreateRoom';
import JoinRoom from './pages/JoinRoom';
import GameRoom from './pages/GameRoom';
import { createInitialLocalDemoState, addLocalDemoBot } from './utils/demoEngine';
import {
  setDeviceRoomCode,
  getSavedPlayerName,
  cleanupExpiredStorage,
} from './utils/constants';

function ToastStack({ toasts, removeToast }) {
  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {toasts.map(t => (
        <div
          key={t.id}
          className={`toast toast-${t.type}`}
          onClick={() => removeToast(t.id)}
        >
          {t.message}
        </div>
      ))}
    </div>
  );
}

function AppRoutes({ appContext }) {
  const navigate = useNavigate();
  const location = useLocation();
  const prevInRoomRef = useRef(location.pathname.startsWith('/room/'));
  const {
    room,
    setRoom,
    myPlayerId,
    setPrivateInfo,
    isLocalDemo,
    exitLocalDemo,
    addToast,
  } = appContext;

  // Only leave room when transitioning FROM /room/... to a non-room route (Back button / brand click)
  useEffect(() => {
    const isInRoom = location.pathname.startsWith('/room/');
    const wasInRoom = prevInRoomRef.current;
    prevInRoomRef.current = isInRoom;

    if (wasInRoom && !isInRoom && room) {
      if (isLocalDemo) {
        exitLocalDemo();
      } else {
        socket.emit('leave_room', { code: room.code, playerId: myPlayerId });
        sessionStorage.removeItem('roomCode');
        setRoom(null);
        setPrivateInfo(null);
      }
    }
  }, [location.pathname, room, isLocalDemo, exitLocalDemo, myPlayerId, setRoom, setPrivateInfo]);

  // Redirect kicked player back home
  useEffect(() => {
    const onKicked = ({ message }) => {
      sessionStorage.removeItem('roomCode');
      setRoom(null);
      setPrivateInfo(null);
      addToast(message || 'You were removed from the room by the host.', 'error', 3400);
      navigate('/', { replace: true });
    };
    socket.on('kicked_from_room', onKicked);
    return () => socket.off('kicked_from_room', onKicked);
  }, [setRoom, setPrivateInfo, addToast, navigate]);

  function handleBrandClick() {
    navigate('/');
  }

  return (
    <AppShell
      isConnected={appContext.isConnected}
      isLocalDemo={appContext.isLocalDemo}
      isSingleDevice={appContext.room?.settings?.deviceMode === 'single'}
      onBrandClick={handleBrandClick}
    >
      <Routes>
        <Route path="/" element={<Home {...appContext} />} />
        <Route path="/create" element={<CreateRoom {...appContext} />} />
        <Route path="/join" element={<JoinRoom {...appContext} />} />
        <Route path="/room/:code" element={<GameRoom {...appContext} />} />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </AppShell>
  );
}

export default function App() {
  const [room, setRoom] = useState(null);
  const [myPlayerId, setMyPlayerId] = useState(() => sessionStorage.getItem('playerId') || null);
  const [myName, setMyName] = useState(() => getSavedPlayerName());
  const [privateInfo, setPrivateInfo] = useState(null);
  const [gameEvents, setGameEvents] = useState([]);
  const [toasts, setToasts] = useState([]);
  const [isConnected, setIsConnected] = useState(false);

  // Local offline demo fallback state (used only when server is offline or user picks offline demo)
  const [isLocalDemo, setIsLocalDemo] = useState(false);
  const [localDemoSecret, setLocalDemoSecret] = useState(null);

  const myPlayerIdRef = useRef(myPlayerId);
  useEffect(() => {
    myPlayerIdRef.current = myPlayerId;
  }, [myPlayerId]);

  const addToast = useCallback((message, type = 'info', duration = 2600) => {
    const id = Date.now() + Math.random();
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), duration);
  }, []);

  const removeToast = useCallback((id) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const pushEvent = useCallback((event) => {
    setGameEvents(prev => [...prev.slice(-50), event]);
  }, []);

  const startLocalDemo = useCallback(({ hostName, gameType = 'word_imposter', settings = {}, botCount = 3, preferredCode } = {}) => {
    const demo = createInitialLocalDemoState({ hostName, gameType, settings, botCount, preferredCode });
    setIsLocalDemo(true);
    setMyPlayerId(demo.myPlayerId);
    setRoom(demo.room);
    setPrivateInfo(null);
    setLocalDemoSecret(null);
    return demo.room.code;
  }, []);

  const convertToLocalDemoWithBot = useCallback((currentRoom, hostName) => {
    const base = createInitialLocalDemoState({
      hostName: hostName || 'Rahul',
      gameType: currentRoom?.settings?.gameType || 'word_imposter',
      settings: currentRoom?.settings || {},
      botCount: 0,
    });
    const roomWithBot = addLocalDemoBot({
      ...base.room,
      code: currentRoom?.code || base.room.code,
    });
    setIsLocalDemo(true);
    setMyPlayerId(base.myPlayerId);
    setRoom(roomWithBot);
    setPrivateInfo(null);
    setLocalDemoSecret(null);
  }, []);

  const exitLocalDemo = useCallback(() => {
    setIsLocalDemo(false);
    setLocalDemoSecret(null);
    setRoom(null);
    setPrivateInfo(null);
    const saved = sessionStorage.getItem('playerId') || null;
    setMyPlayerId(saved);
  }, []);

  useEffect(() => {
    cleanupExpiredStorage();
    socket.connect();

    const onConnect = () => setIsConnected(true);
    const onDisconnect = () => setIsConnected(false);
    const onError = ({ message }) => addToast(message, 'error');

    const onRoomCreated = ({ code, playerId, preferredCodeSupported }) => {
      setIsLocalDemo(false);
      setLocalDemoSecret(null);
      setMyPlayerId(playerId);
      sessionStorage.setItem('playerId', playerId);
      sessionStorage.setItem('roomCode', code);
      if (preferredCodeSupported) setDeviceRoomCode(code);
      setPrivateInfo(null);
    };

    const onRoomCodeChanged = ({ newCode }) => {
      if (!newCode) return;
      sessionStorage.setItem('roomCode', newCode);
      setRoom(prev => {
        if (!prev) return prev;
        const amHost = prev.players?.some(p => p.id === myPlayerIdRef.current && p.isHost);
        if (amHost) setDeviceRoomCode(newCode);
        return { ...prev, code: newCode };
      });
    };

    const onRoomJoined = ({ code, playerId }) => {
      setIsLocalDemo(false);
      setLocalDemoSecret(null);
      setMyPlayerId(playerId);
      sessionStorage.setItem('playerId', playerId);
      sessionStorage.setItem('roomCode', code);
      setPrivateInfo(null);
    };

    const onReconnected = ({ playerId, roomState, privateData }) => {
      setIsLocalDemo(false);
      setMyPlayerId(playerId);
      if (roomState) setRoom(roomState);
      if (privateData) setPrivateInfo(privateData);
      addToast('Reconnected to room!', 'success');
    };

    const onRoomState = (state) => {
      setRoom(state);
    };

    const onPrivateInfo = (data) => {
      setPrivateInfo(data);
    };

    const onPhaseChanged = (data) => {
      pushEvent({ type: 'phase_changed', ...data });
    };

    const onHostChanged = ({ newHostId }) => {
      if (newHostId === myPlayerIdRef.current) {
        addToast('You are now the host!', 'info');
      }
    };

    const onPlayerJoined = ({ player }) => {
      addToast(`${player.name} joined!`, 'info', 2000);
    };

    const onPlayerLeft = ({ playerId, playerName, kicked }) => {
      if (playerId !== myPlayerIdRef.current) {
        addToast(
          kicked
            ? `${playerName || 'A player'} was kicked by the host`
            : `${playerName || 'A player'} left the room`,
          'info',
          2400
        );
      }
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('error', onError);
    socket.on('room_created', onRoomCreated);
    socket.on('room_code_changed', onRoomCodeChanged);
    socket.on('room_joined', onRoomJoined);
    socket.on('reconnected', onReconnected);
    socket.on('room_state', onRoomState);
    socket.on('private_info', onPrivateInfo);
    socket.on('phase_changed', onPhaseChanged);
    socket.on('host_changed', onHostChanged);
    socket.on('player_joined', onPlayerJoined);
    socket.on('player_left', onPlayerLeft);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('error', onError);
      socket.off('room_created', onRoomCreated);
      socket.off('room_code_changed', onRoomCodeChanged);
      socket.off('room_joined', onRoomJoined);
      socket.off('reconnected', onReconnected);
      socket.off('room_state', onRoomState);
      socket.off('private_info', onPrivateInfo);
      socket.off('phase_changed', onPhaseChanged);
      socket.off('host_changed', onHostChanged);
      socket.off('player_joined', onPlayerJoined);
      socket.off('player_left', onPlayerLeft);
    };
  }, [addToast, pushEvent]);

  const appContext = {
    room,
    setRoom,
    myPlayerId,
    setMyPlayerId,
    myName,
    setMyName,
    privateInfo,
    setPrivateInfo,
    gameEvents,
    addToast,
    isConnected,
    isLocalDemo,
    localDemoSecret,
    setLocalDemoSecret,
    startLocalDemo,
    convertToLocalDemoWithBot,
    exitLocalDemo,
  };

  return (
    <BrowserRouter>
      <ToastStack toasts={toasts} removeToast={removeToast} />
      <AppRoutes appContext={appContext} />
    </BrowserRouter>
  );
}
