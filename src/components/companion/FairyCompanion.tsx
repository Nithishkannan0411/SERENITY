import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Send, X, Sparkles, GripVertical, Users, Pencil, Check, Trash2, Mic, MicOff, Volume2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

import calmImg from "@/assets/companion-calm.png";
import supportiveImg from "@/assets/companion-supportive.png";
import motivatingImg from "@/assets/companion-motivating.png";
import practicalImg from "@/assets/companion-practical.png";
import quietImg from "@/assets/companion-quiet.png";

// ============================================================================
// Types
// ============================================================================

type PersonalityKey =
  | "calm_listener"
  | "supportive_friend"
  | "motivating_guide"
  | "practical_advisor"
  | "quiet_companion";

// API response type
interface ChatResponse {
  reply: string;
  personality: string;
}

interface WelcomeResponse {
  message: string;
  personality: string;
}

// ============================================================================
// Configuration - sync with backend personality keys
// ============================================================================

interface PersonalityConfig {
  defaultName: string;
  image: string;
  welcomeTemplate: (name: string) => string;
  accent: string;
  vibe: string;
  // Map to backend key (1-5)
  backendKey: string;
}

const PERSONALITIES: Record<PersonalityKey, PersonalityConfig> = {
  calm_listener: {
    defaultName: "Hazel",
    image: calmImg,
    welcomeTemplate: (n) => `Hello… I'm ${n}. I'm here whenever you need a gentle ear.`,
    accent: "142 50% 70%",
    vibe: "Calm & gentle",
    backendKey: "1",
  },
  supportive_friend: {
    defaultName: "Sakura",
    image: supportiveImg,
    welcomeTemplate: (n) => `Hi hi! I'm ${n}! So happy to see you today!`,
    accent: "340 80% 75%",
    vibe: "Cheerful & sweet",
    backendKey: "2",
  },
  motivating_guide: {
    defaultName: "Ember",
    image: motivatingImg,
    welcomeTemplate: (n) => `Hey! I'm ${n}. Ready to make today amazing? Let's go!`,
    accent: "25 90% 65%",
    vibe: "Energetic & bold",
    backendKey: "3",
  },
  practical_advisor: {
    defaultName: "Iris",
    image: practicalImg,
    welcomeTemplate: (n) => `Hello, I'm ${n}. How can I help you today?`,
    accent: "215 70% 70%",
    vibe: "Smart & professional",
    backendKey: "4",
  },
  quiet_companion: {
    defaultName: "Luna",
    image: quietImg,
    welcomeTemplate: (n) => `…hi. I'm ${n}.`,
    accent: "262 50% 75%",
    vibe: "Quiet & ethereal",
    backendKey: "5",
  },
};

interface Message {
  id: string;
  content: string;
  isCompanion: boolean;
  timestamp?: Date;
}

// ============================================================================
// API Helpers
// ============================================================================

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

async function fetchWelcome(userId: string | null, userName: string | null, personality: PersonalityKey): Promise<string> {
  try {
    const response = await fetch(`${API_URL}/api/chat/welcome`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        user_id: userId || null,
        user_name: userName,
        personality: PERSONALITIES[personality].backendKey,
      }),
    });
    if (response.ok) {
      const data: WelcomeResponse = await response.json();
      return data.message;
    }
  } catch (error) {
    console.warn("Welcome API not available, using local greeting");
  }
  return null;
}

// Fallback responses when backend is unavailable
const FALLBACK_RESPONSES: Record<PersonalityKey, string[]> = {
  calm_listener: [
    "I hear you. Take your time.",
    "That sounds important. Tell me more.",
    "I'm here to listen. What else is on your mind?",
    "It's okay to feel that way. I'm here for you.",
  ],
  supportive_friend: [
    "That's wonderful! I'm so proud of you!",
    "You've got this! I believe in you!",
    "That's great to hear! What happened next?",
    "I'm here for you no matter what!",
  ],
  motivating_guide: [
    "Let's make it happen! What's the first step?",
    "You have the power to change this. Take action!",
    "This is your moment! Go for it!",
    "No excuses! Let's get to work!",
  ],
  practical_advisor: [
    "Let me help you break this down into steps.",
    "What's the most important action to take first?",
    "Here's what I would suggest...",
    "Let's think about this logically.",
  ],
  quiet_companion: [
    "I'm here with you.",
    "...",
    "I understand.",
    "It's okay.",
  ],
};

async function fetchChatReply(
  message: string,
  userId: string | null,
  personality: PersonalityKey
): Promise<string> {
  try {
    const response = await fetch(`${API_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content: message,
        user_id: userId || null,
        personality: PERSONALITIES[personality].backendKey,
      }),
    });
    if (response.ok) {
      const data: ChatResponse = await response.json();
      return data.reply;
    } else {
      const errorText = await response.text();
      console.error("Chat API error:", response.status, errorText);
    }
  } catch (error) {
    console.error("Chat API error:", error);
  }
  // Return fallback response if API fails
  const fallbacks = FALLBACK_RESPONSES[personality];
  return fallbacks[Math.floor(Math.random() * fallbacks.length)];
}

async function fetchSupabaseWelcome(userName: string, personality: PersonalityKey): Promise<string> {
  const config = PERSONALITIES[personality];
  // Personalized welcome with user name
  const names: Record<PersonalityKey, (n: string) => string> = {
    calm_listener: (n) => `Hello ${n}… I'm ${config.defaultName}. I'm here whenever you need a gentle ear.`,
    supportive_friend: (n) => `Hi ${n}! I'm ${config.defaultName}! So happy to see you today!`,
    motivating_guide: (n) => `Hey ${n}! I'm ${config.defaultName}. Ready to make today amazing? Let's go!`,
    practical_advisor: (n) => `Hello ${n}, I'm ${config.defaultName}. How can I help you today?`,
    quiet_companion: (n) => `…hi ${n}. I'm ${config.defaultName}.`,
  };
  return names[personality](userName);
}

// ============================================================================
// Local Storage for Names
// ============================================================================

const CUSTOM_NAME_KEY = "serenity:companion-names";

const loadCustomNames = (): Record<string, string> => {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(window.localStorage.getItem(CUSTOM_NAME_KEY) || "{}");
  } catch {
    return {};
  }
};

const saveCustomNames = (names: Record<string, string>) => {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(CUSTOM_NAME_KEY, JSON.stringify(names));
};

// ============================================================================
// Voice Recognition Hook
// ============================================================================

interface UseVoiceRecognitionReturn {
  isListening: boolean;
  isSpeaking: boolean;
  startListening: () => void;
  stopListening: () => void;
  speak: (text: string) => void;
  stopSpeaking: () => void;
  transcript: string;
  isSupported: boolean;
}

function useVoiceRecognition(onTranscript: (text: string) => void): UseVoiceRecognitionReturn {
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [isSupported, setIsSupported] = useState(false);

  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  // Preload voices on mount (they load asynchronously)
  useEffect(() => {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.getVoices();
      // Some browsers need a small delay for voices to load
      setTimeout(() => window.speechSynthesis.getVoices(), 100);
    }
  }, []);

  useEffect(() => {
    const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognitionAPI) {
      setIsSupported(true);
      const recognition = new SpeechRecognitionAPI();
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.lang = "en-US";

      recognition.onresult = (event: SpeechRecognitionEvent) => {
        const result = event.results[0][0].transcript;
        setTranscript(result);
        onTranscript(result);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
        console.warn("Speech recognition error:", event.error);
        // Don't stop listening on no-speech, just ignore and let the loop continue
        if (event.error !== "no-speech" && event.error !== "aborted") {
          // On network error, try to restart listening after a delay
          if (event.error === "network") {
            setTimeout(() => {
              if (recognitionRef.current && !isListening) {
                try {
                  recognitionRef.current.start();
                  setIsListening(true);
                } catch {
                  // Ignore if already started
                }
              }
            }, 1000);
          }
        }
        setIsListening(false);
      };

      recognitionRef.current = recognition;
    }
  }, [onTranscript]);

  const startListening = useCallback(() => {
    if (recognitionRef.current && !isListening) {
      setTranscript("");
      recognitionRef.current.start();
      setIsListening(true);
    }
  }, [isListening]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current && isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
    }
  }, [isListening]);

  const speak = useCallback((text: string) => {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();

      // Try to find a female voice
      const voices = window.speechSynthesis.getVoices();
      let selectedVoice = null;

      // Search for female voices with various keywords
      const femaleKeywords = ["female", "woman", "girl", "zira", "hazel", "samantha", "sophia", "ivy", "jessa", "aria", "eva"];
      for (const voice of voices) {
        const voiceName = voice.name.toLowerCase();
        if (femaleKeywords.some(kw => voiceName.includes(kw))) {
          selectedVoice = voice;
          break;
        }
      }

      // Fallback: prefer any non-male voice
      if (!selectedVoice && voices.length > 0) {
        for (const voice of voices) {
          if (!voice.name.toLowerCase().includes("david") && !voice.name.toLowerCase().includes("mark")) {
            selectedVoice = voice;
            break;
          }
        }
      }

      const utterance = new SpeechSynthesisUtterance(text);
      if (selectedVoice) {
        utterance.voice = selectedVoice;
      }
      utterance.rate = 1.1;
      utterance.pitch = 1.2; // Higher pitch for more feminine sound
      utterance.volume = 1;
      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      utteranceRef.current = utterance;
      window.speechSynthesis.speak(utterance);
    }
  }, []);

  const stopSpeaking = useCallback(() => {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  }, []);

  return {
    isListening,
    isSpeaking,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
    transcript,
    isSupported,
  };
}

// ============================================================================
// Main Component
// ============================================================================

const FairyCompanion = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [personality, setPersonality] = useState<PersonalityKey>("calm_listener");
  const [customNames, setCustomNames] = useState<Record<string, string>>(() => loadCustomNames());
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [viewport, setViewport] = useState({
    w: typeof window !== "undefined" ? window.innerWidth : 1024,
    h: typeof window !== "undefined" ? window.innerHeight : 768,
  });
  const [voiceMode, setVoiceMode] = useState<"text" | "voice-to-voice" | "text-to-voice">("text");
  const [isLoading, setIsLoading] = useState(false);

  const dragStart = useRef({ x: 0, y: 0, posX: 0, posY: 0, moved: false });
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const { user } = useAuth();
  const inputRef = useRef<HTMLInputElement>(null);

  const isMobile = viewport.w < 640;

  // Get user display name
  const [userName, setUserName] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      supabase
        .from("profiles")
        .select("display_name")
        .eq("user_id", user.id)
        .maybeSingle()
        .then(({ data }) => {
          if (data?.display_name) {
            setUserName(data.display_name);
          }
        });
    }
  }, [user]);

  // Initial position: top right
  useEffect(() => {
    const initX = window.innerWidth - (window.innerWidth < 640 ? 80 : 140);
    const initY = 90;
    setPosition({ x: initX, y: initY });
  }, []);

  useEffect(() => {
    const onResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      setPosition((p) => ({
        x: Math.min(p.x, window.innerWidth - 80),
        y: Math.min(p.y, window.innerHeight - 80),
      }));
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Load user's personality preference
  useEffect(() => {
    if (!user) return;
    supabase
      .from("profiles")
      .select("companion_personality")
      .eq("user_id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.companion_personality && data.companion_personality in PERSONALITIES) {
          setPersonality(data.companion_personality as PersonalityKey);
        }
      });
  }, [user]);

  // Voice handler
  const handleTranscript = useCallback((text: string) => {
    if (text.trim()) {
      setInput(text);
      // Auto-send after voice input - use ref to avoid dependency issues
      setTimeout(() => {
        if (textToSendRef.current) {
          textToSendRef.current(text);
        }
      }, 100);
    }
  }, []);

  // Refs for voice functions - updated after hook runs
  const stopSpeakingRef = useRef<() => void>(() => {});

  // Handle "quit" command to stop voice mode
  const handleTranscriptWithQuit = useCallback(
    (text: string) => {
      const lowerText = text.toLowerCase().trim();
      if (
        lowerText === "quit" ||
        lowerText === "exit" ||
        lowerText === "stop" ||
        lowerText === "goodbye" ||
        lowerText === "bye"
      ) {
        setVoiceMode("text");
        stopSpeakingRef.current();
        toast.info("Voice session ended. Say hi to start again!");
        return;
      }
      // Pass to normal handler
      handleTranscript(text);
    },
    [handleTranscript]
  );

  // Ref for sendMessage to avoid dependency cycle
  const textToSendRef = useRef<(text: string) => void>((text: string) => {
    // Default implementation - will be replaced
  });

  const {
    isListening,
    isSpeaking,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
    isSupported: voiceSupported,
  } = useVoiceRecognition(handleTranscriptWithQuit);

  // Keep ref in sync with stopSpeaking function
  useEffect(() => {
    stopSpeakingRef.current = stopSpeaking;
  }, [stopSpeaking]);

  // Load chat history from Supabase and welcome user
  useEffect(() => {
    let cancelled = false;

    const config = PERSONALITIES[personality];
    const displayName = customNames[personality] || config.defaultName;

    if (!user) {
      // For guests, just show welcome
      const welcome: Message = {
        id: "welcome-" + personality,
        content: config.welcomeTemplate(displayName),
        isCompanion: true,
        timestamp: new Date(),
      };
      setMessages([welcome]);
      return;
    }

    // Fetch personalized welcome from API or use local
    const loadWelcome = async () => {
      let welcomeMsg = config.welcomeTemplate(displayName);

      // Try to get personalized welcome from API
      const apiWelcome = await fetchWelcome(user.id, userName, personality);
      if (apiWelcome) {
        welcomeMsg = apiWelcome;
      } else if (userName) {
        // Use local personalization
        welcomeMsg = await fetchSupabaseWelcome(userName, personality);
      }

      if (cancelled) return;

      // Load history from Supabase
      const { data, error } = await supabase
        .from("chat_messages")
        .select("id, content, is_companion, created_at")
        .eq("user_id", user.id)
        .eq("personality", personality)
        .order("created_at", { ascending: true })
        .limit(200);

      if (cancelled) return;

      if (error || !data || data.length === 0) {
        // New conversation - show personalized welcome
        setMessages([{
          id: "welcome-" + personality,
          content: welcomeMsg,
          isCompanion: true,
          timestamp: new Date(),
        }]);
      } else {
        // Use history
        setMessages(
          data.map((row) => ({
            id: row.id,
            content: row.content,
            isCompanion: row.is_companion,
            timestamp: new Date(row.created_at),
          })),
        );
      }
    };

    loadWelcome();

    return () => {
      cancelled = true;
    };
  }, [user, personality, customNames, userName]);

  // Auto-scroll on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Track if this is the first time fairy was ever opened
  const voiceModeInitializedRef = useRef(false);

  // Track restart timeout to prevent duplicates
  const restartTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Auto-start voice-to-voice mode when fairy is first opened
  useEffect(() => {
    if (isOpen && !voiceModeInitializedRef.current) {
      // First time opening - auto-start voice-to-voice mode
      voiceModeInitializedRef.current = true;
      setVoiceMode("voice-to-voice");
      // Auto-start the microphone for voice-to-voice mode
      if (voiceSupported && !isListening) {
        setTimeout(() => startListening(), 500);
      }
      toast("Voice session started! Say 'quit' to end.", {
        duration: 3000,
      });
    }
  }, [isOpen, voiceSupported, startListening]);

  // Keep voice-to-voice loop going: restart listening after each exchange
  useEffect(() => {
    // Clear any pending restart timeout
    if (restartTimeoutRef.current) {
      clearTimeout(restartTimeoutRef.current);
      restartTimeoutRef.current = null;
    }

    // If fairy is open, voice mode is voice-to-voice, not currently listening, and voice is supported
    // Don't restart while currently speaking or listening
    if (isOpen && voiceMode === "voice-to-voice" && voiceSupported && !isListening && !isSpeaking) {
      // Small delay to avoid rapid restart loops and allow user to hear the response
      restartTimeoutRef.current = setTimeout(() => {
        startListening();
        restartTimeoutRef.current = null;
      }, 800);
    }

    return () => {
      if (restartTimeoutRef.current) {
        clearTimeout(restartTimeoutRef.current);
        restartTimeoutRef.current = null;
      }
    };
  }, [isOpen, voiceMode, voiceSupported, isListening, isSpeaking, startListening]);

  // Speak welcome message when it's added to messages (only in text-to-voice mode, not auto)
  // Removed auto-speak on welcome - user will click mic to speak

  // Drag handlers
  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    dragStart.current = {
      x: e.clientX,
      y: e.clientY,
      posX: position.x,
      posY: position.y,
      moved: false,
    };
    setIsDragging(true);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!isDragging) return;
    const dx = e.clientX - dragStart.current.x;
    const dy = e.clientY - dragStart.current.y;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) dragStart.current.moved = true;
    const nextX = Math.min(
      Math.max(0, dragStart.current.posX + dx),
      window.innerWidth - 80,
    );
    const nextY = Math.min(
      Math.max(0, dragStart.current.posY + dy),
      window.innerHeight - 80,
    );
    setPosition({ x: nextX, y: nextY });
  };

  const onPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    setIsDragging(false);
    try {
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // noop
    }
    if (!dragStart.current.moved) {
      setIsOpen((o) => !o);
    }
  };

  // Send message to backend
  const sendMessage = useCallback(async (textToSend?: string) => {
    const text = textToSend || input.trim();
    if (!text) return;

    const userMsg: Message = {
      id: Date.now().toString(),
      content: text,
      isCompanion: false,
      timestamp: new Date(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsLoading(true);

    if (user) {
      // Save user message to Supabase
      await supabase.from("chat_messages").insert({
        user_id: user.id,
        content: text,
        personality: personality,
        is_companion: false,
      } as any);
    }

    // Get AI response
    let reply = await fetchChatReply(text, user?.id || null, personality);

    // Check if reply contains error - use fallback instead
    if (reply && (reply.includes("Error:") || reply.includes("trouble responding") || reply.includes("Ollama"))) {
      const fallbacks = FALLBACK_RESPONSES[personality];
      reply = fallbacks[Math.floor(Math.random() * fallbacks.length)];
    }

    if (reply) {
      const companionMsg: Message = {
        id: (Date.now() + 1).toString(),
        content: reply,
        isCompanion: true,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, companionMsg]);

      if (user) {
        await supabase.from("chat_messages").insert({
          user_id: user.id,
          content: reply,
          personality: personality,
          is_companion: true,
        } as any);
      }

      // Speak response if in voice mode
      if (voiceMode === "text-to-voice" || voiceMode === "voice-to-voice") {
        speak(reply);
      }
    } else {
      // Fallback response if API unavailable
      const fallbackMsg: Message = {
        id: (Date.now() + 1).toString(),
        content: "I'm here for you. Could you tell me more about what's on your mind?",
        isCompanion: true,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, fallbackMsg]);
    }

    setIsLoading(false);
  }, [input, user, personality, voiceMode, speak]);

  // Set up ref to sendMessage for voice handler
  useEffect(() => {
    textToSendRef.current = sendMessage;
  }, [sendMessage]);

  // Voice-to-voice handler
  const handleVoiceInput = useCallback(() => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  }, [isListening, startListening, stopListening]);

  // Toggle voice mode
  const toggleVoiceMode = useCallback(() => {
    setVoiceMode((prev) => {
      const nextMode = prev === "text" ? "text-to-voice" : prev === "text-to-voice" ? "voice-to-voice" : "text";
      // Auto-start microphone when switching to voice-to-voice
      if (nextMode === "voice-to-voice" && voiceSupported && !isListening) {
        setTimeout(() => startListening(), 300);
      }
      return nextMode;
    });
    stopSpeaking();
  }, [stopSpeaking, voiceSupported, isListening, startListening]);

  // Change personality
  const handleChangeCharacter = useCallback(
    async (next: string) => {
      if (!(next in PERSONALITIES)) return;
      const key = next as PersonalityKey;
      setPersonality(key);
      setIsEditingName(false);

      if (user) {
        const { error } = await supabase
          .from("profiles")
          .update({ companion_personality: key })
          .eq("user_id", user.id);
        if (error) {
          toast.error("Couldn't save character preference");
        } else {
          const cfg = PERSONALITIES[key];
          const name = customNames[key] || cfg.defaultName;
          toast.success(`Switched to ${name}`);
        }
      }
    },
    [user, customNames],
  );

  // Clear history
  const clearHistory = useCallback(async () => {
    const config = PERSONALITIES[personality];
    const displayName = customNames[personality] || config.defaultName;

    // Get personalized welcome
    let welcomeMsg = config.welcomeTemplate(displayName);
    if (userName) {
      welcomeMsg = await fetchSupabaseWelcome(userName, personality);
    }

    setMessages([{
      id: "welcome-cleared-" + Date.now(),
      content: welcomeMsg,
      isCompanion: true,
      timestamp: new Date(),
    }]);
    toast.success("Started a fresh conversation");
  }, [user, personality, customNames, userName]);

  // Edit name
  const startEditName = () => {
    setNameDraft(displayName);
    setIsEditingName(true);
  };

  const commitName = () => {
    const trimmed = nameDraft.trim().slice(0, 20);
    const currentDisplayName = customNames[personality] || PERSONALITIES[personality].defaultName;

    if (trimmed && trimmed !== currentDisplayName) {
      const next = { ...customNames, [personality]: trimmed };
      setCustomNames(next);
      saveCustomNames(next);

      // Update welcome with new name
      const config = PERSONALITIES[personality];
      let welcomeMsg = config.welcomeTemplate(trimmed);
      if (userName) {
        welcomeMsg = fetchSupabaseWelcome(userName, personality).then((msg) => {
          setMessages([{
            id: "welcome-rename-" + Date.now(),
            content: msg,
            isCompanion: true,
            timestamp: new Date(),
          }]);
        }) as any;
      } else {
        setMessages([{
          id: "welcome-rename-" + Date.now(),
          content: welcomeMsg,
          isCompanion: true,
          timestamp: new Date(),
        }]);
      }
      toast.success(`Renamed to ${trimmed}`);
    }
    setIsEditingName(false);
  };

  const displayName = customNames[personality] || PERSONALITIES[personality].defaultName;
  const config = PERSONALITIES[personality];
  const openLeft = position.x > viewport.w / 2;

  // Auto-fit
  const charWidth = isMobile ? 96 : 176;
  const charHeight = isMobile ? 128 : 224;
  const bubbleWidth = Math.max(
    160,
    Math.min(viewport.w - charWidth - 48, isMobile ? 220 : 384),
  );

  // Float animation
  const floatAnim = useMemo(
    () =>
      isDragging
        ? {}
        : {
            y: [0, -6, 0, -3, 0],
            rotate: [-1, 1, -1],
          },
    [isDragging],
  );
  const floatTransition = { duration: 6, repeat: Infinity, ease: "easeInOut" as const };

  // Breathe animation
  const breatheAnim = isDragging ? {} : { scale: [1, 1.015, 1] };
  const breatheTransition = { duration: 3.5, repeat: Infinity, ease: "easeInOut" as const };

  // Voice mode icon
  const voiceModeIcon = voiceMode === "voice-to-voice" ? (
    <Mic className="h-3 w-3" />
  ) : voiceMode === "text-to-voice" ? (
    <Volume2 className="h-3 w-3" />
  ) : null;

  const voiceModeLabel = voiceMode === "text" ? "Text mode" : voiceMode === "text-to-voice" ? "Text-to-voice" : "Voice-to-voice";

  return (
    <div
      className="fixed z-50 select-none"
      style={{ left: position.x, top: position.y }}
    >
      <div className="relative">
        {/* Floating fairy button */}
        <motion.button
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          className="relative touch-none cursor-grab active:cursor-grabbing"
          whileHover={{ scale: isDragging ? 1 : 1.08 }}
          whileTap={{ scale: 0.95 }}
          aria-label="AI Companion — drag to move, click to open"
          style={{ touchAction: "none" }}
        >
          {/* Soft pulsing aura */}
          {!isDragging && (
            <motion.div
              aria-hidden
              className="absolute inset-0 -m-3 rounded-full pointer-events-none"
              animate={{
                scale: [1, 1.18, 1],
                opacity: [0.3, 0.08, 0.3],
              }}
              transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
              style={{
                background: `radial-gradient(circle, hsl(${config.accent} / 0.55), transparent 70%)`,
                filter: "blur(6px)",
              }}
            />
          )}

          <motion.div
            animate={floatAnim}
            transition={floatTransition}
            className="relative h-12 w-12 sm:h-16 sm:w-16 rounded-full overflow-hidden border-2 shadow-lg"
            style={{
              borderColor: `hsl(${config.accent})`,
              boxShadow: `0 8px 24px -8px hsl(${config.accent} / 0.6)`,
              background: `radial-gradient(circle, hsl(${config.accent} / 0.25), transparent)`,
            }}
          >
            <motion.img
              src={config.image}
              alt={displayName}
              className="h-full w-full object-cover object-top pointer-events-none"
              draggable={false}
              animate={breatheAnim}
              transition={breatheTransition}
              style={{ transformOrigin: "center center" }}
            />
          </motion.div>

          {/* Sparkles */}
          <motion.div
            animate={{ opacity: [0, 1, 0], scale: [0.5, 1, 0.5] }}
            transition={{ duration: 2.4, repeat: Infinity, delay: 0 }}
            className="absolute -top-1 -right-1 pointer-events-none"
          >
            <Sparkles className="h-3 w-3" style={{ color: `hsl(${config.accent})` }} />
          </motion.div>
          <motion.div
            animate={{ opacity: [0, 1, 0], scale: [0.5, 1, 0.5] }}
            transition={{ duration: 2.4, repeat: Infinity, delay: 1.2 }}
            className="absolute -bottom-1 -left-1 pointer-events-none"
          >
            <Sparkles className="h-2 w-2" style={{ color: `hsl(${config.accent})` }} />
          </motion.div>

          {/* Drag hint */}
          <div className="absolute -top-2 -left-2 rounded-full bg-card border border-border/50 p-0.5 shadow-sm pointer-events-none opacity-70">
            <GripVertical className="h-2.5 w-2.5 text-muted-foreground" />
          </div>
        </motion.button>

        {/* Open scene */}
        <AnimatePresence>
          {isOpen && (
            <motion.div
              initial={{ opacity: 0, scale: 0.8, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.8, y: 10 }}
              transition={{ type: "spring", damping: 18, stiffness: 220 }}
              className="absolute top-16 sm:top-20"
              style={
                openLeft
                  ? { right: 0, maxWidth: "calc(100vw - 16px)" }
                  : { left: 0, maxWidth: "calc(100vw - 16px)" }
              }
            >
              <div
                className={`flex items-end gap-2 sm:gap-3 ${openLeft ? "flex-row-reverse" : ""}`}
              >
                {/* Character */}
                <div className="relative shrink-0">
                  <motion.div
                    animate={floatAnim}
                    transition={floatTransition}
                    className="relative"
                    style={{ width: charWidth, height: charHeight }}
                  >
                    {/* Glow */}
                    <motion.div
                      className="absolute inset-0 rounded-full blur-2xl opacity-50"
                      animate={{ opacity: [0.35, 0.6, 0.35], scale: [1, 1.08, 1] }}
                      transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
                      style={{
                        background: `radial-gradient(circle, hsl(${config.accent} / 0.4), transparent 70%)`,
                      }}
                    />

                    {/* Character */}
                    <div className="relative h-full w-full">
                      <motion.img
                        src={config.image}
                        alt={displayName}
                        className="relative h-full w-full object-contain object-bottom drop-shadow-xl pointer-events-none"
                        draggable={false}
                        animate={breatheAnim}
                        transition={breatheTransition}
                        style={{ transformOrigin: "center center" }}
                      />
                      {/* Floating sparkles */}
                      {[0, 0.8, 1.6, 2.4].map((d, i) => (
                        <motion.div
                          key={i}
                          aria-hidden
                          className="absolute pointer-events-none"
                          style={{
                            left: `${15 + i * 22}%`,
                            top: `${20 + (i % 2) * 30}%`,
                          }}
                          animate={{
                            y: [0, -14, 0],
                            opacity: [0, 1, 0],
                            scale: [0.6, 1, 0.6],
                          }}
                          transition={{
                            duration: 3.2,
                            repeat: Infinity,
                            delay: d,
                            ease: "easeInOut",
                          }}
                        >
                          <Sparkles
                            className="h-3 w-3"
                            style={{ color: `hsl(${config.accent})` }}
                          />
                        </motion.div>
                      ))}
                    </div>

                    <button
                      onClick={() => {
                        if (voiceMode === "voice-to-voice") {
                          toast.info("Say 'quit' to end voice session");
                          return;
                        }
                        setIsOpen(false);
                      }}
                      aria-label="Close"
                      className="absolute top-1 right-1 rounded-full bg-card/90 backdrop-blur p-1 shadow-md hover:bg-card border border-border/50"
                    >
                      <X className="h-3.5 w-3.5 text-muted-foreground" />
                    </button>
                  </motion.div>
                </div>

                {/* Speech bubble */}
                <div
                  className="relative shrink"
                  style={{
                    width: bubbleWidth,
                    maxWidth: bubbleWidth,
                    marginBottom: isMobile ? "5rem" : "10rem",
                  }}
                >
                  <div
                    className="rounded-2xl bg-card shadow-xl border-2 overflow-hidden"
                    style={{ borderColor: `hsl(${config.accent})` }}
                  >
                    {/* Header */}
                    <div
                      className="flex items-center justify-between gap-2 px-2 py-1.5"
                      style={{ background: `hsl(${config.accent} / 0.2)` }}
                    >
                      {isEditingName ? (
                        <div className="flex items-center gap-1 flex-1 min-w-0">
                          <span className="text-xs">✨</span>
                          <Input
                            value={nameDraft}
                            onChange={(e) => setNameDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") commitName();
                              if (e.key === "Escape") setIsEditingName(false);
                            }}
                            autoFocus
                            maxLength={20}
                            placeholder="Name your companion"
                            className="h-6 text-xs px-2 flex-1"
                          />
                          <button onClick={commitName} aria-label="Save name" className="rounded-full p-1 hover:bg-card/70">
                            <Check className="h-3 w-3" />
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={startEditName}
                          className="group flex items-center gap-1 min-w-0 rounded px-1 hover:bg-card/40"
                          title="Rename your companion"
                        >
                          <span className="text-xs font-semibold text-foreground truncate">
                            ✨ {displayName}
                          </span>
                          <Pencil className="h-2.5 w-2.5 text-muted-foreground opacity-60 group-hover:opacity-100" />
                        </button>
                      )}

                      <div className="flex items-center gap-1">
                        {/* Voice mode toggle */}
                        {voiceSupported && (
                          <button
                            onClick={toggleVoiceMode}
                            title={`Voice mode: ${voiceModeLabel}`}
                            className={`rounded-full p-1 ${voiceMode !== "text" ? "bg-primary/20" : "hover:bg-card/70"}`}
                          >
                            {voiceModeIcon || <span className="text-xs">🎤</span>}
                          </button>
                        )}
                        <button
                          onClick={clearHistory}
                          title="Start a new conversation"
                          aria-label="Clear chat history"
                          className="rounded-full p-1 hover:bg-card/70"
                        >
                          <Trash2 className="h-3 w-3 text-muted-foreground" />
                        </button>
                        <Select value={personality} onValueChange={handleChangeCharacter}>
                          <SelectTrigger
                            className="h-6 w-auto min-w-0 gap-1 border-0 bg-card/70 px-2 text-[10px]"
                            aria-label="Change character"
                          >
                            <Users className="h-3 w-3" />
                            <SelectValue placeholder="Switch" />
                          </SelectTrigger>
                          <SelectContent align="end" className="z-[60]">
                            {(Object.keys(PERSONALITIES) as PersonalityKey[]).map((k) => {
                              const p = PERSONALITIES[k];
                              const n = customNames[k] || p.defaultName;
                              return (
                                <SelectItem key={k} value={k} className="text-xs">
                                  <div className="flex items-center gap-2">
                                    <img
                                      src={p.image}
                                      alt=""
                                      className="h-5 w-5 rounded-full object-cover object-top"
                                    />
                                    <div className="flex flex-col">
                                      <span className="font-medium leading-tight">{n}</span>
                                      <span className="text-[10px] text-muted-foreground leading-tight">
                                        {p.vibe}
                                      </span>
                                    </div>
                                  </div>
                                </SelectItem>
                              );
                            })}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    {/* Voice mode indicator */}
                    {voiceMode !== "text" && (
                      <div
                        className="px-3 py-1 text-xs flex items-center gap-2 border-b border-border/50"
                        style={{ background: `hsl(${config.accent} / 0.1)` }}
                      >
                        <span className={isListening ? "animate-pulse" : ""}>
                          {isListening ? "🎤 Listening..." : isSpeaking ? "🔊 Speaking..." : voiceModeLabel}
                        </span>
                        {isListening && (
                          <button
                            onClick={stopListening}
                            className="ml-auto rounded-full bg-destructive/20 p-1 hover:bg-destructive/30"
                          >
                            <MicOff className="h-3 w-3" />
                          </button>
                        )}
                        {(isListening || isSpeaking) && (
                          <button
                            onClick={stopSpeaking}
                            className="ml-1 rounded-full bg-secondary/20 p-1 hover:bg-secondary/30"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    )}

                    {/* Conversation history */}
                    <div className="max-h-64 sm:max-h-72 overflow-y-auto px-3 py-2 bg-card flex flex-col gap-1.5">
                      {messages.map((msg) => (
                        <div
                          key={msg.id}
                          className={`flex w-full ${msg.isCompanion ? "justify-start" : "justify-end"}`}
                        >
                          <div
                            className={`max-w-[85%] rounded-2xl px-3 py-1.5 text-sm break-words ${
                              msg.isCompanion
                                ? "text-foreground"
                                : "bg-primary text-primary-foreground"
                            }`}
                            style={
                              msg.isCompanion
                                ? { background: `hsl(${config.accent} / 0.25)` }
                                : undefined
                            }
                          >
                            {msg.content}
                          </div>
                        </div>
                      ))}
                      {isLoading && (
                        <div className="flex justify-start">
                          <div
                            className="max-w-[85%] rounded-2xl px-3 py-1.5 text-sm"
                            style={{ background: `hsl(${config.accent} / 0.25)` }}
                          >
                            <span className="animate-pulse">✨ Thinking...</span>
                          </div>
                        </div>
                      )}
                      <div ref={messagesEndRef} />
                    </div>

                    {/* Input area */}
                    <div className="border-t border-border/50 p-1.5 flex gap-1.5 bg-card">
                      {voiceMode === "voice-to-voice" ? (
                        <Button
                          size="sm"
                          onClick={handleVoiceInput}
                          className="rounded-xl h-8 w-8 p-0"
                          variant={isListening ? "destructive" : "default"}
                        >
                          {isListening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                        </Button>
                      ) : (
                        <Input
                          ref={inputRef}
                          value={input}
                          onChange={(e) => setInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !isLoading) {
                              sendMessage();
                            }
                          }}
                          placeholder="Say something…"
                          className="rounded-xl text-xs h-8"
                          disabled={isLoading}
                        />
                      )}
                      {voiceMode !== "voice-to-voice" && (
                        <Button
                          size="sm"
                          onClick={() => sendMessage()}
                          className="rounded-xl h-8 w-8 p-0"
                          disabled={isLoading || !input.trim()}
                        >
                          <Send className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      {voiceMode === "text-to-voice" && input.trim() && (
                        <Button
                          size="sm"
                          onClick={() => speak(input)}
                          className="rounded-xl h-8 w-8 p-0"
                          variant="ghost"
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Tail */}
                  <div
                    className={`absolute top-12 ${openLeft ? "-right-3" : "-left-3"}`}
                    aria-hidden
                  >
                    <div
                      className="h-5 w-5 rotate-45 border-2"
                      style={{
                        background: "hsl(var(--card))",
                        borderColor: `hsl(${config.accent})`,
                        borderTop: openLeft ? "none" : `2px solid hsl(${config.accent})`,
                        borderRight: openLeft ? `2px solid hsl(${config.accent})` : "none",
                        borderBottom: "none",
                        borderLeft: openLeft ? "none" : `2px solid hsl(${config.accent})`,
                        clipPath: openLeft
                          ? "polygon(100% 0, 100% 100%, 0 100%)"
                          : "polygon(0 0, 0 100%, 100% 100%)",
                      }}
                    />
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default FairyCompanion;