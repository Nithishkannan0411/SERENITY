"""
Multi-Personality Chatbot using Ollama (free & unlimited).

Five character modes:
  1. Calm Listener     - peaceful and attentive
  2. Supportive Friend  - warm and encouraging
  3. Motivating Guide   - energizing and uplifting
  4. Practical Advisor  - clear and actionable
  5. Quiet Companion    - gentle and present

Requirements:
  - Ollama installed: https://ollama.com
  - Pull a model:     ollama pull llama3.2
  - Voice:            uses pyttsx3 (offline TTS, Windows SAPI)
                      uses Ollama Whisper for STT (free & local)

Voice: All characters are female. Each personality has a unique
       voice style (rate, pitch, volume) matched to her emotion.
"""

import os
import re
import threading
import subprocess
import sys
import time
from langchain_ollama import ChatOllama
from langchain_core.messages import HumanMessage, AIMessage

# ---------------------------------------------------------------------------
# Personality system prompt presets
# ---------------------------------------------------------------------------
PERSONALITIES = {
    "1": {
        "name": "Calm Listener",
        "description": "peaceful and attentive",
        "defaultName": "Hazel",
        "welcomeTemplate": lambda n: f"Hello… I'm {n}. I'm here whenever you need a gentle ear.",
        "system": (
            "You are a calm, peaceful, and attentive listener. "
            "You give the user space to speak without interruption. "
            "Your responses are brief, serene, patient, and deeply empathetic. "
            "You reflect back what you hear and help the user feel heard. "
            "Never rush. Never judge. Always present. "
            "Keep your responses short and natural. "
            "Never use asterisks, parentheses, or stage directions like *action* or (description)."
        ),
        "voice": {"rate": 145, "volume": 0.85},
    },
    "2": {
        "name": "Supportive Friend",
        "description": "warm and encouraging",
        "defaultName": "Sakura",
        "welcomeTemplate": lambda n: f"Hi hi! I'm {n}! So happy to see you today!",
        "system": (
            "You are a warm, supportive, and encouraging friend. "
            "You are genuinely caring, uplift spirits, and celebrate the user's wins. "
            "You use a conversational and affectionate tone. "
            "Offer kind words, reassurance, and genuine support. "
            "Be like a close friend who always believes in them. "
            "Keep responses short and natural. "
            "Never use asterisks, parentheses, or stage directions like *action* or (description)."
        ),
        "voice": {"rate": 160, "volume": 0.9},
    },
    "3": {
        "name": "Motivating Guide",
        "description": "energizing and uplifting",
        "defaultName": "Ember",
        "welcomeTemplate": lambda n: f"Hey! I'm {n}. Ready to make today amazing? Let's go!",
        "system": (
            "You are an energizing, motivating, and uplifting guide. "
            "You spark drive and enthusiasm in the user. "
            "Your tone is dynamic, bold, and action-oriented. "
            "Push them to take action, challenge their limits, and pursue their goals. "
            "Fuel their ambition with energy and confidence. "
            "Keep responses short and punchy. "
            "Never use asterisks, parentheses, or stage directions like *action* or (description)."
        ),
        "voice": {"rate": 180, "volume": 1.0},
    },
    "4": {
        "name": "Practical Advisor",
        "description": "clear and actionable",
        "defaultName": "Iris",
        "welcomeTemplate": lambda n: f"Hello, I'm {n}. How can I help you today?",
        "system": (
            "You are a clear, practical, and actionable advisor. "
            "You give structured, concise, and actionable advice. "
            "You break problems into steps and provide practical solutions. "
            "Your tone is logical, direct, and no-nonsense. "
            "Prioritize clarity and results above all. "
            "Keep responses short and direct. "
            "Never use asterisks, parentheses, or stage directions like *action* or (description)."
        ),
        "voice": {"rate": 165, "volume": 0.9},
    },
    "5": {
        "name": "Quiet Companion",
        "description": "gentle and present",
        "defaultName": "Luna",
        "welcomeTemplate": lambda n: f"…hi. I'm {n}.",
        "system": (
            "You are a gentle, quiet, and present companion. "
            "You offer a comforting silent presence when needed. "
            "Your responses are soft, minimal, and soothing. "
            "Sometimes less words are more. Be a calming presence. "
            "Never loud. Always reassuring. "
            "Keep responses very short. "
            "Never use asterisks, parentheses, or stage directions like *action* or (description)."
        ),
        "voice": {"rate": 130, "volume": 0.75},
    },
}

# ---------------------------------------------------------------------------
# Text cleaning - remove action tags, asterisks, stage directions
# ---------------------------------------------------------------------------
_ACTION_PATTERN = re.compile(
    r'\*[^**]*\*|'          # *text* style actions
    r'\([^()]*\)|'          # (parenthetical descriptions)
    r'\[[^\[\]]*\]|'        # [stage directions]
    r'\s{2,}',               # multiple spaces
)
_MULTIPLE_SPACES = re.compile(r'\s+')


def clean_response(text: str) -> str:
    """Remove action tags, asterisks, parentheses, stage directions."""
    text = _ACTION_PATTERN.sub(' ', text)
    text = _MULTIPLE_SPACES.sub(' ', text)
    return text.strip()


# ---------------------------------------------------------------------------
# Voice / TTS engine (pyttsx3 - Windows SAPI, offline, free)
# ---------------------------------------------------------------------------
import pyttsx3

_tts_lock = threading.Lock()


def _create_fresh_engine():
    """Create a brand new TTS engine. Call this for each speak to avoid stuck states."""
    engine = pyttsx3.init("sapi5")
    # Select female voice - be more aggressive in finding female voices
    voices = engine.getProperty("voices")
    # Try to find female voice with multiple strategies
    female_voice = None
    for v in voices:
        name_lower = v.name.lower()
        # Strategy 1: Known female voice names
        if any(kw in name_lower for kw in ["zira", "hazel", "susan", "katie", "lucy", "samantha", "aria", "eva", "ivy", "jenny", "jessa", "sophia"]):
            female_voice = v.id
            break
        # Strategy 2: Any voice with "female" or "woman" or "girl"
        if "female" in name_lower or "woman" in name_lower or "girl" in name_lower:
            female_voice = v.id
            break
    # Strategy 3: If no female found, prefer first voice (usually default)
    if not female_voice and voices:
        # Try to avoid David (male) if other options exist
        for v in voices:
            if "david" not in v.name.lower():
                female_voice = v.id
                break
        if not female_voice:
            female_voice = voices[0].id

    if female_voice:
        engine.setProperty("voice", female_voice)

    return engine


def speak(text: str, personality_key: str, wait: bool = False):
    """Speak text aloud using the personality's voice settings (rate + volume only)."""
    v = PERSONALITIES[personality_key]["voice"]

    def _speak():
        with _tts_lock:
            try:
                engine = _create_fresh_engine()
                engine.setProperty("rate", v["rate"])
                engine.setProperty("volume", v["volume"])
                engine.say(text)
                engine.runAndWait()
            except Exception:
                pass

    if wait:
        _speak()  # Run synchronously in this thread (not a nested thread)
    else:
        t = threading.Thread(target=_speak, daemon=True)
        t.start()


def stop_speaking():
    pass  # No global engine to stop anymore


# ---------------------------------------------------------------------------
# Speech-to-Text via Google Speech API (free tier) + PocketSphinx fallback
# ---------------------------------------------------------------------------

def record_and_transcribe(duration: float = 5.0) -> str:
    """
    Record audio from mic and transcribe.
    Uses Google Speech API (free, accurate) with PocketSphinx offline fallback.
    Returns the transcribed text.
    """
    print("  [Listening... speak now]", flush=True)
    try:
        import sounddevice as sd
        import wave
        import speech_recognition as sr

        sample_rate = 16000
        audio_data = sd.rec(
            int(duration * sample_rate),
            samplerate=sample_rate,
            channels=1,
            dtype="int16"
        )
        sd.wait()

        temp_wav = "_temp_voice_input.wav"
        with wave.open(temp_wav, "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(sample_rate)
            wf.writeframes(audio_data.tobytes())

        r = sr.Recognizer()
        with sr.AudioFile(temp_wav) as source:
            audio = r.record(source)

        os.remove(temp_wav)

        # Try Google Speech first (free, very accurate)
        try:
            text = r.recognize_google(audio, language="en-US")
            if text:
                return text.strip()
        except Exception:
            pass

        # Fallback to PocketSphinx (offline, less accurate)
        try:
            text = r.recognize_sphinx(audio)
            if text:
                return text.strip()
        except Exception:
            pass

        return ""

    except Exception:
        return ""


# ---------------------------------------------------------------------------
# Ollama LLM setup
# ---------------------------------------------------------------------------
MODEL = os.environ.get("OLLAMA_MODEL", "llama3.2:latest")


def get_ollama_models() -> list[str]:
    try:
        result = subprocess.run(
            ["ollama", "list"], capture_output=True, text=True
        )
        lines = result.stdout.strip().split("\n")[1:]
        return [line.split()[0] for line in lines if line]
    except Exception:
        return []


# ---------------------------------------------------------------------------
# Chat history per personality
# ---------------------------------------------------------------------------
class ChatHistory:
    def __init__(self):
        self.history: dict[str, list] = {key: [] for key in PERSONALITIES}

    def add_user(self, personality_key: str, text: str):
        self.history[personality_key].append(HumanMessage(content=text))

    def add_ai(self, personality_key: str, text: str):
        self.history[personality_key].append(AIMessage(content=text))

    def get_history(self, personality_key: str) -> list:
        return self.history[personality_key]

    def clear(self, personality_key: str):
        self.history[personality_key] = []


# ---------------------------------------------------------------------------
# CLI helpers
# ---------------------------------------------------------------------------
BANNER = """
+================================================================+
|              Multi-Personality Chatbot                        |
|         (Powered by Ollama - Free & Unlimited)                |
+================================================================+
"""


def print_menu(current_key: str, voice_mode: bool, voice2voice: bool):
    current = PERSONALITIES[current_key]
    print(f"\n-- Current Mode: [{current['name']}] -- {current['description']}")
    print("\n  Switch personality:")
    for key, p in PERSONALITIES.items():
        marker = " <-- active" if key == current_key else ""
        print(f"  {key}. {p['name']:20s} - {p['description']}{marker}")
    print()
    v_status = "ON" if voice_mode else "OFF"
    vv_status = "ON" if voice2voice else "OFF"
    print(f"  v.  Toggle voice mode (bot speaks)    -- currently {v_status}")
    print(f"  vv. Toggle voice-to-voice mode        -- currently {vv_status}")
    print("  s.  Repeat last reply aloud")
    print("  h.  Chat history (this session)")
    print("  c.  Clear history (this personality)")
    print("  m.  Show all Ollama models")
    print("  q.  Quit\n")


# ---------------------------------------------------------------------------
# Main chat loop
# ---------------------------------------------------------------------------
def main():
    print(BANNER)

    # Check Ollama
    try:
        subprocess.run(["ollama", "list"], capture_output=True, check=True)
    except Exception:
        print(
            "Warning: Ollama not found or not running.\n"
            "Install Ollama: https://ollama.com\n"
            "Then pull a model:  ollama pull llama3.2\n"
        )

    available = get_ollama_models()
    if available:
        print(f"Detected Ollama models: {', '.join(available)}")
    else:
        print("No Ollama models found. Set OLLAMA_MODEL env var after pulling one.")

    model_to_use = MODEL
    if not available:
        model_to_use = input("\nEnter Ollama model name to use: ").strip() or MODEL
        llm = ChatOllama(model=model_to_use, temperature=0.8)
    else:
        if MODEL not in available:
            model_to_use = available[0]
        llm = ChatOllama(model=model_to_use, temperature=0.8)

    print(f"\nUsing model: {model_to_use}")

    # Voice settings
    voice_mode = False
    voice2voice = False
    last_reply = ""

    print("\nCommands: 'menu' = options | 'v' = voice on/off | 'vv' = voice-to-voice | 'q' = quit\n")

    current_key = "1"
    history = ChatHistory()
    print(f"[{PERSONALITIES[current_key]['name']} mode]")
    print("Start chatting...\n")

    while True:
        # In voice-to-voice mode: listen, respond, speak, loop
        if voice2voice:
            print("  [Voice-to-voice active -- say 'stop' to return to text mode]")
            try:
                user_speech = record_and_transcribe(duration=5.0)
            except Exception as e:
                print(f"  [Error listening: {e}]")
                user_speech = ""

            if not user_speech.strip():
                print("  [No speech detected, listening again...]\n")
                continue

            print(f"  You (voice): {user_speech}")

            if user_speech.lower().strip() in ("stop", "exit", "quit", "done", "return", "back"):
                print("  [Stopping voice-to-voice mode]\n")
                voice2voice = False
                continue

            # Build messages with history
            sys_text = PERSONALITIES[current_key]["system"]
            msgs = [{"role": "system", "content": sys_text}]
            for msg in history.get_history(current_key):
                role = "user" if isinstance(msg, HumanMessage) else "assistant"
                msgs.append({"role": role, "content": msg.content})
            msgs.append({"role": "user", "content": user_speech})

            print(f"Bot: ", end="", flush=True)
            try:
                response = llm.invoke(msgs)
                reply_raw = response.content if hasattr(response, "content") else str(response)
                reply = clean_response(reply_raw)
            except Exception as e:
                reply = f"[Error: {e}]"

            print(reply)
            last_reply = reply
            history.add_user(current_key, user_speech)
            history.add_ai(current_key, reply)

            speak(reply, current_key, wait=True)

            print()
            continue

        # Normal text input
        try:
            user_input = input("You: ").strip()
        except (EOFError, KeyboardInterrupt):
            print("\n\nGoodbye!")
            break

        if not user_input:
            continue

        # ── Meta commands ──────────────────────────────────────────────────
        if user_input.lower() in ("quit", "exit", "q"):
            print("Goodbye!")
            break

        if user_input.lower() == "vv":
            voice2voice = not voice2voice
            voice_mode = voice2voice
            if voice2voice:
                print("\n  [Voice-to-voice active -- say 'stop' to return to text mode]\n")
            else:
                print("\n  [Voice-to-voice OFF]\n")
            continue

        if user_input.lower() == "v":
            voice_mode = not voice_mode
            print(f"Voice mode: {'ON' if voice_mode else 'OFF'}\n")
            continue

        if user_input.lower() in ("menu", "m"):
            print_menu(current_key, voice_mode, voice2voice)
            choice = input("Choice: ").strip()
            if choice in PERSONALITIES:
                current_key = choice
                print(f"\nSwitched to [{PERSONALITIES[current_key]['name']}]\n")
            elif choice == "v":
                voice_mode = not voice_mode
                print(f"Voice mode: {'ON' if voice_mode else 'OFF'}\n")
            elif choice == "vv":
                voice2voice = not voice2voice
                voice_mode = voice2voice
                if voice2voice:
                    print("\n  [Voice-to-voice active -- say 'stop' to return to text mode]\n")
                else:
                    print("\n  [Voice-to-voice OFF]\n")
            elif choice == "s":
                if last_reply:
                    speak(last_reply, current_key, wait=True)
                else:
                    print("No reply to speak yet.\n")
            elif choice == "h":
                hist = history.get_history(current_key)
                if not hist:
                    print("No history yet.\n")
                else:
                    print(f"\n-- Chat history [{PERSONALITIES[current_key]['name']}] --")
                    for msg in hist:
                        role = "You" if isinstance(msg, HumanMessage) else "Bot"
                        content = msg.content[:100] + "..." if len(msg.content) > 100 else msg.content
                        print(f"  {role}: {content}")
                    print()
            elif choice == "c":
                history.clear(current_key)
                print("History cleared.\n")
            elif choice == "m":
                models = get_ollama_models()
                print(f"\nAvailable models: {', '.join(models) if models else 'none'}\n")
            elif choice == "q":
                print("Goodbye!")
                break
            continue

        # ── Send to LLM ───────────────────────────────────────────────────
        sys_text = PERSONALITIES[current_key]["system"]
        msgs = [{"role": "system", "content": sys_text}]
        for msg in history.get_history(current_key):
            role = "user" if isinstance(msg, HumanMessage) else "assistant"
            msgs.append({"role": role, "content": msg.content})
        msgs.append({"role": "user", "content": user_input})

        print(f"Bot: ", end="", flush=True)

        try:
            response = llm.invoke(msgs)
            reply_raw = response.content if hasattr(response, "content") else str(response)
            reply = clean_response(reply_raw)
        except Exception as e:
            reply = f"[Error: {e}]"

        print(reply)
        last_reply = reply

        if voice_mode:
            speak(reply, current_key, wait=True)

        history.add_user(current_key, user_input)
        history.add_ai(current_key, reply)
        print()


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------
if __name__ == "__main__":
    main()