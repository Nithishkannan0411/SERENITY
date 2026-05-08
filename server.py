"""
FastAPI server for Serenity chatbot - wraps chatbot.py with REST API.
Supports text-to-text, text-to-voice, and voice-to-voice conversations.
"""

import os
import re
import asyncio
import threading
from typing import Optional
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import uvicorn

# Import chatbot components
from chatbot import (
    PERSONALITIES, ChatHistory, clean_response, speak, stop_speaking,
    record_and_transcribe, get_ollama_models, MODEL
)
from langchain_ollama import ChatOllama
from langchain_core.messages import HumanMessage, AIMessage

# Supabase
from supabase import create_client, Client

SUPABASE_URL = os.environ.get("SUPABASE_URL", "https://jhymhzwvpjkqnfrclkfj.supabase.co")
SUPABASE_KEY = os.environ.get("SUPABASE_KEY", "")
supabase: Optional[Client] = None

if SUPABASE_URL and SUPABASE_KEY:
    supabase = create_client(SUPABASE_URL, SUPABASE_KEY)

# LLM setup - configure Ollama URL
OLLAMA_BASE_URL = os.environ.get("OLLAMA_BASE_URL", "http://localhost:11434")
llm = ChatOllama(
    model=MODEL,
    temperature=0.8,
    base_url=OLLAMA_BASE_URL,
    keep_alive="5m",
    timeout=60,
)

# Chat history manager (in-memory for active sessions)
chat_history = ChatHistory()

# ============================================================================
# FastAPI App (created before endpoints to avoid forward reference issues)
# ============================================================================

@asynccontextmanager
async def lifespan(app: FastAPI):
    print("=" * 60)
    print("  Serenity Chatbot API")
    print("  Model:", MODEL)
    print("  Ollama URL:", OLLAMA_BASE_URL)
    print("  Supabase:", "Connected" if supabase else "Not configured")
    print("=" * 60)

    # Check if Ollama is accessible
    try:
        import urllib.request
        req = urllib.request.Request(f"{OLLAMA_BASE_URL}/api/tags")
        urllib.request.urlopen(req, timeout=5)
        print("  Ollama: Connected!")
    except Exception as e:
        print(f"  [!] Ollama connection warning: {e}")
        print("  Run 'ollama serve' to start Ollama")

    yield

app = FastAPI(
    title="Serenity Chatbot API",
    description="Multi-personality chatbot powered by Ollama",
    version="1.0.0",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ============================================================================
# Pydantic Models
# ============================================================================

class ChatMessage(BaseModel):
    content: str
    personality: str = "1"
    user_id: Optional[str] = None

class WelcomeRequest(BaseModel):
    user_id: Optional[str] = None
    user_name: Optional[str] = None
    personality: str = "1"

class PersonalitySwitch(BaseModel):
    user_id: str
    personality: str

class VoiceMessage(BaseModel):
    audio_data: Optional[str] = None  # Base64 encoded audio
    personality: str = "1"
    mode: str = "text-to-voice"  # "text-to-voice" or "voice-to-voice"

# ============================================================================
# Helpers
# ============================================================================

def get_user_name(user_id: str) -> str:
    """Fetch user's display name from Supabase profiles."""
    if not supabase:
        return "friend"
    try:
        result = supabase.table("profiles").select("display_name").eq("user_id", user_id).single()
        data = result.data
        return data.get("display_name", "friend") if data else "friend"
    except Exception:
        return "friend"

def get_welcome_message(personality_key: str, user_name: str) -> str:
    """Generate welcome message with user's name."""
    p = PERSONALITIES.get(personality_key, PERSONALITIES["1"])
    name = p["defaultName"]
    # Customize welcome with user name
    base_welcome = p["welcomeTemplate"](name)
    # Add personalization with user's name
    if "Hi hi" in base_welcome:
        return f"Hi {user_name}! I'm {name}! So happy to see you today!"
    elif "Hey" in base_welcome:
        return f"Hey {user_name}! I'm {name}. Ready to make today amazing? Let's go!"
    elif "Hello" in base_welcome and "Iris" in base_welcome:
        return f"Hello {user_name}, I'm {name}. How can I help you today?"
    elif "…" in base_welcome:
        return f"…hi {user_name}. I'm {name}."
    elif "Hello…" in base_welcome:
        return f"Hello {user_name}… I'm {name}. I'm here whenever you need a gentle ear."
    return base_welcome

# ============================================================================
# API Endpoints
# ============================================================================

@app.get("/")
async def root():
    return {"status": "ok", "message": "Serenity Chatbot API running"}

@app.get("/api/health")
async def health():
    models = get_ollama_models()
    return {
        "status": "healthy",
        "ollama_model": MODEL,
        "available_models": models,
        "supabase_connected": supabase is not None
    }

@app.get("/api/chat/personality")
async def list_personalities():
    """List all available personalities."""
    return {
        "personalities": [
            {
                "key": key,
                "name": p["name"],
                "description": p["description"],
                "defaultName": p["defaultName"],
                "accent": p.get("accent", "262 50% 75%"),
                "vibe": p.get("vibe", "mysterious"),
            }
            for key, p in PERSONALITIES.items()
        ]
    }

@app.post("/api/chat/personality")
async def switch_personality(data: PersonalitySwitch):
    """Switch user's personality preference in Supabase."""
    if data.personality not in PERSONALITIES:
        raise HTTPException(status_code=400, detail="Invalid personality key")

    if supabase:
        try:
            supabase.table("profiles").update(
                {"companion_personality": data.personality}
            ).eq("user_id", data.user_id).execute()
        except Exception as e:
            raise HTTPException(status_code=500, detail=str(e))

    return {"success": True, "personality": data.personality}

@app.post("/api/chat/welcome")
async def welcome(data: WelcomeRequest):
    """Get personalized welcome message."""
    user_name = data.user_name or get_user_name(data.user_id) if data.user_id else "friend"
    message = get_welcome_message(data.personality, user_name)
    return {"message": message, "personality": data.personality}

@app.post("/api/chat")
async def chat(message: ChatMessage):
    """Send a text message and get AI response."""
    if message.personality not in PERSONALITIES:
        raise HTTPException(status_code=400, detail="Invalid personality key")

    sys_text = PERSONALITIES[message.personality]["system"]
    msgs = [{"role": "system", "content": sys_text}]

    for msg in chat_history.get_history(message.personality):
        role = "user" if isinstance(msg, HumanMessage) else "assistant"
        msgs.append({"role": role, "content": msg.content})

    msgs.append({"role": "user", "content": message.content})

    try:
        print(f"Invoking LLM with model {MODEL}...")
        response = llm.invoke(msgs)
        reply_raw = response.content if hasattr(response, "content") else str(response)
        reply = clean_response(reply_raw)
        print(f"Got reply: {reply[:100]}...")
    except Exception as e:
        error_msg = str(e)
        print(f"LLM Error: {error_msg}")
        # Provide more helpful error messages
        if "connection" in error_msg.lower() or "connect" in error_msg.lower():
            reply = "I can't connect to the AI service. Please make sure Ollama is running. Try running 'ollama serve' in a terminal."
        elif "timeout" in error_msg.lower():
            reply = "The AI is taking too long to respond. Please try again."
        elif "model" in error_msg.lower():
            reply = f"The AI model '{MODEL}' not found. Please run 'ollama pull {MODEL}' to download it."
        else:
            reply = f"I apologize, but I'm having trouble responding right now. Error: {error_msg[:50]}"

    # Store in history
    chat_history.add_user(message.personality, message.content)
    chat_history.add_ai(message.personality, reply)

    # Store in Supabase if available
    if supabase and message.user_id:
        try:
            supabase.table("chat_messages").insert({
                "user_id": message.user_id,
                "content": message.content,
                "personality": message.personality,
                "is_companion": False
            }).execute()
            supabase.table("chat_messages").insert({
                "user_id": message.user_id,
                "content": reply,
                "personality": message.personality,
                "is_companion": True
            }).execute()
        except Exception as e:
            print(f"Supabase insert error: {e}")

    return {
        "reply": reply,
        "personality": message.personality
    }

@app.post("/api/chat/voice")
async def voice_chat(data: VoiceMessage):
    """
    Handle voice input and return text response.
    For voice-to-voice mode, also speak the response.
    """
    if data.personality not in PERSONALITIES:
        raise HTTPException(status_code=400, detail="Invalid personality key")

    # If audio_data provided, decode and process (for actual voice input)
    # For now, this endpoint handles voice-to-text conversion via the record_and_transcribe
    # but since we're in a web context, the actual recording happens on the client
    # This endpoint just processes what the client sends

    return {"status": "ready", "mode": data.mode}

@app.post("/api/chat/speak")
async def speak_text(message: ChatMessage):
    """Speak the given text with the personality's voice."""
    if message.personality not in PERSONALITIES:
        raise HTTPException(status_code=400, detail="Invalid personality key")

    # Run TTS in background
    speak(message.content, message.personality, wait=True)

    return {"success": True}

@app.get("/api/chat/history/{user_id}")
async def get_history(user_id: str, personality: str = "1"):
    """Get chat history for a user from Supabase."""
    if not supabase:
        # Return in-memory history
        hist = chat_history.get_history(personality)
        return {
            "messages": [
                {"content": m.content, "isCompanion": isinstance(m, AIMessage)}
                for m in hist[-50:]
            ]
        }

    try:
        result = supabase.table("chat_messages").select(
            "content, is_companion, created_at"
        ).eq("user_id", user_id).eq("personality", personality).order(
            "created_at", {"ascending": True}
        ).limit(200).execute()

        return {
            "messages": [
                {
                    "content": row["content"],
                    "isCompanion": row["is_companion"],
                    "created_at": row["created_at"]
                }
                for row in result.data
            ]
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.delete("/api/chat/history/{user_id}")
async def clear_history(user_id: str, personality: str = "1"):
    """Clear chat history for a user (marks for deletion, doesn't hard delete)."""
    if personality not in PERSONALITIES:
        raise HTTPException(status_code=400, detail="Invalid personality key")

    # Clear in-memory
    chat_history.clear(personality)

    # Note: Supabase doesn't have DELETE policy for chat_messages in this setup
    # The frontend will handle clearing local view

    return {"success": True}

@app.get("/api/models")
async def list_models():
    """List available Ollama models."""
    models = get_ollama_models()
    return {"models": models, "current": MODEL}

@app.post("/api/chat/test")
async def test_chat(message: ChatMessage):
    """Test endpoint - simple chat without history."""
    print(f"Test endpoint received: personality={message.personality}, content={message.content[:50]}...")

    if message.personality not in PERSONALITIES:
        raise HTTPException(status_code=400, detail="Invalid personality key")

    p = PERSONALITIES[message.personality]
    system_text = p["system"]

    # Simple test - just return a fixed response to verify connectivity
    try:
        # First try a simple call to verify Ollama works
        test_msg = [{"role": "system", "content": "Reply with exactly: 'OK'"}, {"role": "user", "content": "Hello"}]
        response = llm.invoke(test_msg)
        reply = response.content if hasattr(response, "content") else str(response)
        print(f"Ollama test response: {reply}")
    except Exception as e:
        print(f"Ollama test failed: {e}")
        return {"reply": f"Error: {str(e)}", "status": "error"}

    return {"reply": f"Test passed! Response: {reply}", "status": "ok"}

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)