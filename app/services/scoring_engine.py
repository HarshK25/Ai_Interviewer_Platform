import json
import re
import logging
from sqlalchemy.ext.asyncio import AsyncSession
from app.llm.llm_client import llm
from app.llm.prompt_templates import SCORING_PROMPT
from app.models.score import Score

logger = logging.getLogger(__name__)

# Common speech-to-text filler words / non-substantive words
_FILLER_PHRASES = [
    r"\byou know\b",
    r"\bi mean\b",
    r"\bsort of\b",
    r"\bkind of\b",
    r"\bto be honest\b",
    r"\bactually\b",
    r"\bbasically\b",
    r"\bliterally\b",
    r"\blike\b",
    r"\bwell\b",
    r"\buh+\b",
    r"\bum+\b",
    r"\ber+\b",
    r"\bah+\b",
    r"\bhmm+\b",
    r"\byeah\b",
    r"\byep\b",
    r"\bokay\b",
    r"\bok\b",
    r"\bso\b",
]

# Explicit refusal / "I don't know" patterns
_NON_ANSWER_PATTERNS = [
    r"\bi\s*(?:really\s*)?(?:do\s*not|don'?t|dont)\s*know\b",
    r"\bidk\b",
    r"\b(?:have\s+)?no\s+(?:idea|clue|answer)\b",
    r"\b(?:do\s*not|don'?t|dont)\s*(?:have\s+an?\s+answer|remember|recall|understand)\b",
    r"\b(?:i\s*)?(?:am\s+)?not\s+(?:really\s+)?sure\b",
    r"\bi\s*forgot\b",
    r"\bnever\s+heard\s+(?:of\s+(?:it|that|this))?\b",
    r"\b(?:haven'?t|have\s+not)\s+(?:used|studied|learned|worked\s+with)\b",
    r"\b(?:can'?t|cannot|unable\s+to)\s+answer\b",
    r"\b(?:skip|pass)\s*(?:this|the\s+question|please)?\b",
    r"\bnext\s+question\b",
    r"\bno\s+comment\b",
    r"\bnothing\s+(?:comes?\s+to\s+mind|to\s+say)\b",
    r"\bi\s+blanked\b",
    r"\bblank\s+mind\b",
]

_STOPWORDS = {
    "a", "an", "the", "is", "are", "was", "were", "be", "been", "being",
    "to", "of", "in", "on", "at", "for", "with", "by", "from", "as",
    "it", "this", "that", "these", "those", "i", "me", "my", "we", "our",
    "you", "your", "he", "she", "they", "them", "and", "or", "but", "if",
    "so", "about", "what", "how", "why", "when", "where", "which", "who",
    "can", "could", "would", "should", "do", "does", "did", "have", "has",
    "had", "will", "just", "very", "really", "sorry", "please", "thank",
    "thanks", "think", "guess", "maybe", "answer", "question",
}


def _normalize_text(text: str) -> str:
    lowered = (text or "").lower().strip()
    lowered = re.sub(r"[’‘]", "'", lowered)
    return re.sub(r"\s+", " ", lowered)


def _strip_fillers(text: str) -> str:
    cleaned = _normalize_text(text)
    for pat in _FILLER_PHRASES:
        cleaned = re.sub(pat, " ", cleaned)
    cleaned = re.sub(r"[^a-z0-9'+#.\s]", " ", cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


def _content_words(text: str) -> list[str]:
    stripped = _strip_fillers(text)
    tokens = re.findall(r"[a-z0-9][a-z0-9+#.-]*", stripped)
    return [t for t in tokens if t not in _STOPWORDS and len(t) > 1]


def _detect_non_answer(question: str, answer: str) -> dict | None:
    """
    Deterministically detect empty, filler-only, refusal ("I don't know"),
    or pure question-echo spoken answers so the LLM can never inflate them.
    Returns a prebuilt low score dict if triggered, else None.
    """
    raw_norm = _normalize_text(answer)
    if not raw_norm:
        return {
            "accuracy_score": 0.0,
            "clarity_score": 0.0,
            "depth_score": 0.0,
            "relevance_score": 0.0,
            "overall_score": 0.0,
            "feedback": "No answer was captured. Try speaking clearly into the microphone or typing your response.",
            "strengths": [],
            "improvements": ["Provide a brief attempt explaining the core idea before moving on."],
            "suggested_followup": "In simple words, what is the main purpose or concept behind what was asked?",
        }

    # Check if the candidate explicitly said they don't know / want to skip
    matched_refusal = any(re.search(pat, raw_norm) for pat in _NON_ANSWER_PATTERNS)

    # Remove the refusal phrases themselves before counting substantive content words
    residual = raw_norm
    for pat in _NON_ANSWER_PATTERNS:
        residual = re.sub(pat, " ", residual)
    residual_words = _content_words(residual)

    if matched_refusal and len(residual_words) < 6:
        return {
            "accuracy_score": 0.0,
            "clarity_score": 1.0,
            "depth_score": 0.0,
            "relevance_score": 0.0,
            "overall_score": 0.2,
            "feedback": "You indicated that you do not know the answer or chose to skip this question. No technical or conceptual content was provided to evaluate.",
            "strengths": [],
            "improvements": [
                "Review the core concept behind this question and practice explaining it in 2–3 simple sentences.",
                "When unsure in a real interview, share your closest related reasoning rather than stopping at 'I don't know'.",
            ],
            "suggested_followup": "If you had to guess the basic goal or first step for this topic, what would you say?",
        }

    content = _content_words(raw_norm)
    if len(content) < 3:
        return {
            "accuracy_score": 0.0,
            "clarity_score": 1.0,
            "depth_score": 0.0,
            "relevance_score": 0.5,
            "overall_score": 0.3,
            "feedback": "Your spoken response was too brief or contained mostly filler words to evaluate meaningfully.",
            "strengths": [],
            "improvements": ["Aim for at least 3–4 clear sentences explaining what you know and why it matters."],
            "suggested_followup": "Can you explain the main idea in two or three simple sentences?",
        }

    # Detect pure question repetition/parroting (e.g., reading the prompt back)
    q_words = set(_content_words(question))
    if q_words and len(content) <= 18:
        novel_words = [w for w in content if w not in q_words]
        if len(novel_words) <= 2:
            return {
                "accuracy_score": 1.0,
                "clarity_score": 2.0,
                "depth_score": 0.0,
                "relevance_score": 1.5,
                "overall_score": 1.1,
                "feedback": "Your response mostly repeated the question without providing an explanation or solution.",
                "strengths": [],
                "improvements": ["Directly answer the 'how' or 'why' using your own words and an example."],
                "suggested_followup": "In your own words, what approach or concept would you use to answer this?",
            }

    return None


def _parse_float(value, default: float = 0.0) -> float:
    """Safely parse LLM score values including strings like '7.5/10' or '6'."""
    if value is None:
        return default
    if isinstance(value, (int, float)):
        return float(value)
    match = re.search(r"-?\d+(?:\.\d+)?", str(value))
    if match:
        return float(match.group())
    return default


def _extract_json_object(raw_text: str) -> dict:
    """Extract JSON object reliably even if wrapped in markdown fences or extra prose."""
    cleaned = re.sub(r"```(?:json)?\s*", "", (raw_text or "")).replace("```", "").strip()
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start == -1 or end == -1 or end <= start:
        raise ValueError("No JSON object found in LLM response")
    candidate = cleaned[start : end + 1]
    # Remove trailing commas before closing braces/brackets if produced by a small model
    candidate = re.sub(r",\s*([}\]])", r"\1", candidate)
    return json.loads(candidate)


class ScoringEngine:

    async def score_answer(
        self,
        question: str,
        answer: str,
        job_role: str,
        context: str = "",
        question_type: str = "technical",
        difficulty: str = "medium",
    ) -> dict:
        """
        Score an interview answer fairly using:
          1. Deterministic guard for empty, filler-only, refusal ("I don't know"),
             or question-echo responses.
          2. Strict, unanchored LLM rubric tuned for spoken (STT) transcripts.
          3. Post-validation weighting and substance caps so short/weak answers
             never get artificially inflated ratings.
        """
        guard_result = _detect_non_answer(question, answer)
        if guard_result is not None:
            return guard_result

        q_type = (question_type or "technical").strip().lower()
        diff = (difficulty or "medium").strip().lower()
        cleaned_content = _content_words(answer)

        prompt = SCORING_PROMPT.format(
            job_role=job_role,
            question_type=q_type,
            difficulty=diff,
            question=question,
            answer=answer[:3000],
            context=(context or "None provided")[:500],
        )

        try:
            response = await llm.ainvoke(prompt)
            raw_text = response.content or ""
            score_data = _extract_json_object(raw_text)
            return self._validate_score(score_data, word_count=len(cleaned_content))

        except Exception as e:
            logger.error(f"Scoring failed: {e}")
            return self._empty_score(f"Scoring error: {str(e)}")

    def _validate_score(self, data: dict, word_count: int = 20) -> dict:
        """Clamp all scores to 0-10, apply substance caps, and compute weighted overall."""
        score_fields = ["accuracy_score", "clarity_score", "depth_score", "relevance_score"]
        for field in score_fields:
            parsed = _parse_float(data.get(field), default=0.0)
            data[field] = round(max(0.0, min(10.0, parsed)), 1)

        # Prevent inflated ratings on ultra-short spoken answers (even if LLM is lenient)
        if word_count < 6:
            data["depth_score"] = min(data["depth_score"], 3.0)
            data["accuracy_score"] = min(data["accuracy_score"], 5.5)
            data["clarity_score"] = min(data["clarity_score"], 5.5)
        elif word_count < 12:
            data["depth_score"] = min(data["depth_score"], 5.5)

        # If accuracy & relevance are both very low, fluent rambling shouldn't rescue clarity
        if data["accuracy_score"] <= 2.0 and data["relevance_score"] <= 2.0:
            data["clarity_score"] = min(data["clarity_score"], 3.0)
            data["depth_score"] = min(data["depth_score"], 2.0)

        # Substance-first weighted overall (accuracy 35%, relevance 25%, depth 25%, clarity 15%)
        data["overall_score"] = round(
            data["accuracy_score"] * 0.35
            + data["relevance_score"] * 0.25
            + data["depth_score"] * 0.25
            + data["clarity_score"] * 0.15,
            1,
        )

        feedback = str(data.get("feedback") or "").strip()
        data["feedback"] = feedback or "Answer evaluated based on accuracy, relevance, depth, and clarity."

        strengths = data.get("strengths")
        data["strengths"] = [str(s).strip() for s in strengths if str(s).strip()] if isinstance(strengths, list) else []

        improvements = data.get("improvements")
        data["improvements"] = (
            [str(i).strip() for i in improvements if str(i).strip()] if isinstance(improvements, list) else []
        )

        followup = data.get("suggested_followup")
        if data["overall_score"] < 6.0 and isinstance(followup, str) and followup.strip():
            data["suggested_followup"] = followup.strip()
        else:
            data["suggested_followup"] = None

        return data

    def _empty_score(self, reason: str) -> dict:
        return {
            "accuracy_score": 0.0,
            "clarity_score": 0.0,
            "depth_score": 0.0,
            "relevance_score": 0.0,
            "overall_score": 0.0,
            "feedback": reason,
            "strengths": [],
            "improvements": ["Could not evaluate answer"],
            "suggested_followup": None,
        }

    async def save_score(
        self,
        db: AsyncSession,
        answer_id: str,
        session_id: str,
        score_data: dict,
    ) -> Score:
        """Persist score to PostgreSQL."""
        score = Score(
            answer_id=answer_id,
            session_id=session_id,
            accuracy_score=score_data["accuracy_score"],
            clarity_score=score_data["clarity_score"],
            depth_score=score_data["depth_score"],
            relevance_score=score_data["relevance_score"],
            overall_score=score_data["overall_score"],
            llm_feedback=score_data["feedback"],
            strengths=score_data.get("strengths", []),
            improvements=score_data.get("improvements", []),
            raw_llm_json=score_data,
        )
        db.add(score)
        await db.flush()
        return score


scoring_engine = ScoringEngine()
