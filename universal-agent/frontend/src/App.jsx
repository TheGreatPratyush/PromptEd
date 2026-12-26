import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Info, LogOut, Settings, Sparkles, X } from 'lucide-react';
import AuthButton from './components/AuthButton';
import ConnectionStatus from './components/ConnectionStatus';
import ChatWindow from './components/ChatWindow';
import LearningSidebar from './components/LearningSidebar';
import SettingsModal from './components/SettingsModal';
import {
  deleteLearningSession,
  getAuthStatus,
  getLearningHistory,
  getLearningSettings,
  getLearningStrategies,
  getModels,
  initiateOpenAIAuth,
  logout,
  saveLearningSession,
  sendChatMessage,
  transformPrompt,
  updateLearningSettings,
} from './services/api';

const DEFAULT_SETTINGS = {
  learningModeDefault: true,
  defaultStrategy: 'auto',
  autoDetect: true,
  promptPreview: true,
  extensionEnabled: true,
  preserveContext: true,
};

export default function App() {
  const [connectionStatus, setConnectionStatus] = useState('Not connected');
  const [account, setAccount] = useState(null);
  const [planUsageEnabled, setPlanUsageEnabled] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [notification, setNotification] = useState(null);

  const [messages, setMessages] = useState([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [models, setModels] = useState([]);
  const [selectedModel, setSelectedModel] = useState('');
  const [modelsLoading, setModelsLoading] = useState(false);

  const [learningMode, setLearningMode] = useState(true);
  const [strategies, setStrategies] = useState([]);
  const [selectedStrategy, setSelectedStrategy] = useState('auto');
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [history, setHistory] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [activeSessionStrategy, setActiveSessionStrategy] = useState(null);
  const [adaptingPrompt, setAdaptingPrompt] = useState(false);

  const pollTimerRef = useRef(null);

  const loadModels = useCallback(async () => {
    setModelsLoading(true);
    try {
      const { ok, data } = await getModels();
      if (ok && Array.isArray(data?.models)) {
        setModels(data.models);
        if (data.models.length > 0) {
          setSelectedModel((prev) =>
            data.models.some((m) => m.slug === prev)
              ? prev
              : data.models[0].slug
          );
        }
      } else if (!ok) {
        setNotification(data?.message || 'Failed to load available models.');
      }
    } catch {
      setNotification('Unable to load available models from the server.');
    } finally {
      setModelsLoading(false);
    }
  }, []);

  const refreshStatus = useCallback(async () => {
    try {
      const { ok, data } = await getAuthStatus();
      if (ok && data?.authenticated) {
        setConnectionStatus('Connected');
        setAccount(data.account || null);
        setPlanUsageEnabled(Boolean(data.planUsageEnabled));
        if (data.planUsageEnabled) {
          loadModels();
        } else {
          setModels([]);
          setSelectedModel('');
        }
        return true;
      }
      setConnectionStatus('Not connected');
      setAccount(null);
      setPlanUsageEnabled(false);
      setModels([]);
      setSelectedModel('');
      return false;
    } catch {
      setConnectionStatus('Not connected');
      return false;
    }
  }, [loadModels]);

  useEffect(() => {
    refreshStatus();

    getLearningStrategies().then(({ ok, data }) => {
      if (ok && Array.isArray(data?.strategies)) {
        setStrategies(data.strategies);
      }
    });

    getLearningSettings().then(({ ok, data }) => {
      if (ok && data?.settings) {
        setSettings(data.settings);
        setLearningMode(Boolean(data.settings.learningModeDefault));
        setSelectedStrategy(data.settings.defaultStrategy || 'auto');
      }
    });

    getLearningHistory().then(({ ok, data }) => {
      if (ok && Array.isArray(data?.history)) {
        setHistory(data.history);
      }
    });

    const onFocus = () => {
      refreshStatus();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('focus', onFocus);
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, [refreshStatus]);

  const handleContinueWithChatGPT = async () => {
    setAuthLoading(true);
    setConnectionStatus('Connecting');
    setNotification(null);

    try {
      const { ok, data } = await initiateOpenAIAuth();
      const authorizationUrl = data?.authorizationUrl;

      if (!ok || !data?.success) {
        setConnectionStatus('Connection failed');
        setNotification(
          data?.message || 'Could not start ChatGPT authentication.'
        );
        return;
      }

      if (
        typeof authorizationUrl !== 'string' ||
        !authorizationUrl.startsWith('https://auth.openai.com/')
      ) {
        setConnectionStatus('Connection failed');
        setNotification(
          'Server did not return a valid OpenAI authorization URL.'
        );
        return;
      }

      setNotification('Redirecting to OpenAI to complete ChatGPT sign-in...');
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
      let attempts = 0;
      pollTimerRef.current = setInterval(async () => {
        attempts += 1;
        const connected = await refreshStatus();
        if (connected || attempts >= 60) {
          clearInterval(pollTimerRef.current);
          pollTimerRef.current = null;
          if (connected) {
            setNotification(null);
          }
        }
      }, 2000);

      window.location.assign(authorizationUrl);
    } catch {
      setConnectionStatus('Connection failed');
      setNotification('Unable to reach the authentication server.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
    } finally {
      setConnectionStatus('Not connected');
      setAccount(null);
      setPlanUsageEnabled(false);
      setModels([]);
      setSelectedModel('');
      setNotification(null);
    }
  };

  const executeSend = async (
    promptToSend,
    originalPrompt,
    strategyUsed
  ) => {
    const userMessage = {
      id: `${Date.now()}-user`,
      role: 'user',
      content: originalPrompt,
    };

    const historyPayload = settings.preserveContext
      ? messages.map((m) => ({ role: m.role, content: m.content }))
      : [];

    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    setChatLoading(true);

    try {
      const { ok, data } = await sendChatMessage(
        promptToSend,
        selectedModel,
        historyPayload
      );
      const replyContent =
        data?.reply || data?.message || 'Could not generate a response.';

      const assistantMsg = {
        id: `${Date.now()}-assistant`,
        role: 'assistant',
        content: replyContent,
        isError: !ok || !data?.success,
      };

      const finalMessages = [...nextMessages, assistantMsg];
      setMessages(finalMessages);

      if (ok && data?.success) {
        const savedRes = await saveLearningSession({
          id: activeSessionId || undefined,
          title: originalPrompt.slice(0, 60),
          originalPrompt,
          strategy: learningMode ? strategyUsed : 'direct',
          messages: finalMessages,
        });
        if (savedRes.ok && savedRes.data?.item) {
          setActiveSessionId(savedRes.data.item.id);
          const histRes = await getLearningHistory();
          if (histRes.ok && Array.isArray(histRes.data?.history)) {
            setHistory(histRes.data.history);
          }
        }
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-error`,
          role: 'assistant',
          content: 'Unable to reach the backend chat service.',
          isError: true,
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleSendMessage = async (text) => {
    if (!learningMode) {
      await executeSend(text, text, 'direct');
      return;
    }

    const isFollowUp = messages.length > 0 && activeSessionStrategy;
    if (isFollowUp && settings.preserveContext) {
      await executeSend(text, text, activeSessionStrategy);
      return;
    }

    setAdaptingPrompt(true);
    try {
      const { ok, data } = await transformPrompt(
        text,
        selectedStrategy,
        settings.autoDetect
      );
      if (!ok || !data?.success) {
        setNotification(data?.message || 'Could not transform prompt.');
        return;
      }

      setActiveSessionStrategy(data.strategy);
      await executeSend(
        data.transformedPrompt,
        data.originalPrompt,
        data.strategy
      );
    } catch {
      setNotification('Unable to reach the learning engine.');
    } finally {
      setAdaptingPrompt(false);
    }
  };

  const handleClearChat = () => {
    setMessages([]);
    setActiveSessionId(null);
    setActiveSessionStrategy(null);
  };

  const handleSelectSession = (session) => {
    setActiveSessionId(session.id);
    setActiveSessionStrategy(session.strategy || null);
    setMessages(Array.isArray(session.messages) ? session.messages : []);
  };

  const handleDeleteSession = async (id) => {
    const { ok } = await deleteLearningSession(id);
    if (ok) {
      setHistory((prev) => prev.filter((item) => item.id !== id));
      if (activeSessionId === id) {
        setActiveSessionId(null);
        setMessages([]);
      }
    }
  };

  const handleSaveSettings = async (nextSettings) => {
    const { ok, data } = await updateLearningSettings(nextSettings);
    if (ok && data?.settings) {
      setSettings(data.settings);
      setLearningMode(Boolean(data.settings.learningModeDefault));
      setSelectedStrategy(data.settings.defaultStrategy || 'auto');
    }
  };

  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-900">
      <div className="mx-auto flex max-w-6xl flex-col gap-5 px-4 py-6 sm:px-6">
        <header className="flex flex-col justify-between gap-4 rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-semibold tracking-tight text-neutral-900">
                AI Learning Layer
              </h1>
              <ConnectionStatus status={connectionStatus} />
              {connectionStatus === 'Connected' && (
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                    planUsageEnabled
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-amber-200 bg-amber-50 text-amber-700'
                  }`}
                >
                  {planUsageEnabled
                    ? 'ChatGPT plan enabled'
                    : 'Plan usage disabled'}
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-500">
              {account?.email || account?.sub
                ? `Signed in as ${account.email || account.sub}`
                : 'Transform ordinary AI prompts into active learning experiences.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setLearningMode((v) => !v)}
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium transition ${
                learningMode
                  ? 'border-neutral-900 bg-neutral-900 text-white'
                  : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Learning Mode: {learningMode ? 'ON' : 'OFF'}</span>
            </button>

            <select
              aria-label="Learning strategy"
              value={selectedStrategy}
              onChange={(e) => setSelectedStrategy(e.target.value)}
              disabled={!learningMode}
              className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs font-medium text-neutral-700 focus:border-neutral-400 focus:outline-none disabled:opacity-50"
            >
              <option value="auto">Strategy: Auto-detect</option>
              {strategies.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Open settings"
              className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
            >
              <Settings className="h-3.5 w-3.5" />
              <span>Settings</span>
            </button>

            {connectionStatus === 'Connected' ? (
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign out</span>
              </button>
            ) : (
              <AuthButton
                onClick={handleContinueWithChatGPT}
                isLoading={authLoading}
              />
            )}
          </div>
        </header>

        {notification && (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
          >
            <div className="flex items-start gap-2.5">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <p className="text-amber-800">{notification}</p>
            </div>
            <button
              type="button"
              onClick={() => setNotification(null)}
              aria-label="Dismiss notification"
              className="rounded-md p-1 text-amber-700 hover:bg-amber-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="flex flex-col gap-5 lg:flex-row">
          <LearningSidebar
            history={history}
            activeSessionId={activeSessionId}
            onSelectSession={handleSelectSession}
            onDeleteSession={handleDeleteSession}
          />

          <div className="min-w-0 flex-1">
            <ChatWindow
              messages={messages}
              isLoading={chatLoading || adaptingPrompt}
              onSendMessage={handleSendMessage}
              onClearChat={handleClearChat}
              models={models}
              selectedModel={selectedModel}
              onSelectModel={setSelectedModel}
              modelsLoading={modelsLoading}
            />
          </div>
        </div>
      </div>

      <SettingsModal
        isOpen={settingsOpen}
        settings={settings}
        strategies={strategies}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveSettings}
      />
    </div>
  );
}
