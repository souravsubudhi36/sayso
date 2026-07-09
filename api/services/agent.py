"""
LangGraph-based voice maintenance processing pipeline.

Graph nodes:
  transcribe → detect_language → extract_data → validate → END

LLM is vendor-agnostic — controlled by LLM_PROVIDER env var.
"""

import json
import os
import httpx
from typing import TypedDict, Optional, List, Any
from uuid import UUID

import structlog
from langchain_core.language_models import BaseChatModel
from langchain_core.messages import HumanMessage, SystemMessage
from langgraph.graph import StateGraph, END

from prompts.elevator import ELEVATOR_SYSTEM_PROMPT, LANGUAGE_DETECT_PROMPT

logger = structlog.get_logger()


# ── State ─────────────────────────────────────────────────────────────────────

class MaintenanceState(TypedDict):
    job_id: str
    audio_url: str
    raw_transcript: Optional[str]
    language_detected: Optional[str]
    structured_data: Optional[dict]
    confidence_score: Optional[float]
    errors: List[str]
    retry_count: int


# ── LLM Factory (vendor-agnostic) ─────────────────────────────────────────────

def get_llm() -> BaseChatModel:
    provider = os.getenv("LLM_PROVIDER", "anthropic").lower()
    model = os.getenv("LLM_MODEL")

    if provider == "anthropic":
        from langchain_anthropic import ChatAnthropic
        return ChatAnthropic(
            model=model or "claude-sonnet-4-6",
            api_key=os.getenv("ANTHROPIC_API_KEY"),
            max_tokens=4096,
        )
    elif provider == "openai":
        from langchain_openai import ChatOpenAI
        return ChatOpenAI(
            model=model or "gpt-4o",
            api_key=os.getenv("OPENAI_API_KEY"),
        )
    elif provider == "google":
        from langchain_google_genai import ChatGoogleGenerativeAI
        return ChatGoogleGenerativeAI(
            model=model or "gemini-1.5-pro",
            google_api_key=os.getenv("GOOGLE_API_KEY"),
        )
    else:
        raise ValueError(f"Unsupported LLM_PROVIDER: {provider}. Use 'anthropic', 'openai', or 'google'.")


# ── STT (vendor-agnostic transcription) ───────────────────────────────────────

async def _transcribe_with_openai(audio_bytes: bytes, filename: str) -> str:
    from openai import AsyncOpenAI
    client = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY"))
    result = await client.audio.transcriptions.create(
        model="whisper-1",
        file=(filename, audio_bytes, "audio/webm"),
        language=None,  # auto-detect (handles Hindi + English)
        response_format="text",
    )
    return result


async def _fetch_audio(audio_url: str) -> tuple[bytes, str]:
    async with httpx.AsyncClient() as client:
        resp = await client.get(audio_url, timeout=30)
        resp.raise_for_status()
    filename = audio_url.split("/")[-1].split("?")[0] or "audio.webm"
    return resp.content, filename


async def transcribe_audio(state: MaintenanceState) -> MaintenanceState:
    try:
        audio_bytes, filename = await _fetch_audio(state["audio_url"])

        stt_provider = os.getenv("STT_PROVIDER", "openai").lower()
        if stt_provider == "openai":
            transcript = await _transcribe_with_openai(audio_bytes, filename)
        else:
            raise ValueError(f"Unsupported STT_PROVIDER: {stt_provider}")

        logger.info("transcription_complete", chars=len(transcript))
        return {**state, "raw_transcript": transcript}

    except Exception as e:
        logger.error("transcription_failed", error=str(e))
        return {**state, "errors": state["errors"] + [f"transcription: {e}"]}


# ── Graph Nodes ───────────────────────────────────────────────────────────────

async def detect_language(state: MaintenanceState) -> MaintenanceState:
    if not state.get("raw_transcript"):
        return state

    llm = get_llm()
    prompt = LANGUAGE_DETECT_PROMPT.format(transcript=state["raw_transcript"][:500])
    response = await llm.ainvoke([HumanMessage(content=prompt)])
    lang = response.content.strip().lower()

    if lang not in ("en", "hi", "hinglish"):
        lang = "en"

    return {**state, "language_detected": lang}


async def extract_data(state: MaintenanceState) -> MaintenanceState:
    if not state.get("raw_transcript"):
        return {**state, "errors": state["errors"] + ["extract: no transcript"]}

    llm = get_llm()
    messages = [
        SystemMessage(content=ELEVATOR_SYSTEM_PROMPT),
        HumanMessage(content=state["raw_transcript"]),
    ]

    try:
        response = await llm.ainvoke(messages)
        raw = response.content.strip()

        # Strip markdown fences if LLM wrapped the JSON
        if raw.startswith("```"):
            raw = raw.split("```")[1]
            if raw.startswith("json"):
                raw = raw[4:]

        data = json.loads(raw)
        confidence = float(data.get("confidence_score", 0.5))
        logger.info("extraction_complete", confidence=confidence)
        return {**state, "structured_data": data, "confidence_score": confidence}

    except json.JSONDecodeError as e:
        logger.error("extraction_json_error", error=str(e))
        return {
            **state,
            "errors": state["errors"] + [f"json_parse: {e}"],
            "retry_count": state["retry_count"] + 1,
        }
    except Exception as e:
        logger.error("extraction_failed", error=str(e))
        return {**state, "errors": state["errors"] + [f"extract: {e}"]}


async def validate_data(state: MaintenanceState) -> MaintenanceState:
    data = state.get("structured_data")
    if not data:
        return state

    # Ensure required top-level keys exist
    required_keys = ["machine_room", "car_cab", "pit", "ropes", "safety_systems",
                     "deficiencies", "lift_status_at_end"]
    for key in required_keys:
        if key not in data:
            data[key] = None

    # Normalise deficiencies list
    if not isinstance(data.get("deficiencies"), list):
        data["deficiencies"] = []

    if not isinstance(data.get("parts_replaced"), list):
        data["parts_replaced"] = []

    return {**state, "structured_data": data}


def should_retry(state: MaintenanceState) -> str:
    if state["retry_count"] > 0 and state["retry_count"] < 2 and not state.get("structured_data"):
        return "retry"
    if not state.get("structured_data"):
        return "error"
    return "validate"


# ── Graph Builder ─────────────────────────────────────────────────────────────

def build_maintenance_graph():
    graph = StateGraph(MaintenanceState)

    graph.add_node("transcribe", transcribe_audio)
    graph.add_node("detect_language", detect_language)
    graph.add_node("extract", extract_data)
    graph.add_node("validate", validate_data)

    graph.set_entry_point("transcribe")
    graph.add_edge("transcribe", "detect_language")
    graph.add_edge("detect_language", "extract")
    graph.add_conditional_edges(
        "extract",
        should_retry,
        {"retry": "extract", "validate": "validate", "error": END},
    )
    graph.add_edge("validate", END)

    return graph.compile()


# Singleton — compile once, reuse across requests
_graph = None

def get_graph():
    global _graph
    if _graph is None:
        _graph = build_maintenance_graph()
    return _graph


async def process_voice_capture(job_id: str, audio_url: str) -> MaintenanceState:
    graph = get_graph()
    initial_state: MaintenanceState = {
        "job_id": job_id,
        "audio_url": audio_url,
        "raw_transcript": None,
        "language_detected": None,
        "structured_data": None,
        "confidence_score": None,
        "errors": [],
        "retry_count": 0,
    }
    result = await graph.ainvoke(initial_state)
    logger.info(
        "pipeline_complete",
        job_id=job_id,
        confidence=result.get("confidence_score"),
        errors=result.get("errors"),
    )
    return result
